import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiError } from '../../../shared/domain/model/api-error';
import { sendRequest } from '../../../shared/infrastructure/send-request';
import { DetectedIoTDevice } from '../../domain/model/detected-iot-device.entity';
import { IoTDevice, IoTDeviceType } from '../../domain/model/iot-device.entity';
import { Resource } from '../../domain/model/resource.entity';
import {
  ResourceAssetError,
  ResourceAssetErrorCode,
} from '../../domain/model/resource-asset-error';
import { ResourceAssetRepository } from '../../domain/repository/resource-asset.repository';
import {
  DetectedIoTDeviceAssembler,
  IoTDeviceAssembler,
  ResourceAssembler,
} from '../resource-asset-assemblers';
import {
  DeactivateIoTDeviceResource,
  DetectedIoTDeviceResource,
  IoTDeviceResource,
  RegisterDetectedIoTDeviceResource,
  RegisterIoTDeviceResource,
  ResourceResource,
} from '../resource-asset-responses';

const apiUrl = environment.platformProviderApiBaseUrl;
const resourcesUrl = `${apiUrl}${environment.platformProviderResourcesEndpointPath}`;
const devicesUrl = `${apiUrl}${environment.platformProviderIoTDevicesEndpointPath}`;
const detectedDevicesUrl = `${apiUrl}${environment.platformProviderDetectedIoTDevicesEndpointPath}`;

const codes = new Set<string>(Object.values(ResourceAssetErrorCode));

/** The platform answers the business code in `message`. */
const failed = (error: ApiError) => {
  if (error.isNetworkFailure) return new ResourceAssetError(ResourceAssetErrorCode.Network);
  if (codes.has(error.message))
    return new ResourceAssetError(error.message as ResourceAssetErrorCode);
  return new ResourceAssetError(ResourceAssetErrorCode.Unexpected);
};

/** HTTP implementation of the repository over the StorePulse REST API. */
export class HttpResourceAssetRepository implements ResourceAssetRepository {
  private readonly http = inject(HttpClient);
  private readonly resourceAssembler = new ResourceAssembler();
  private readonly deviceAssembler = new IoTDeviceAssembler();
  private readonly detectedDeviceAssembler = new DetectedIoTDeviceAssembler();

  async listResources(): Promise<Resource[]> {
    const resources = await sendRequest(this.http.get<ResourceResource[]>(resourcesUrl), failed);
    return resources.map((r) => this.resourceAssembler.toEntityFromResource(r));
  }

  async listIoTDevices(): Promise<IoTDevice[]> {
    const resources = await sendRequest(this.http.get<IoTDeviceResource[]>(devicesUrl), failed);
    return resources.map((r) => this.deviceAssembler.toEntityFromResource(r));
  }

  registerIoTDevice(
    serialNumber: string,
    type: IoTDeviceType,
    resourceId: string,
  ): Promise<IoTDevice> {
    const body: RegisterIoTDeviceResource = { serialNumber, type, resourceId: Number(resourceId) };
    return this.sendDevice(this.http.post<IoTDeviceResource>(devicesUrl, body));
  }

  deactivateIoTDevice(deviceId: string, reason: string): Promise<IoTDevice> {
    const body: DeactivateIoTDeviceResource = { reason: reason || null };
    const url = `${this.deviceUrl(deviceId)}/deactivation`;
    return this.sendDevice(this.http.patch<IoTDeviceResource>(url, body));
  }

  reactivateIoTDevice(deviceId: string): Promise<IoTDevice> {
    const url = `${this.deviceUrl(deviceId)}/reactivation`;
    return this.sendDevice(this.http.patch<IoTDeviceResource>(url, null));
  }

  async removeIoTDevice(deviceId: string): Promise<void> {
    await sendRequest(this.http.delete<void>(this.deviceUrl(deviceId)), failed);
  }

  async listDetectedIoTDevices(): Promise<DetectedIoTDevice[]> {
    const request = this.http.get<DetectedIoTDeviceResource[]>(detectedDevicesUrl);
    const resources = await sendRequest(request, failed);
    return resources.map((r) => this.detectedDeviceAssembler.toEntityFromResource(r));
  }

  registerDetectedIoTDevice(
    detectedDeviceId: string,
    type: IoTDeviceType,
    resourceId: string,
  ): Promise<IoTDevice> {
    const body: RegisterDetectedIoTDeviceResource = { type, resourceId: Number(resourceId) };
    const url = `${this.detectedDeviceUrl(detectedDeviceId)}/registration`;
    return this.sendDevice(this.http.post<IoTDeviceResource>(url, body));
  }

  async rejectDetectedIoTDevice(detectedDeviceId: string): Promise<void> {
    const url = `${this.detectedDeviceUrl(detectedDeviceId)}/rejection`;
    await sendRequest(this.http.post<DetectedIoTDeviceResource>(url, null), failed);
  }

  private deviceUrl(deviceId: string): string {
    return `${devicesUrl}/${encodeURIComponent(deviceId)}`;
  }

  private detectedDeviceUrl(detectedDeviceId: string): string {
    return `${detectedDevicesUrl}/${encodeURIComponent(detectedDeviceId)}`;
  }

  private async sendDevice(request: Observable<IoTDeviceResource>): Promise<IoTDevice> {
    return this.deviceAssembler.toEntityFromResource(await sendRequest(request, failed));
  }
}
