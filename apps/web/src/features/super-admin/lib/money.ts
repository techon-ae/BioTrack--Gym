/** "AED 1,200" or "AED 99.50". */
export const money = (amount: number, currency: string) =>
  `${currency} ${amount.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** "5 branches, 100 employees, no device limit". */
export function limitsText(p: { maxBranches: number | null; maxEmployees: number | null; maxDevices: number | null }): string {
  const part = (n: number | null, one: string, many: string) => (n === null ? `no ${one} limit` : `${n} ${n === 1 ? one : many}`);
  return [part(p.maxBranches, "branch", "branches"), part(p.maxEmployees, "employee", "employees"), part(p.maxDevices, "device", "devices")].join(", ");
}
