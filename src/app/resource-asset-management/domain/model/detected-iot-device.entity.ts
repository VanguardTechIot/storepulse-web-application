import { BaseEntity } from '../../../shared/domain/model/base-entity';
import { IoTDeviceType } from './iot-device.entity';

/**
 * Node that the Edge API detected in the gallery and waits for the administrator to register it
 * in a stand or reject it. The type is null when the node did not report it.
 */
export class DetectedIoTDevice implements BaseEntity {
  constructor(
    readonly id: string,
    readonly serialNumber: string,
    readonly type: IoTDeviceType | null,
    readonly firstDetectedAt: Date,
    readonly lastDetectedAt: Date,
  ) {}
}
