// The two lists of people to contact today. rule.ts says who is due; this
// reads them from Kith ATS and puts the closest to a placement, or to a deal,
// first. One card a person, whatever they are on, and nobody under a
// do-not-message rule is on either list.
//
//   Candidates  on an open job and still in play, and one of: they wrote
//               last, a next step is due, QUIET_HOURS have passed since the
//               last contact, or their stage says they were contacted and
//               nothing is on record. Kith ATS does the narrowing: four
//               filtered reads of `jobCandidates`, 600 rows at most each.
//   Clients     the people on open leads, once somebody has been in touch.
//               A lead nobody has contacted yet is on the Leads board, which
//               says "Send the first message".
//
// Two things put someone first, above every stage (rule.ts says each):
//   - on Candidates, someone a client has asked to meet and nobody has
//     contacted since ("Dana at Northwind wants an introduction"), with or
//     without a place on a job (`withIntroductions`);
//   - on Clients, the contacts of a lead whose client opened the people sent
//     in the last two days, until someone is in touch ("Northwind opened the
//     people you sent, 3 hours ago": the company, since nobody knows who).
//
// Beside each list, one read of the drafts still waiting (`outreachDrafts`),
// so a card shows the one Kith ATS wrote for its person about the job or lead
// the card would draft for: one asked for here, or one Kith ATS's agent wrote
// by itself (`isAutomatic`), which the card says.
import { allPages, ApiError, gql, type Connection } from "../../api";
import { reviewDraft, type Person } from "../../people/data";
import { STAGES, stageLabel, type Stage } from "../../stages";
import { dayOf, LAST_CONTACT, logTouch, undoTouch, type LastContact, type Said } from "../activity/data";
import { DEAL_STAGES, dealStageLabel, isOpen, loadLeads, loadRestricted, logOnLead, roleOf, takeBack, updateLead, type Lead } from "../leads/data";
import { furthestFirst, introductionReason, linkOpenReason, QUIET_HOURS, reasonFor, TOP_RANK, type PlannedStep, type Reason } from "./rule";

/** One card. */
export interface ToContact {
  /** The person's id in Kith ATS: one card a person. */
  id: string;
  name: string; title: string | null; company: string | null; photoUrl: string | null;
  linkedinUrl: string | null; emails: { email: string }[]; phones: string[];
  /** What they are on, the furthest along first. */
  about: { title: string; stage: string }[];
  reason: Reason;
  last: LastContact | null;
  /** The step "Set next step" opens on, and its save. */
  step: PlannedStep | null;
  /** Null for someone with nothing a step could be planned on: a person a client asked to meet whose card is not about a place on a job. */
  saveStep: ((text: string | null, day: string | null) => Promise<unknown>) | null;
  /** Logs a contact with them, and answers how to take it back. */
  log: (said: Said) => Promise<() => Promise<unknown>>;
  /** What a press on the card opens: the person (on their job, when the card is about one), or the lead. Null for a person with no candidate record to open. */
  opens: { candidate: Person; job?: { id: string; title: string } } | { leadId: string } | null;
  /**
   * What "Draft a follow-up" asks Kith ATS to write about: the person, and
   * their place on the job they are furthest along on, or the lead. With a
   * `presentationId` it is an introduction: a client asked to meet them, and
   * the draft is your message saying so. Null for a candidate Kith ATS has
   * linked to no person yet, who cannot be drafted to.
   */
  draftFor: { personId: string; jobCandidateId?: string; opportunityId?: string; presentationId?: string } | null;
}
type Ranked = ToContact & { rank: number };
/** The furthest along first, then the longest without contact. Never contacted counts as longest. */
const inOrder = (rows: Ranked[]): ToContact[] => rows.sort((a, b) => b.rank - a.rank || Date.parse(a.last?.occurredAt ?? "1970-01-01") - Date.parse(b.last?.occurredAt ?? "1970-01-01"));
const newest = (contacts: (LastContact | null)[]) => contacts.flatMap(one => one ?? []).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))[0] ?? null;
const unique = <T,>(values: T[], key: (value: T) => string) => [...new Map(values.map(value => [key(value), value])).values()];

