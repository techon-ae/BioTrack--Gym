/** Who is emailed about a request that waits for approval (pure, no database). */

export interface Approver {
  email: string;
  /** The account's built-in role (a custom role is stored as the one matching its data access). */
  role: string;
}

/**
 * "FIRST": the request was just added. "FINAL": a manager agreed and HR decides.
 * With two-step approval managers are asked first; company admins only when nobody else can decide.
 */
export function requestEmailRecipients(approvers: readonly Approver[], stage: "FIRST" | "FINAL", twoStep: boolean): string[] {
  const managers = approvers.filter((a) => a.role === "MANAGER");
  const others = approvers.filter((a) => a.role !== "MANAGER" && a.role !== "COMPANY_ADMIN");
  const admins = approvers.filter((a) => a.role === "COMPANY_ADMIN");
  const order =
    stage === "FINAL" ? [others, admins] : twoStep ? [managers, others, admins] : [[...managers, ...others], admins];
  const chosen = order.find((group) => group.length > 0) ?? [];
  return [...new Set(chosen.map((a) => a.email.trim().toLowerCase()))];
}
