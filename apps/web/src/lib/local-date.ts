/**
 * Today's date ("YYYY-MM-DD") in this browser's time zone. Do not use
 * `new Date().toISOString().slice(0, 10)` for "today": that is the UTC date, which is still
 * yesterday in India before 05:30 and in Dubai before 04:00, so forms would default to (and
 * allow) a day the server then refuses as already finished.
 */
export const localToday = (): string => new Date().toLocaleDateString("en-CA");