// ─── CANDIDATES ─────────────────────────────────────────────────────────────
interface PlaceRow {
  id: string; version: string; stage: Stage; nextAction: string | null; nextActionDueAt: string | null;
  job: { id: string; title: string; client: { name: string } | null };
  candidate: Person & { isArchived: boolean; person: { id: string } | null; currentEmployer: { id: string } | null; lastContact: LastContact | null };
}
/** A candidate as a card holds them, and as the person view opens on them. */
const CANDIDATE = `id name currentTitle currentCompany location email phone linkedinUrl photoUrl bannerUrl isEmailVerified favouritedAt
        employments(filter: { isCurrent: true }, first: 1) { edges { node { startDate } } }
        isArchived currentEmployer { id }`;
const PLACES = `query ToContact($filter: JobCandidateFilter!, $after: String) {
  jobCandidates(filter: $filter, first: 200, after: $after) {
    edges { node {
      id version stage nextAction nextActionDueAt job { id title client { name } }
      candidate {
        ${CANDIDATE} person { id } ${LAST_CONTACT}
      }
    } }
    pageInfo { hasNextPage endCursor }
  }
}`;
/** The most rows one of the four reads takes: three requests. `isPartial` says when there were more. */
const MOST = 600;
const rankOf = (stage: Stage) => STAGES.findIndex(one => one.id === stage);
/** Still in play: not placed, ruled out or withdrawn. */
const IN_PLAY: Stage[] = ["SOURCED", "LONGLIST", "CONTACTED", "REPLIED", "SCREENED", "SHORTLISTED", "INTERVIEWING", "OFFERED"];
/** A stage that says somebody has been in touch. */
const REACHED = IN_PLAY.slice(2);

/** Sets or clears what to do next with someone on a job. A due day is kept as noon, so it is the same day either side of the world's clocks. */
const saveNextAction = ({ id, version }: PlaceRow, text: string | null, day: string | null) =>
  gql(`mutation SetNextStep($input: UpdateJobCandidateFollowUpInput!) { updateJobCandidateFollowUp(input: $input) { jobCandidate { id version } } }`,
    { input: { jobCandidateId: id, expectedVersion: version, nextAction: text, nextActionDueAt: text && day ? new Date(`${day}T12:00:00`).toISOString() : null } });

// A client has asked to meet someone shown to them, and nobody has contacted
// that person since: Kith ATS says which presentations those are.
interface Wanted {
  id: string;
  person: { id: string; name: string; title: string | null; linkedinUrl: string | null; emails: { email: string }[]; phones: string[]; lastContact: LastContact | null };
  /** Null when only the person was shown, with no candidate record. */
  candidate: (Person & { isArchived: boolean; currentEmployer: { id: string } | null }) | null;
  shownTo: { name: string };
  opportunity: { id: string; name: string; company: { id: string; name: string } } | null;
  job: { id: string; title: string; companyName: string | null } | null;
}
/** The most introductions read: one request, the newest first. */
const MOST_INTRODUCTIONS = 200;
const loadIntroductionsWanted = async () => (await gql<{ presentations: { edges: { node: Wanted }[] } }>(
  `query IntroductionsWanted($first: Int!) { presentations(filter: { isAwaitingIntroduction: true }, first: $first) { edges { node {
    id person { id name title linkedinUrl emails { email } phones ${LAST_CONTACT} }
    candidate { ${CANDIDATE} }
    shownTo { name } opportunity { id name company { id name } } job { id title companyName }
  } } } }`, { first: MOST_INTRODUCTIONS })).presentations.edges.map(edge => edge.node);

/**
 * The cards with the introductions owed laid over them. Someone a client has
 * asked to meet is first on the list, with the rule's reason, whether they
 * have a place on a job or not, and their card drafts the introduction.
 */
