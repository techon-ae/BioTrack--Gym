import { Body, Controller, Get, Header, HttpCode, HttpStatus, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { DevicePushService } from "./device-push.service";
import { parseCommandReports } from "./zk-protocol";

/**
 * Endpoints called by ZKTeco terminals in push (ADMS) mode. They sit outside the `/api`
 * prefix because the device builds these URLs itself, and they are not user-authenticated:
 * a device identifies itself with its registered serial number (`SN`). Throttling is skipped
 * because many devices can share one public IP and each polls every few seconds.
 */
@ApiTags("Device Push (ZKTeco)")
@SkipThrottle()
@Controller("iclock")
export class DevicePushController {
  constructor(private readonly devicePushService: DevicePushService) {}

  @Get("cdata")
  @Header("Content-Type", "text/plain")
  @ApiOperation({ summary: "Device handshake: returns polling settings" })
  @ApiQuery({ name: "SN", description: "Device serial number" })
  async handshake(@Query("SN") serialNumber?: string) {
    return this.devicePushService.handshake(serialNumber);
  }

  @Get("getrequest")
  @Header("Content-Type", "text/plain")
  @ApiOperation({
    summary: "Device poll: returns pending commands (messages) or OK",
    description: "Lines look like `C:<id>:<command>`.",
  })
  @ApiQuery({ name: "SN", description: "Device serial number" })
  async getRequest(@Query("SN") serialNumber?: string) {
    return this.devicePushService.nextCommands(serialNumber);
  }

  @Post("devicecmd")
  @HttpCode(HttpStatus.OK)
  @Header("Content-Type", "text/plain")
  @ApiOperation({ summary: "Device reports the result of commands it ran" })
  @ApiQuery({ name: "SN", description: "Device serial number" })
  async reportCommands(@Query("SN") serialNumber?: string, @Body() body?: unknown) {
    await this.devicePushService.recordResults(serialNumber, parseCommandReports(body));
    return "OK";
  }
}
