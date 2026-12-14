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
//
// Two things put someone at the top, above everyone the rule lists (the foot
// of this file): a client has asked to meet them, or a client has just opened
// the people you sent. Kith ATS's own agent runs on the same rule, so a draft
// it writes by itself is for someone this page lists, for the same reason.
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

/**
 * What someone is on, the furthest along first: the first is what their card
 * is about, and what a draft to them is about. Of two as far along, the one
 * made first (the lower id), which is the one Kith ATS's agent drafts about.
 */
export function furthestFirst<Row extends { rank: number; id: string }>(rows: readonly Row[]): Row[] {
  return [...rows].sort((a, b) => b.rank - a.rank || Number(a.id) - Number(b.id) || 0);
}

// ─── TWO THINGS THAT PUT SOMEONE AT THE TOP ─────────────────────────────────
// Both are somebody else's move that a recruiter should act on at once, so
// each goes above everyone the rule above lists, whatever stage they are at.

/** The rank of a card that goes above every stage's. */
export const TOP_RANK = 1_000;

/**
 * A client has said they want to meet someone shown to them, and nobody has
 * contacted that person since. They are on the Candidates list, at the top,
 * with this reason, until somebody contacts them: whether they have a place
 * on a job or not. Kith ATS says which presentations are waiting
 * (`Presentation.isAwaitingIntroduction`); this is the reason's words.
 */
export function introductionReason(buyerName: string, company: string | null | undefined): Reason {
  const who = buyerName.trim().split(/\s+/)[0] || "The client";
  return { text: company?.trim() ? `${who} at ${company.trim()} wants an introduction` : `${who} wants an introduction`, urgency: "now" };
}

/** How long after a client opened the people sent to them their contacts stay at the top. Two days. */
export const LINK_OPEN_HOURS = 48;

/**
 * Someone at a client has opened a candidate link Kith Sourcing shared for
 * one of a lead's jobs (`Opportunity.linkLastOpenedAt`). The lead's contacts
 * go to the top of the Clients list with this reason while the open is within
 * `LINK_OPEN_HOURS` and there has been no contact with them since it. Null
 * otherwise. The words are about the company: nobody knows which of its
 * people opened it.
 */
export function linkOpenReason(company: string | null | undefined, openedAt: string | null | undefined, last: LastContact | null, now = Date.now()): Reason | null {
  if (!openedAt) return null;
  const opened = Date.parse(openedAt);
  const hours = (now - opened) / HOUR;
  if (!Number.isFinite(hours) || hours < 0 || hours > LINK_OPEN_HOURS) return null;
  if (last && Date.parse(last.occurredAt) >= opened) return null;
  const when = hours < 1 ? "in the last hour" : hours < 24 ? `${Math.floor(hours)} ${Math.floor(hours) === 1 ? "hour" : "hours"} ago` : "yesterday";
  return { text: `${company?.trim() || "The client"} opened the people you sent, ${when}`, urgency: "now" };
}
