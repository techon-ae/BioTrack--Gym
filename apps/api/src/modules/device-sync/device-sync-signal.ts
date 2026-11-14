import { Global, Injectable, Module } from "@nestjs/common";

/**
 * Lets the employee routes say "this company's employees changed" without depending on the
 * sync service (which itself depends on the employee service). The sync service registers
 * itself as the listener when it starts.
 */
@Injectable()
export class DeviceSyncSignal {
  private listener: ((organizationId: string) => void) | null = null;

  onRequest(listener: (organizationId: string) => void) {
    this.listener = listener;
  }

  request(organizationId: string) {
    this.listener?.(organizationId);
  }
}

@Global()
@Module({
  providers: [DeviceSyncSignal],
  exports: [DeviceSyncSignal],
})
export class DeviceSyncSignalModule {}
