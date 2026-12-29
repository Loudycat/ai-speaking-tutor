/*
 * Whether this device's learner is on Premium, for code outside React (the
 * voices, listening, the AI judge). Free learners never use anything we pay
 * for: the server refuses them (aiGate in usage.ts), and this keeps the app
 * from asking. The last answer from the server is kept on the device, so a
 * paying learner stays on Premium offline. usePremium (premium.ts) keeps it current.
 */

const KEY = "loudycat-plan";
const listeners = new Set<() => void>();

type Plan = { for: string; premium: boolean };
let last: { raw: string | null; plan: Plan | null } = { raw: null, plan: null };

/** What the server last said, and about which account. Null before it has, and for guests. */
export function savedPlan(): Plan | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return last.plan; /* private mode: this visit's answer */ }
  if (raw !== last.raw) {
    let plan: Plan | null = null;
    try { plan = raw ? (JSON.parse(raw) as Plan) : null; } catch { /* unreadable: ask again */ }
    last = { raw, plan };
  }
  return last.plan;
}

export const isPremium = () => savedPlan()?.premium === true;

/** Tell the screens to look again. */
export const planChanged = () => listeners.forEach((l) => l());

export function savePlan(plan: Plan | null) {
  savedPlan(); // read what is there, so the comparison is with the device and not with nothing
  const raw = plan ? JSON.stringify(plan) : null;
  if (raw === last.raw) return;
  last = { raw, plan };
  try { if (raw) localStorage.setItem(KEY, raw); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  planChanged();
}

export function onPlanChange(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}