function withIntroductions(cards: ToContact[], wanted: Wanted[], restricted: Set<string>): ToContact[] {
  const byPerson = new Map(cards.map(card => [card.id, card]));
  const top: ToContact[] = [], seen = new Set<string>();
  // Newest first, as Kith ATS lists them: one card a person, about the latest answer.
  for (const node of wanted) {
    const { person, candidate } = node;
    if (seen.has(person.id)) continue;
    seen.add(person.id);
    if (candidate?.isArchived || restricted.has(person.id) || restricted.has(candidate?.currentEmployer?.id ?? "")) continue;
    const company = node.opportunity?.company.name ?? node.job?.companyName ?? null;
    const reason = introductionReason(node.shownTo.name, company);
    const draftFor = { personId: person.id, presentationId: node.id, ...(node.opportunity ? { opportunityId: node.opportunity.id } : {}) };
    const card = byPerson.get(person.id);
    byPerson.delete(person.id);
    if (card) { top.push({ ...card, reason, draftFor }); continue; }
    const role = node.job?.title ?? (node.opportunity ? roleOf(node.opportunity) : "");
    top.push({
      id: person.id, name: person.name, title: person.title ?? candidate?.currentTitle ?? null, company: candidate?.currentCompany ?? null, photoUrl: candidate?.photoUrl ?? null,
      linkedinUrl: person.linkedinUrl, emails: person.emails, phones: person.phones,
      about: [{ title: [role || "Role not named", company].filter(Boolean).join(" at "), stage: "Introduction wanted" }],
      reason, last: person.lastContact,
      // Nothing of theirs here holds a next step: the card is not about a place on a job.
      step: null, saveStep: null,
      log: async said => {
        const touchId = await logTouch({ ...(candidate ? { candidateId: candidate.id } : { personId: person.id }), ...(node.job ? { jobId: node.job.id } : {}), ...(node.opportunity ? { opportunityId: node.opportunity.id } : {}), ...said });
        return () => undoTouch(touchId);
      },
      opens: candidate ? { candidate } : null,
      draftFor,
    });
  }
  // The introductions first, in the order they were asked for, then everyone else as they were.
  return [...top, ...byPerson.values()];
}

export async function loadCandidatesToContact(): Promise<{ rows: ToContact[]; isPartial: boolean }> {
  const tomorrow = new Date();
  tomorrow.setHours(24, 0, 0, 0);
  const open = { jobStatuses: ["OPEN"], stages: IN_PLAY };
  const read = (filter: Record<string, unknown>) => allPages<PlaceRow>(async after => (await gql<{ jobCandidates: Connection<PlaceRow> }>(PLACES, { filter: { ...open, ...filter }, after })).jobCandidates, MOST);
  const [restricted, wanted, ...lists] = await Promise.all([
    loadRestricted(),
    loadIntroductionsWanted(),
    read({ isAwaitingReply: true }), // they wrote last
    read({ nextActionDueBefore: tomorrow.toISOString() }), // a step is due today or earlier
    read({ lastContactBefore: new Date(Date.now() - QUIET_HOURS * 3_600_000).toISOString() }), // gone quiet
    read({ stages: REACHED, hasContact: false }), // marked as reached, with nothing on record
  ]);

  // One human can be on several jobs, and a read can find the same place twice.
  const people = new Map<string, PlaceRow[]>();
  for (const row of unique(lists.flat(), row => row.id)) {
    const { candidate } = row, personId = candidate.person?.id ?? candidate.id;
    if (candidate.isArchived || restricted.has(personId) || restricted.has(candidate.currentEmployer?.id ?? "")) continue;
    people.set(personId, [...(people.get(personId) ?? []), row]);
  }
  const rows = [...people].flatMap(([id, found]): Ranked[] => {
    const places = furthestFirst(found.map(row => ({ id: row.id, row, rank: rankOf(row.stage), step: row.nextAction ? { text: row.nextAction, day: row.nextActionDueAt ? dayOf(row.nextActionDueAt) : null } : null })));
    const last = newest(found.map(row => row.candidate.lastContact));
    const reason = reasonFor(last, places.flatMap(place => place.step ?? []));
    if (!reason) return [];
    const [{ row: first }] = places, { candidate } = first;
    // "Set next step" changes the place with the earliest dated step, so an overdue one is the one replaced.
    const holder = [...places].sort((a, b) => (a.step?.day ?? (a.step ? "9998" : "9999")).localeCompare(b.step?.day ?? (b.step ? "9998" : "9999")))[0];
    return [{
      id, name: candidate.name, title: candidate.currentTitle, company: candidate.currentCompany, photoUrl: candidate.photoUrl,
      linkedinUrl: candidate.linkedinUrl, emails: candidate.email ? [{ email: candidate.email }] : [], phones: candidate.phone ? [candidate.phone] : [],
      about: places.map(({ row }) => ({ title: [row.job.title, row.job.client?.name].filter(Boolean).join(" at "), stage: stageLabel(row.stage) })),
      reason, last, rank: places[0].rank,
      step: holder.step, saveStep: (text, day) => saveNextAction(holder.row, text, day),
      log: async said => { const touchId = await logTouch({ candidateId: candidate.id, jobId: first.job.id, ...said }); return () => undoTouch(touchId); },
      opens: { candidate, job: first.job },
      draftFor: candidate.person ? { personId: candidate.person.id, jobCandidateId: first.id } : null,
    }];
  });
  return { rows: withIntroductions(inOrder(rows), wanted, restricted), isPartial: lists.some(list => list.length >= MOST) };
}

