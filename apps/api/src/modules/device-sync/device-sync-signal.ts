import { Global, Injectable, Module } from "@nestjs/common";
import { Observable, Subject } from "rxjs";

/**
 * Lets the employee routes say "this company's employees changed" without depending on the
 * sync service (which itself depends on the employee service). The sync service registers
 * itself as the listener when it starts.
 */
@Injectable()
export class DeviceSyncSignal {
  private listeners: ((organizationId: string) => void)[] = [];
  private removalListeners: ((organizationId: string, branchId: string, pin: string) => void)[] = [];

  onRequest(listener: (organizationId: string) => void) {
    this.listeners.push(listener);
  }

  request(organizationId: string) {
    for (const listener of this.listeners) listener(organizationId);
  }

  onRemoval(listener: (organizationId: string, branchId: string, pin: string) => void) {
    this.removalListeners.push(listener);
  }

  /** A person was deleted: take their User ID off the terminals of their branch. */
  personRemoved(organizationId: string, branchId: string, pin: string) {
    for (const listener of this.removalListeners) listener(organizationId, branchId, pin);
  }
}

/**
 * Which devices have a live connection to this server right now (a Timmy WebSocket, or the open
 * ZKTeco live link). The Devices page listens to it, so Online and Offline change the moment a device
 * connects or drops, not on the next poll. A device that was never tracked has no entry (unknown).
 * Per API process, like the other in-process buses.
 */
@Injectable()
export class DeviceLiveStatus {
  private readonly states = new Map<string, { orgId: string; online: boolean }>();
  private readonly subject = new Subject<{ orgId: string; deviceId: string; online: boolean }>();

  get events$(): Observable<{ orgId: string; deviceId: string; online: boolean }> {
    return this.subject.asObservable();
  }

  set(deviceId: string, orgId: string, online: boolean) {
    const before = this.states.get(deviceId);
    this.states.set(deviceId, { orgId, online });
    if (!before || before.online !== online) this.subject.next({ orgId, deviceId, online });
  }

  /** true / false when tracked, null when this server has no live link to know. */
  isOnline(deviceId: string): boolean | null {
    return this.states.get(deviceId)?.online ?? null;
  }

  snapshot(orgId: string): Record<string, boolean> {
    const out: Record<string, boolean> = {};
    for (const [id, s] of this.states) if (s.orgId === orgId) out[id] = s.online;
    return out;
  }
}

@Global()
@Module({
  providers: [DeviceSyncSignal, DeviceLiveStatus],
  exports: [DeviceSyncSignal, DeviceLiveStatus],
})
export class DeviceSyncSignalModule {}
