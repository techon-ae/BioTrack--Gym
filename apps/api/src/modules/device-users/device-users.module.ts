import { Module } from "@nestjs/common";
import { DeviceUsersService } from "./device-users.service";

/**
 * Keeps machine user lists in step with employees. On its own so employees, devices, PINs
 * and the device push protocol can all import it without importing each other.
 */
@Module({
  providers: [DeviceUsersService],
  exports: [DeviceUsersService],
})
export class DeviceUsersModule {}
