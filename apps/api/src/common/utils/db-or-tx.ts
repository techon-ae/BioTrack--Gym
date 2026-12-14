import type { Database } from "@biometric/db";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** The shared database handle or an open transaction. */
export type DbOrTx = Database | Tx;
