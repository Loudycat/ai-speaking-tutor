/*
 * Every database table the app uses, the file that makes it, and what stops working without it. For the console's
 * status list and the launch check. `quiet`: without it something is missing, but nobody gets an error.
 */
export type Table = { name: string; label: string; file: string; quiet?: true };

const AUTH = "better-auth_migrations";

export const TABLES: Table[] = [
  { name: "user", label: "Accounts (sign-in)", file: AUTH },
  { name: "session", label: "Sign-in sessions", file: AUTH },
  { name: "account", label: "Passwords and Google sign-in", file: AUTH },
  { name: "verification", label: "Reset links", file: AUTH },
  { name: "progress", label: "Learner progress", file: "db/progress.sql" },
  { name: "learnerData", label: "Synced practice data", file: "db/learner.sql" },
  { name: "entitlement", label: "Premium", file: "db/premium.sql" },
  { name: "subscription", label: "Paid subscriptions", file: "db/2026-12-30-subscription.sql" },
  { name: "aiUsage", label: "Daily AI limits", file: "db/usage.sql" },
  { name: "aiCall", label: "AI cost & error log", file: "db/ai_log.sql", quiet: true },
  { name: "adminAction", label: "Admin audit log", file: "db/admin.sql" },
  { name: "adminAlert", label: "Alerts", file: "db/alerts.sql", quiet: true },
  { name: "appSetting", label: "Console settings", file: "db/settings.sql", quiet: true },
  { name: "appError", label: "Error log", file: "db/2026-12-17-app-errors.sql", quiet: true },
  { name: "friendCode", label: "Friend codes", file: "db/friends.sql" },
  { name: "friendship", label: "Friends", file: "db/friends.sql" },
  { name: "nudge", label: "Nudges between friends", file: "db/friends.sql" },
  { name: "reminder", label: "Reminders", file: "db/reminders.sql" },
  { name: "signupSource", label: "Where learners came from", file: "db/2026-12-29-signup-source.sql" },
];
