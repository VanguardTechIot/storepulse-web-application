import { Resource } from '../model/resource.entity';
import { IoTDevice, IoTDeviceType } from '../model/iot-device.entity';
import { DetectedIoTDevice } from '../model/detected-iot-device.entity';

/**
 * Persistence abstraction of the Resource and Asset Management context.
 * Failures arrive as a `ResourceAssetError`.
 */
export interface ResourceAssetRepository {
  listResources(): Promise<Resource[]>;
  listIoTDevices(): Promise<IoTDevice[]>;

  /** Installs a new device on a resource; the serial number must be unique. */
  registerIoTDevice(
    serialNumber: string,
    type: IoTDeviceType,
    resourceId: string,
  ): Promise<IoTDevice>;
  /** Stops data reception of the device. */
  deactivateIoTDevice(deviceId: string, reason: string): Promise<IoTDevice>;
  /** Resumes data reception of an inactive device. */
  reactivateIoTDevice(deviceId: string): Promise<IoTDevice>;
  /** Deletes the device, so its node is detected again when it is powered on. */
  removeIoTDevice(deviceId: string): Promise<void>;

  /** Nodes detected by the Edge API that wait to be registered. */
  listDetectedIoTDevices(): Promise<DetectedIoTDevice[]>;
  /** Registers a detected node as a device of the resource with the chosen type. */
  registerDetectedIoTDevice(
    detectedDeviceId: string,
    type: IoTDeviceType,
    resourceId: string,
  ): Promise<IoTDevice>;
  /** Discards a detected node; its telemetry stays rejected. */
  rejectDetectedIoTDevice(detectedDeviceId: string): Promise<void>;
}
