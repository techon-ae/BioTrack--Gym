import { Module } from "@nestjs/common";
import { RecalcQueueService } from "./recalc-queue.service";

/**
 * The attendance recalculation queue writer, on its own so every module that changes
 * attendance inputs (requests, rules, shifts, employees, super admin) can import it
 * without importing each other.
 */
@Module({
  providers: [RecalcQueueService],
  exports: [RecalcQueueService],
})
export class RecalcQueueModule {}
