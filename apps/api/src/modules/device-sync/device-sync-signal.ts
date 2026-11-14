import { Global, Injectable, Module } from "@nestjs/common";

/**
 * Lets the employee routes say "this company's employees changed" without depending on the
 * sync service (which itself depends on the employee service). The sync service registers
 * itself as the listener when it starts.
 */
@Injectable()
export class DeviceSyncSignal {
  private listener: ((organizationId: string) => void) | null = null;
  private removalListener: ((organizationId: string, branchId: string, pin: string) => void) | null = null;

  onRequest(listener: (organizationId: string) => void) {
    this.listener = listener;
  }

  request(organizationId: string) {
    this.listener?.(organizationId);
  }

  onRemoval(listener: (organizationId: string, branchId: string, pin: string) => void) {
    this.removalListener = listener;
  }

  /** A person was deleted: take their User ID off the terminals of their branch. */
  personRemoved(organizationId: string, branchId: string, pin: string) {
    this.removalListener?.(organizationId, branchId, pin);
  }
}

@Global()
@Module({
  providers: [DeviceSyncSignal],
  exports: [DeviceSyncSignal],
})
export class DeviceSyncSignalModule {}
