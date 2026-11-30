import { computed, inject, Injectable, signal } from '@angular/core';
import { RESOURCE_ASSET_REPOSITORY } from '../infrastructure/resource-asset.token';
import { Resource } from '../domain/model/resource.entity';
import { DetectedIoTDevice } from '../domain/model/detected-iot-device.entity';
import { IoTDevice, IoTDeviceType } from '../domain/model/iot-device.entity';
import { ResourceAssetError, ResourceAssetErrorCode } from '../domain/model/resource-asset-error';

/** IoT device joined with the resource (stand or common area) where it is installed. */
export interface DeviceRow {
  device: IoTDevice;
  resource: Resource | null;
}

export type DeviceFilter = 'ALL' | 'ACTIVE' | 'INACTIVE' | 'FAULTY' | 'DISCONNECTED';

/** Result of a registration attempt. */
export type RegisterDeviceOutcome = 'registered' | 'duplicated' | 'unlinked';

const OUTCOME_BY_ERROR: Partial<Record<ResourceAssetErrorCode, RegisterDeviceOutcome>> = {
  [ResourceAssetErrorCode.SerialNumberAlreadyRegistered]: 'duplicated',
  [ResourceAssetErrorCode.ResourceNotFound]: 'unlinked',
};

type LoadStatus = 'idle' | 'loading' | 'loaded' | 'error';

/**
 * Application service of Resource and Asset Management for the Web Application.
 */
@Injectable({ providedIn: 'root' })
export class ResourceAssetStore {
  private readonly repository = inject(RESOURCE_ASSET_REPOSITORY);

  private readonly status = signal<LoadStatus>('idle');
  readonly isLoading = computed(() => this.status() === 'loading' || this.status() === 'idle');
  readonly hasError = computed(() => this.status() === 'error');

  readonly resources = signal<Resource[]>([]);
  readonly devices = signal<IoTDevice[]>([]);
  /** Nodes detected by the Edge API that wait to be registered in a stand. */
  readonly detectedDevices = signal<DetectedIoTDevice[]>([]);

  readonly filter = signal<DeviceFilter>('ALL');
  readonly searchTerm = signal('');

  // ---------- Device list ----------
  /** Every device with its location; disconnected devices first. */
  readonly deviceRows = computed<DeviceRow[]>(() => {
    const resourceById = new Map(this.resources().map((r) => [r.id, r]));
    return this.devices()
      .map((device) => ({ device, resource: resourceById.get(device.resourceId) ?? null }))
      .sort((a, b) => Number(b.device.isDisconnected) - Number(a.device.isDisconnected));
  });

  readonly filteredRows = computed<DeviceRow[]>(() => {
    const term = this.searchTerm().trim().toLowerCase();
    return this.deviceRows().filter(({ device, resource }) => {
      const matchesTerm =
        !term ||
        device.serialNumber.toLowerCase().includes(term) ||
        (resource?.name.toLowerCase().includes(term) ?? false);
      return matchesTerm && this.matchesFilter(device);
    });
  });

  // ---------- Summary ----------
  readonly registeredCount = computed(() => this.devices().length);
  readonly activeCount = computed(() => this.devices().filter((d) => d.isActive).length);
  readonly inactiveCount = computed(() => this.devices().filter((d) => !d.isActive).length);
  readonly disconnectedCount = computed(
    () => this.devices().filter((d) => d.isDisconnected).length,
  );
  readonly faultyCount = computed(() => this.devices().filter((d) => d.hasFault).length);
  readonly bufferedEventCount = computed(() =>
    this.devices().reduce((total, d) => total + d.bufferedEvents, 0),
  );

  // ---------- Actions ----------
  async load(): Promise<void> {
    this.status.set('loading');
    try {
      const [resources, devices, detectedDevices] = await Promise.all([
        this.repository.listResources(),
        this.repository.listIoTDevices(),
        this.repository.listDetectedIoTDevices(),
      ]);
      this.resources.set(resources);
      this.devices.set(devices);
      this.detectedDevices.set(detectedDevices);
      this.status.set('loaded');
    } catch {
      this.status.set('error');
    }
  }

  /**
   * Registers a device and links it to a resource; the serial number must be unique and the
   * resource must be linked to a unit of the gallery.
   */
  async registerDevice(
    serialNumber: string,
    type: IoTDeviceType,
    resourceId: string,
  ): Promise<RegisterDeviceOutcome> {
    return this.register(() =>
      this.repository.registerIoTDevice(serialNumber.trim().toUpperCase(), type, resourceId),
    );
  }

  /** Registers a node detected by the Edge API in a stand or common area. */
  registerDetectedDevice(
    detectedDevice: DetectedIoTDevice,
    type: IoTDeviceType,
    resourceId: string,
  ): Promise<RegisterDeviceOutcome> {
    return this.register(() =>
      this.repository.registerDetectedIoTDevice(detectedDevice.id, type, resourceId),
    );
  }

  /** Discards a detected node that does not belong to the gallery. */
  async rejectDetectedDevice(detectedDevice: DetectedIoTDevice): Promise<void> {
    await this.repository.rejectDetectedIoTDevice(detectedDevice.id);
    await this.load();
  }

  /** Deletes a device; its node waits for registration again when it is powered on. */
  async removeDevice(device: IoTDevice): Promise<void> {
    await this.repository.removeIoTDevice(device.id);
    await this.load();
  }

  /** Stops data reception of a device. */
  async deactivateDevice(device: IoTDevice, reason: string): Promise<void> {
    await this.repository.deactivateIoTDevice(device.id, reason.trim());
    await this.load();
  }

  /** Resumes data reception of an inactive device. */
  async reactivateDevice(device: IoTDevice): Promise<void> {
    await this.repository.reactivateIoTDevice(device.id);
    await this.load();
  }

  private async register(action: () => Promise<IoTDevice>): Promise<RegisterDeviceOutcome> {
    try {
      await action();
    } catch (error) {
      const outcome = error instanceof ResourceAssetError && OUTCOME_BY_ERROR[error.code];
      if (outcome) return outcome;
      throw error;
    }
    await this.load();
    return 'registered';
  }

  private matchesFilter(device: IoTDevice): boolean {
    switch (this.filter()) {
      case 'ACTIVE':
        return device.isActive;
      case 'INACTIVE':
        return !device.isActive;
      case 'FAULTY':
        return device.hasFault;
      case 'DISCONNECTED':
        return device.isDisconnected;
      default:
        return true;
    }
  }
}
