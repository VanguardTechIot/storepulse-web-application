import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { TranslationService } from '../../../../shared/infrastructure/i18n/translation.service';
import { Callout } from '../../../../shared/presentation/components/callout/callout';
import { confirmAction } from '../../../../shared/presentation/components/confirmation-dialog/confirmation-dialog';
import { KpiCard } from '../../../../shared/presentation/components/kpi-card/kpi-card';
import { PageState } from '../../../../shared/presentation/components/page-state/page-state';
import { StatusChip } from '../../../../shared/presentation/components/status-chip/status-chip';
import { Tone } from '../../../../shared/presentation/components/tone-icon/tone-icon';
import { LocalizedDatePipe } from '../../../../shared/presentation/pipes/localized-date.pipe';
import { LocalizedNumberPipe } from '../../../../shared/presentation/pipes/localized-number.pipe';
import { TranslatePipe } from '../../../../shared/presentation/pipes/translate.pipe';
import {
  DeviceFilter,
  DeviceRow,
  ResourceAssetStore,
} from '../../../application/resource-asset.store';
import { DetectedIoTDevice } from '../../../domain/model/detected-iot-device.entity';
import { IoTDevice } from '../../../domain/model/iot-device.entity';
import { DeactivateDeviceDialog } from '../../components/deactivate-device-dialog/deactivate-device-dialog';
import { RegisterDeviceDialog } from '../../components/register-device-dialog/register-device-dialog';

type DeviceDisplayStatus = 'ACTIVE' | 'INACTIVE' | 'FAULTY';

const STATUS_TONES: Record<DeviceDisplayStatus, Tone> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  FAULTY: 'violet',
};

/**
 * IoT devices of the gallery with their status, connectivity and supply voltage, and the nodes
 * detected by the Edge API that wait to be registered.
 */
@Component({
  selector: 'app-iot-device-list',
  imports: [
    Callout,
    KpiCard,
    LocalizedDatePipe,
    LocalizedNumberPipe,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatTableModule,
    PageState,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './iot-device-list.html',
  styleUrls: [
    '../../../../shared/presentation/styles/storepulse-theme.css',
    '../../../../shared/presentation/styles/page.css',
    './iot-device-list.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IoTDeviceList {
  protected readonly store = inject(ResourceAssetStore);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(TranslationService);

  protected readonly filters: DeviceFilter[] = [
    'ALL',
    'ACTIVE',
    'INACTIVE',
    'FAULTY',
    'DISCONNECTED',
  ];
  protected readonly columns = ['device', 'stand', 'status', 'connectivity', 'voltage', 'action'];
  protected readonly pendingColumns = ['device', 'detectedAt', 'action'];
  protected readonly pageSize = 8;
  protected readonly pageIndex = signal(0);
  protected readonly pagedRows = computed(() => {
    const start = this.pageIndex() * this.pageSize;
    return this.store.filteredRows().slice(start, start + this.pageSize);
  });
  protected readonly busy = signal(false);

  constructor() {
    void this.store.load();
  }

  protected setFilter(filter: DeviceFilter): void {
    this.pageIndex.set(0);
    this.store.filter.set(filter);
  }

  protected setSearch(value: string): void {
    this.pageIndex.set(0);
    this.store.searchTerm.set(value);
  }

  protected statusOf(device: IoTDevice): DeviceDisplayStatus {
    if (!device.isActive) return 'INACTIVE';
    return device.hasFault ? 'FAULTY' : 'ACTIVE';
  }

  protected statusTone(device: IoTDevice): Tone {
    return STATUS_TONES[this.statusOf(device)];
  }

  protected register(): void {
    this.dialog.open(RegisterDeviceDialog, { id: 'register-dialog', width: '520px' });
  }

  protected registerDetected(detectedDevice: DetectedIoTDevice): void {
    this.dialog.open(RegisterDeviceDialog, {
      id: 'register-dialog',
      width: '520px',
      data: detectedDevice,
    });
  }

  protected async reject(detectedDevice: DetectedIoTDevice): Promise<void> {
    const confirmed = await confirmAction(this.dialog, {
      id: 'reject-dialog',
      title: this.i18n.t('devices.reject.title', { id: detectedDevice.serialNumber }),
      message: this.i18n.t('devices.reject.message'),
      confirmLabel: this.i18n.t('devices.pending.reject'),
      tone: 'danger',
      icon: 'block',
    });
    if (confirmed) await this.runBusy(() => this.store.rejectDetectedDevice(detectedDevice));
  }

  protected deactivate(row: DeviceRow): void {
    this.dialog.open(DeactivateDeviceDialog, {
      id: 'deactivate-dialog',
      width: '480px',
      data: row,
    });
  }

  protected reactivate(row: DeviceRow): Promise<void> {
    return this.runBusy(() => this.store.reactivateDevice(row.device));
  }

  protected async remove(row: DeviceRow): Promise<void> {
    const confirmed = await confirmAction(this.dialog, {
      id: 'remove-dialog',
      title: this.i18n.t('devices.remove.title', { id: row.device.serialNumber }),
      message: this.i18n.t('devices.remove.message'),
      confirmLabel: this.i18n.t('devices.actions.remove'),
      tone: 'danger',
      icon: 'delete',
    });
    if (confirmed) await this.runBusy(() => this.store.removeDevice(row.device));
  }

  private async runBusy(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
    } finally {
      this.busy.set(false);
    }
  }
}
