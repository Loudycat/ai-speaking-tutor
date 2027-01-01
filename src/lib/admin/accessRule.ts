/**
 * Who may use the console. Signing up doesn't prove that an address is yours, so being on the list isn't enough:
 * the address must be confirmed too. Otherwise a stranger could sign up with an admin's address before they do.
 */
export function adminAccess(user: { email: string; emailVerified: boolean } | null | undefined, admins: string[]): "yes" | "unconfirmed" | "no" {
  if (!user || !admins.includes(user.email.trim().toLowerCase())) return "no";
  return user.emailVerified === true ? "yes" : "unconfirmed";
}

/** Owners: the emails in ADMIN_EMAILS. They can't be removed from the console. */
export const ownerEmails = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
