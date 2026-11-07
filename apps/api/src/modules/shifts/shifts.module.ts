import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { ShiftsController } from "./shifts.controller";
import { ShiftsService } from "./shifts.service";
import { AssignmentsService } from "./assignments.service";
import { PreviewService } from "./preview.service";

@Module({
  imports: [DatabaseModule],
  controllers: [ShiftsController],
  providers: [ShiftsService, AssignmentsService, PreviewService],
  exports: [ShiftsService, AssignmentsService, PreviewService],
})
export class ShiftsModule {}
