import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { ShiftsModule } from "../shifts/shifts.module";
import { LeaveController } from "./leave.controller";
import { LeaveService } from "./leave.service";
import { LeaveLimitService } from "./leave-limit.service";

@Module({
  imports: [DatabaseModule, ShiftsModule],
  controllers: [LeaveController],
  providers: [LeaveService, LeaveLimitService],
  exports: [LeaveLimitService, LeaveService],
})
export class LeaveModule {}
