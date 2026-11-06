import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import { Observable } from "rxjs";
import { runWithTenant } from "@biometric/db";

/**
 * Scopes every database query of an authenticated company user to their
 * organization, so PostgreSQL row-level security acts as a second line of defense
 * behind the explicit `organization_id` filters in the services.
 *
 * Runs after the auth guards. Requests without a company user (login, health,
 * super-admin) run unscoped.
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const organizationId: string | undefined = context.switchToHttp().getRequest().user
      ?.organizationId;
    if (!organizationId) return next.handle();

    // Subscribe inside the tenant scope so the handler and everything it awaits inherit it.
    return new Observable((subscriber) =>
      runWithTenant(organizationId, () => next.handle().subscribe(subscriber)),
    );
  }
}
