// Who to contact today, the same rule for candidates and clients. No AI: dates
// and rules, in this order.
//
//   1. They wrote last. On the list, unless a next step is planned for a later
//      day and what they sent is more than QUIET_HOURS old.
//   2. A next step planned for a later day. Off the list until then.
//   3. A next step due today or earlier, with no contact since that day.
//   4. QUIET_HOURS since the last contact, or none on record.
//
// Contact is a message, a call or a meeting logged with them, a "contacted
// via" mark on a job, or a recorded call (Kith ATS's `lastContact`). Notes and
// stage moves never count.
import { dayOf, type LastContact } from "../activity/data";

/** How long without contact before someone is due one. Three days. */
export const QUIET_HOURS = 72;
const HOUR = 3_600_000;

export interface PlannedStep { text: string; /** YYYY-MM-DD, or null when no day was set. */ day: string | null }
export interface Reason { text: string; urgency: "now" | "overdue" }

const named = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** Why to contact someone today, or null to leave them be. */
export function reasonFor(last: LastContact | null, steps: PlannedStep[], now = Date.now()): Reason | null {
  const today = dayOf(new Date(now));
  const hours = last ? (now - Date.parse(last.occurredAt)) / HOUR : Infinity;
  const isPlanned = steps.some(step => step.day && step.day > today);
  if (last?.isAwaitingReply && (!isPlanned || hours < QUIET_HOURS)) return { text: `Reply: they were last in touch, ${named(dayOf(last.occurredAt))}`, urgency: "now" };
  const due = steps.filter(step => step.day && step.day <= today && !(last && dayOf(last.occurredAt) >= step.day)).sort((a, b) => a.day!.localeCompare(b.day!))[0];
  if (due) return { text: `${due.text} (${due.day === today ? "due today" : `was due ${named(due.day!)}`})`, urgency: due.day === today ? "now" : "overdue" };
  if (isPlanned) return null;
  if (!last) return { text: "No contact on record yet", urgency: "now" };
  if (hours < QUIET_HOURS) return null;
  const days = Math.floor(hours / 24);
  return { text: `No contact for ${days} ${days === 1 ? "day" : "days"}`, urgency: "now" };
}
