import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { OrganizationModule } from "../organization/organization.module";
import { DayPassController } from "./day-pass.controller";
import { DayPassService } from "./day-pass.service";
import { SalesController } from "./sales.controller";
import { SalesReceiptService } from "./sales-receipt.service";
import { SalesService } from "./sales.service";

@Module({
  imports: [DatabaseModule, OrganizationModule],
  controllers: [SalesController, DayPassController],
  providers: [SalesService, SalesReceiptService, DayPassService],
  exports: [SalesService],
})
export class SalesModule {}
