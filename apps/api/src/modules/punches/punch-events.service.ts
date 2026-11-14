import { Injectable } from "@nestjs/common";
import { Observable, Subject } from "rxjs";

/**
 * In-process bus: "new punches were saved for this company". It carries no punch data, only
 * the company id, so a browser listening on `GET /punches/stream` just refetches its own
 * (permission-checked) list. Like the attendance bus it is per API process; with several API
 * copies, browsers still refresh by polling every 30 s.
 */
@Injectable()
export class PunchEventsService {
  private readonly subject = new Subject<{ orgId: string }>();

  get events$(): Observable<{ orgId: string }> {
    return this.subject.asObservable();
  }

  /** Call after new punches were committed. */
  punchesSaved(orgId: string): void {
    this.subject.next({ orgId });
  }
}