// ─── CLIENTS ────────────────────────────────────────────────────────────────
const dealRank = (lead: Lead) => DEAL_STAGES.findIndex(stage => stage.id === lead.stage);

export async function loadClientsToContact(): Promise<{ rows: ToContact[]; isPartial: boolean }> {
  const { leads, restricted, isPartial } = await loadLeads();
  const people = new Map<string, Lead[]>();
  for (const lead of leads) {
    if (!isOpen(lead) || restricted.has(lead.company.id)) continue;
    for (const contact of lead.contacts) if (!restricted.has(contact.id)) people.set(contact.id, [...(people.get(contact.id) ?? []), lead]);
  }
  const rows = [...people].flatMap(([id, found]): Ranked[] => {
    // A lead's stage and next step are about its first contact: anyone else on it counts once there has been contact with them.
    const on = furthestFirst(found.map(lead => {
      const isMain = lead.contacts[0].id === id;
      return { id: lead.id, lead, isMain, rank: dealRank(lead), step: isMain && lead.nextStep ? { text: lead.nextStep, day: lead.nextStepDate } : null };
    }));
    const contact = found[0].contacts.find(one => one.id === id)!;
    const last = contact.lastContact;
    // Someone at the client opened the people sent, on any lead of theirs, and nobody has been in touch since: first on the list.
    const openedOn = found.filter(lead => lead.linkLastOpenedAt).sort((a, b) => a.linkLastOpenedAt!.localeCompare(b.linkLastOpenedAt!)).at(-1);
    const opened = linkOpenReason(openedOn?.company.name, openedOn?.linkLastOpenedAt, last);
    if (!opened && !last && !on.some(one => one.isMain && one.lead.stage !== "IDENTIFIED")) return []; // never contacted: the Leads board's
    const reason = opened ?? reasonFor(last, on.flatMap(one => one.step ?? []));
    if (!reason) return [];
    const mine = on.some(one => one.isMain) ? on.filter(one => one.isMain) : on;
    const holder = [...mine].sort((a, b) => (a.step?.day ?? (a.step ? "9998" : "9999")).localeCompare(b.step?.day ?? (b.step ? "9998" : "9999")))[0];
    return [{
      id, name: contact.name, title: contact.title, company: on[0].lead.company.name, photoUrl: null,
      linkedinUrl: contact.linkedinUrl, emails: contact.emails, phones: contact.phones,
      about: on.map(({ lead }) => ({ title: [roleOf(lead) || "Role not named", lead.company.id === on[0].lead.company.id ? null : lead.company.name].filter(Boolean).join(" at "), stage: dealStageLabel(lead.stage) })),
      // Above every stage's while the open is fresh: the hiring manager first, as the lead lists them.
      reason, last, rank: opened ? TOP_RANK + Number(on.some(one => one.isMain)) : on[0].rank,
      step: holder.step, saveStep: (text, day) => updateLead(holder.lead.id, { nextStep: text, nextStepDate: text ? day : null }),
      log: async said => { const done = await logOnLead(on[0].lead, id, said); return () => takeBack(done); },
      opens: { leadId: on[0].lead.id },
      draftFor: { personId: id, opportunityId: on[0].lead.id },
    }];
  });
  return { rows: inOrder(rows), isPartial };
}

