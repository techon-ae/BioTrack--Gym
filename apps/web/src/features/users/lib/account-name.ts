/** What an account is called on screen: its email; an older account without one still has its username. */
export const accountName = (account: { email?: string | null; username?: string | null } | null | undefined): string =>
  account?.email || account?.username || "";
