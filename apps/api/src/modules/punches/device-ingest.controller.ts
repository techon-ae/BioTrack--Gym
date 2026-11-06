import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { PushPunchesDto } from "./dto/push-punches.dto";
import { PunchIngestService } from "./punch-ingest.service";

/** Public endpoint called by the devices themselves: authenticated by serial + secret, not by cookie. */
@ApiTags("Punch Collection")
@Controller("device")
export class DeviceIngestController {
  constructor(private readonly ingestService: PunchIngestService) {}

  @Post("punches")
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @ApiOperation({
    summary: "Device pushes punches (generic JSON)",
    description:
      "Body: serialNumber, secret and up to 500 punches (pin + device local time). Duplicates are skipped; punches with an unknown PIN are kept without an employee.",
  })
  push(@Body() dto: PushPunchesDto) {
    return this.ingestService.ingest(dto);
  }
}