// ─── FOLLOW-UP DRAFTS ───────────────────────────────────────────────────────
// Kith ATS drafts the next message to someone when asked (`draftFollowUp`, or
// `draftIntroduction` for someone a client asked to meet) and keeps it. In a
// workspace that has switched it on in Kith ATS, its agent also drafts by
// itself for whoever this page's rule says is due (`isAutomatic`): those
// arrive here with no press. A card shows the one waiting for its person about
// the same place on a job, or the same lead, that the card drafts for: a draft
// about another of their jobs is not this card's to show or settle. This app
// writes no message itself, and nothing sends one.

/** A stored follow-up still waiting to be used, as a card shows it. */
export interface FollowUpDraft {
  id: string; personId: string;
  channel: "EMAIL" | "LINKEDIN" | "SMS" | "WHATSAPP";
  subject: string | null; body: string; generatedAt: string;
  /** True when Kith ATS's agent drafted it by itself, false when somebody asked for it. The card says which. */
  isAutomatic: boolean;
}
interface DraftRow extends Omit<FollowUpDraft, "personId"> { kind?: "FOLLOW_UP" | "INTRODUCTION"; person: { id: string } | null; jobCandidate?: { id: string } | null; opportunity?: { id: string } | null }
const DRAFT = `id channel subject body generatedAt isAutomatic person { id }`;
/** The most waiting drafts one list reads: one request, the newest first. */
const MOST_DRAFTS = 200;

/** What a draft is to and about, as one key: the person with the place on a job, or with the lead, or with the lead they are to be introduced on. */
export const draftKey = (of: NonNullable<ToContact["draftFor"]>) =>
  `${of.personId}|${of.presentationId ? `intro:${of.opportunityId ?? ""}` : of.jobCandidateId ? `place:${of.jobCandidateId}` : `lead:${of.opportunityId ?? ""}`}`;

/** The waiting follow-ups, the newest for each person and context (`draftKey`). One request. */
export async function loadFollowUpDrafts(): Promise<Map<string, FollowUpDraft>> {
  const { outreachDrafts } = await gql<{ outreachDrafts: { edges: { node: DraftRow }[] } }>(
    `query FollowUpDrafts($first: Int!) { outreachDrafts(filter: { statuses: [DRAFT], kinds: [FOLLOW_UP, INTRODUCTION] }, first: $first) { edges { node { ${DRAFT} kind jobCandidate { id } opportunity { id } } } } }`, { first: MOST_DRAFTS });
  const drafts = new Map<string, FollowUpDraft>();
  // Newest first, as Kith ATS lists them: the first one found for a context is the one shown.
  for (const { node: { person, jobCandidate, opportunity, kind, ...draft } } of outreachDrafts.edges) {
    const isIntroduction = kind === "INTRODUCTION";
    if (!person || (!isIntroduction && !jobCandidate && !opportunity)) continue;
    // An introduction is keyed by its person and lead: whichever presentation it was for, one waits at a time.
    const key = draftKey({ personId: person.id, jobCandidateId: jobCandidate?.id, opportunityId: opportunity?.id, ...(isIntroduction ? { presentationId: "any" } : {}) });
    if (!drafts.has(key)) drafts.set(key, { ...draft, personId: person.id });
  }
  return drafts;
}

/** The channel a follow-up is drafted for: the one they were last in contact on, LinkedIn when there is none or it was a call or a meeting. */
export function draftChannel(last: LastContact | null): FollowUpDraft["channel"] {
  switch (last?.channel) {
    case "EMAIL": return "EMAIL";
    case "WHATSAPP": return "WHATSAPP";
    case "TEXT": return "SMS";
    default: return "LINKEDIN";
  }
}

