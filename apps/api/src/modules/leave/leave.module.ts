import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { LeaveController } from "./leave.controller";
import { LeaveService } from "./leave.service";

@Module({
  imports: [DatabaseModule],
  controllers: [LeaveController],
  providers: [LeaveService],
})
export class LeaveModule {}
