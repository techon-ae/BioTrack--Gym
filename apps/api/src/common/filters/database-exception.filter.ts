import { ArgumentsHost, Catch, ConflictException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

/** PostgreSQL SQLSTATE for unique_violation. */
const PG_UNIQUE_VIOLATION = "23505";

/**
 * Safety net for duplicate-key races. Services check for duplicates before
 * inserting, but two simultaneous requests can both pass that check; the
 * database unique index then rejects the second. Report that as a 409 Conflict
 * instead of an unhandled 500. Every other error follows Nest's default handling.
 */
@Catch()
export class DatabaseExceptionFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const code = (exception as { code?: string } | null)?.code;
    if (code === PG_UNIQUE_VIOLATION) {
      return super.catch(
        new ConflictException("A record with these details already exists."),
        host,
      );
    }
    return super.catch(exception, host);
  }
}
