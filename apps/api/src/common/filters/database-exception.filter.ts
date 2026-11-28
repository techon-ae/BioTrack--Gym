import { ArgumentsHost, BadRequestException, Catch, ConflictException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { databaseCause } from "@biometric/db";

/** PostgreSQL SQLSTATE for unique_violation. */
const PG_UNIQUE_VIOLATION = "23505";
/** PostgreSQL SQLSTATE for foreign_key_violation (e.g. deleting something still referenced). */
const PG_FOREIGN_KEY_VIOLATION = "23503";
/** PostgreSQL SQLSTATE for check_violation (a CHECK constraint refused the values). */
const PG_CHECK_VIOLATION = "23514";
/** PostgreSQL SQLSTATE for exclusion_violation (e.g. two overlapping leaves for one person). */
const PG_EXCLUSION_VIOLATION = "23P01";
/** PostgreSQL SQLSTATE for invalid_text_representation ("abc" where a uuid or enum value is expected). */
const PG_INVALID_TEXT = "22P02";

/**
 * Safety net for database rule violations. Services check inputs first, but two
 * simultaneous requests can both pass a duplicate check, and CHECK constraints
 * are a backstop for any rule a service missed. Report those as 409 / 400
 * instead of an unhandled 500. Every other error follows Nest's default handling.
 * The driver may wrap the Postgres error, so its `cause` is checked too.
 */
@Catch()
export class DatabaseExceptionFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const e = exception as { code?: string; cause?: { code?: string } } | null;
    const code = e?.code ?? e?.cause?.code;
    if (code === PG_CHECK_VIOLATION) {
      return super.catch(
        new BadRequestException("Some values break a rule, so nothing was saved. Check the values and try again."),
        host,
      );
    }
    if (code === PG_UNIQUE_VIOLATION) {
      return super.catch(
        new ConflictException("A record with these details already exists."),
        host,
      );
    }
    if (code === PG_EXCLUSION_VIOLATION) {
      return super.catch(
        new ConflictException("This overlaps with an existing record for the same person."),
        host,
      );
    }
    // A malformed id or value that a route did not validate: the request is wrong, not the server.
    if (code === PG_INVALID_TEXT) {
      return super.catch(new BadRequestException("A value in the request is not valid."), host);
    }
    if (code === PG_FOREIGN_KEY_VIOLATION) {
      return super.catch(
        new ConflictException("This record is still used by other data and cannot be removed."),
        host,
      );
    }
    // Without the wrapper, so that the server log never holds a statement's values.
    return super.catch(databaseCause(exception), host);
  }
}