/** The longest reason Kith ATS keeps on a draft. */
const MOST_REASON = 300;

/**
 * Asks Kith ATS to draft the next message to a card's person, and answers the
 * stored draft. It takes the place of the one that was waiting. Throws in
 * words the page shows.
 */
export async function draftFollowUp(row: Pick<ToContact, "draftFor" | "reason" | "last" | "name">): Promise<FollowUpDraft> {
  if (!row.draftFor) throw new Error(`${row.name} has no record to draft to yet.`);
  try {
    const { presentationId, ...about } = row.draftFor;
    // A client asked to meet them: the draft is the introduction, which Kith ATS writes from the presentation.
    const { draft: { person, ...draft } } = presentationId
      ? (await gql<{ draftIntroduction: { draft: DraftRow } }>(
        `mutation DraftIntroduction($input: DraftIntroductionInput!) { draftIntroduction(input: $input) { draft { ${DRAFT} } } }`,
        { input: { presentationId, channel: draftChannel(row.last) } })).draftIntroduction
      : (await gql<{ draftFollowUp: { draft: DraftRow } }>(
        `mutation DraftFollowUp($input: DraftFollowUpInput!) { draftFollowUp(input: $input) { draft { ${DRAFT} } } }`,
        { input: { ...about, channel: draftChannel(row.last), reason: row.reason.text.slice(0, MOST_REASON) } })).draftFollowUp;
    return { ...draft, personId: person?.id ?? row.draftFor.personId };
  } catch (caught) {
    const code = caught instanceof ApiError ? caught.code : undefined;
    if (code === "RESTRICTION_IN_FORCE") throw new Error(`${row.name} is under a do-not-message rule, so nothing was drafted.`);
    if (code === "RATE_LIMITED") throw new Error("That's a lot of drafts for one hour. Try again a little later.");
    throw new Error(`Could not draft ${row.draftFor.presentationId ? "an introduction" : "a follow-up"} for ${row.name}. Try again in a minute.`);
  }
}

/** Marks a draft as sent, or dismisses it, so it stops waiting on its card; `DRAFT` puts one that was settled back to waiting. */
export const settleDraft = (draft: Pick<FollowUpDraft, "id">, status: "SENT" | "DISMISSED" | "DRAFT") => reviewDraft(draft.id, status);

/** A list as the page reads it: who is on it, and the waiting drafts by person and context (`draftKey`). */
export async function loadToContact(list: "candidates" | "clients") {
  // A list whose drafts could not be read is still shown, without them, and the page says so.
  const [read, drafts] = await Promise.all([list === "clients" ? loadClientsToContact() : loadCandidatesToContact(), loadFollowUpDrafts().catch(() => null)]);
  return { ...read, drafts: drafts ?? new Map<string, FollowUpDraft>(), isMissingDrafts: !drafts };
}

// ─── A PROMPT FOR A DRAFT ───────────────────────────────────────────────────
/** What to paste into Claude or ChatGPT for a draft to this person, for a recruiter who would rather write it there. */
export function draftPrompt(row: ToContact, list: "candidates" | "clients") {
  const who = [row.name, [row.title, row.company].filter(Boolean).join(" at ")].filter(Boolean).join(", ");
  const about = row.about.map(one => `${one.title} (${one.stage})`).join("; ");
  const said = row.last?.touch?.body?.trim();
  return [
    `Draft a short message from me, a recruiter, to ${who}.`,
    list === "candidates" ? `They are a candidate of mine for: ${about}.` : `They are at a company I want to win as a client. The lead: ${about}.`,
    `Why I am writing now: ${row.reason.text}.`,
    row.last ? `Our last contact was on ${new Date(row.last.occurredAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}${row.last.isAwaitingReply ? ", from them" : ""}${said ? `:\n"""\n${said.slice(0, 2000)}\n"""` : "."}` : "We have not been in contact before.",
    "Keep it to a few plain, friendly sentences with one clear ask. Give me a LinkedIn message first, then the same as an email with a subject line. Do not invent facts about them, the role or the company: where you need one, leave a gap in [square brackets] for me to fill.",
  ].join("\n\n");
}
