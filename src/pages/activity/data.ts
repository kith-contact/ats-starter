// Activity's reads and changes: every call, message and meeting logged in a
// stretch of time (Kith ATS's `touches`), the latest with one person (the
// person view's Activity tab), people by name to log one with, logging one and
// taking one back. Nothing here sends anything: a touch is a record that
// something happened.
import { recordTouchTitle, type RecordTouchChannel, type RecordTouchDirection } from "@recruiteros/recruit-ui/recruit/record-touch-timeline";
import { allPages, gql, type Connection } from "../../api";

export type Channel = "CALL" | "EMAIL" | "LINKEDIN" | "MEETING" | "TEXT" | "WHATSAPP";
export type Direction = "INCOMING" | "OUTGOING";
export const CHANNELS: Record<Channel, string> = { CALL: "Call", EMAIL: "Email", LINKEDIN: "LinkedIn message", MEETING: "Meeting", TEXT: "Text message", WHATSAPP: "WhatsApp message" };

/**
 * The last time anyone was in contact with someone, as Kith ATS works it out: the latest message, call or meeting
 * logged with them, a "contacted via" mark on a job, or a recorded call. Notes and stage moves are not contact.
 */
export interface LastContact {
  occurredAt: string;
  /** A logged message, call or meeting; a mark on a job with no message saved; or a call a recorder brought in. */
  source: "TOUCH" | "CONTACT_MARK" | "CALL";
  direction: Direction | null; channel: Channel | null;
  /** True when they wrote or called last, so an answer may be owed. */
  isAwaitingReply: boolean;
  /** What was said, when the last contact is a logged one. */
  touch?: { id: string; body: string | null } | null;
}
export const LAST_CONTACT = `lastContact { occurredAt source direction channel isAwaitingReply touch { id body } }`;

// Recruit UI's timeline and log form take a channel and a direction in lower
// case ("email", "in"); Kith ATS gives and takes them as above.
export const channelShown = (channel: Channel) => channel.toLowerCase() as RecordTouchChannel;
export const directionShown = (direction: Direction): RecordTouchDirection => (direction === "INCOMING" ? "in" : "out");
export const channelStored = (channel: RecordTouchChannel) => channel.toUpperCase() as Channel;
export const directionStored = (direction: RecordTouchDirection): Direction => (direction === "in" ? "INCOMING" : "OUTGOING");

/** The last contact in a few words: "Email from them", "Call to them", "Marked as contacted", "Recorded call". */
export function lastContactLine(last: LastContact) {
  if (last.source === "CALL") return "Recorded call";
  if (last.source === "CONTACT_MARK" || !last.channel || !last.direction) return "Marked as contacted";
  return recordTouchTitle({ channel: channelShown(last.channel), direction: directionShown(last.direction) });
}

export interface Logged {
  id: string; channel: Channel; direction: Direction; occurredAt: string; body: string | null;
  /** What recorded it: `BY_HAND` for one logged in this app, a connection's name, or nothing. */
  externalSource: string | null;
  /** The member who logged it. A message a connection brought in often has a name only, or neither. */
  author: { id: string; name: string } | null; authorName: string | null;
  person: { id: string; name: string }; company: { name: string } | null; job: { id: string; title: string } | null;
}
const TOUCH = `id channel direction occurredAt body externalSource author { id name } authorName person { id name } company { name } job { id title }`;
const ACTIVITY = `query Activity($from: DateTime!, $after: String) {
  touches(filter: { occurredFrom: $from }, first: 200, after: $after) { edges { node { ${TOUCH} } } pageInfo { hasNextPage endCursor } }
}`;
/** The most rows read on opening the screen: five requests. `isPartial` says when there were more. */
const MOST = 1000;

/** A time as the day it fell on where the reader is, YYYY-MM-DD. */
export const dayOf = (time: string | Date) => new Date(time).toLocaleDateString("en-CA");

/** Everything since midnight, `days` days ago (1 is today alone), newest first. */
export async function loadActivity(days: number) {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - (days - 1));
  const rows = await allPages<Logged>(async after => (await gql<{ touches: Connection<Logged> }>(ACTIVITY, { from: from.toISOString(), after })).touches, MOST);
  // A meeting still to come has not happened, so it is not activity yet.
  return { rows: rows.filter(row => Date.parse(row.occurredAt) <= Date.now()).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)), isPartial: rows.length >= MOST };
}

/** The most read for one person: one request. */
const LATEST = 100;
type Latest = { edges: { node: Logged }[]; pageInfo: { hasNextPage: boolean } };
// A person's own list holds what was logged with them under any record (as a candidate, as a client's contact, or by an
// agent that knew only the person). A candidate Kith ATS has not linked to a person yet has only the candidate's list.
const WITH_PERSON = `query PersonActivity($id: ID!) { candidate(id: $id) {
  person { touches(first: ${LATEST}) { edges { node { ${TOUCH} } } pageInfo { hasNextPage } } }
  touches(first: ${LATEST}) { edges { node { ${TOUCH} } } pageInfo { hasNextPage } }
} }`;
/** The latest logged with one candidate, newest first. `isPartial` says when there is more than is shown. */
export async function loadPersonActivity(candidateId: string) {
  const { candidate } = await gql<{ candidate: { person: { touches: Latest } | null; touches: Latest } | null }>(WITH_PERSON, { id: candidateId });
  const read = candidate?.person?.touches ?? candidate?.touches;
  return { rows: (read?.edges ?? []).map(edge => edge.node).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)), isPartial: !!read?.pageInfo.hasNextPage };
}

export interface Found { id: string; name: string; title: string | null; company: { name: string } | null }
/** People whose name or job title has these words in it, 20 at most. */
export const findPeople = async (search: string) => (await gql<{ people: { edges: { node: Found }[] } }>(
  `query ActivityPeople($search: String!) { people(filter: { search: $search }, first: 20) { edges { node { id name title company { name } } } } }`, { search: search.trim().slice(0, 200) })).people.edges.map(edge => edge.node);

let me: Promise<string | undefined> | undefined;
/** Who is signed in. Kith ATS records no author on a touch unless it is told one. */
const myId = () => (me ??= gql<{ viewer: { user: { id: string } | null } }>(`query ActivityMe { viewer { user { id } } }`).then(data => data.viewer.user?.id, () => { me = undefined; return undefined; }));

/** Marks what was logged by hand in this app, as against what a connection brought in. */
export const BY_HAND = "ats-app";
export interface ToLog {
  /** Who it was with: their person id (someone found by name) or their candidate id. One of the two. */
  personId?: string; candidateId?: string;
  /** The job it was about, when it was about one. */
  jobId?: string;
  /** The lead it belongs to, when it was with someone you are trying to win as a client. */
  opportunityId?: string;
  channel: Channel; direction: Direction;
  /** When it happened. Left out, it is now. */
  occurredAt?: string; body?: string;
  /** One id for one thing logged. Kith ATS stores the same id once, so a second try after a failure does not log it twice. */
  once: string;
}
/** What a log form holds once it is filled in, or what one press says: the rest of `ToLog` is who it was with. */
export type Said = Pick<ToLog, "channel" | "direction" | "occurredAt" | "body" | "once">;
/** Logs a call, a message or a meeting with someone, and answers with the new entry's id (to take it back with). */
export async function logTouch({ once, body, ...touch }: ToLog) {
  const authorId = await myId();
  const { recordTouch } = await gql<{ recordTouch: { touch: { id: string } } }>(`mutation LogTouch($input: RecordTouchInput!) { recordTouch(input: $input) { wasCreated touch { id } } }`, {
    input: { ...touch, ...(body?.trim() ? { body: body.trim() } : {}), ...(authorId ? { authorId } : {}), externalSource: BY_HAND, externalId: once },
  });
  return recordTouch.touch.id;
}

/** Takes back something logged by hand. Only what this app logged (`BY_HAND`) is offered: a connection's messages are not this app's to remove. */
export const undoTouch = (touchId: string) => gql(`mutation UndoTouch($input: DeleteTouchInput!) { deleteTouch(input: $input) { deletedTouchId } }`, { input: { touchId } });
