// Leads: the companies you are trying to win as clients. A lead is Kith ATS's
// `Opportunity`: a company, the people there (the hiring manager first), how
// far it has got, and what happens next. This file is everything the Leads
// screens read and change.
//
// The board reads every open lead, and the 50 that finished last. When each
// person was last in contact comes from Kith ATS with the lead
// (`Person.lastContact`), so the board never reads the workspace's messages.
// One lead's own messages are read when it is opened.
import { allPages, gql, type Connection } from "../../api";
import { dayOf, LAST_CONTACT, logTouch, undoTouch, type LastContact, type Logged, type Said } from "../activity/data";

// ─── THE STAGES ─────────────────────────────────────────────────────────────
// Kith ATS's eight, in their real order (the schema lists them alphabetically),
// with this app's words. Change a word here; leave the ids and the order.
export const DEAL_STAGES = [
  { id: "IDENTIFIED", title: "Not contacted", tone: "default" }, // picked, nothing sent
  { id: "CONTACTED", title: "Contacted", tone: "info" }, // written to or called, no answer yet
  { id: "REPLIED", title: "Replied", tone: "info" },
  { id: "INTRO_REQUESTED", title: "Wants an intro", tone: "warning" }, // they asked to meet a candidate
  { id: "TERMS_AGREED", title: "Terms agreed", tone: "warning" },
  { id: "WORKING", title: "Working", tone: "success" }, // roles are being worked: a client
  { id: "CLOSED", title: "Done", tone: "success" }, // finished: the work is done
  { id: "LOST", title: "Lost", tone: "destructive" },
] as const;
export type DealStage = (typeof DEAL_STAGES)[number]["id"];
export const dealStageLabel = (stage: DealStage) => DEAL_STAGES.find(one => one.id === stage)?.title ?? stage;
const order = (stage: DealStage) => DEAL_STAGES.findIndex(one => one.id === stage);
const OPEN: DealStage[] = ["IDENTIFIED", "CONTACTED", "REPLIED", "INTRO_REQUESTED", "TERMS_AGREED", "WORKING"];
const FINISHED: DealStage[] = ["CLOSED", "LOST"];
export const isOpen = (lead: Pick<Lead, "stage">) => OPEN.includes(lead.stage);

// ─── WHAT A LEAD IS ─────────────────────────────────────────────────────────
export interface LeadContact {
  id: string; name: string; title: string | null; linkedinUrl: string | null; emails: { email: string }[]; phones: string[];
  lastContact: LastContact | null;
}
interface LeadRow {
  id: string; name: string; stage: DealStage; lostReason: string | null; nextStep: string | null; nextStepDate: string | null; summary: string | null; createdAt: string;
  company: { id: string; name: string };
  /** When someone at the client last opened the people Kith Sourcing sent for one of its jobs. Null when nobody has. To contact reads it. */
  linkLastOpenedAt: string | null;
  contacts: { edges: { node: { role: string; person: LeadContact } }[] };
}
export interface Lead extends Omit<LeadRow, "contacts"> {
  /** The hiring manager first. */
  contacts: LeadContact[];
  /** The latest contact with anyone on it. */
  last: LastContact | null;
  /** True when a do-not-message rule holds on the company or the first contact. */
  isRestricted: boolean;
}

const named = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** The role part of a lead's name, which is "Company: Role" or "Role at Company". */
export function roleOf(lead: Pick<Lead, "name" | "company">) {
  const company = lead.company.name;
  if (lead.name.startsWith(`${company}: `)) return lead.name.slice(company.length + 2);
  if (lead.name.toLowerCase().endsWith(` at ${company.toLowerCase()}`)) return lead.name.slice(0, -(company.length + 4));
  return lead.name === company ? "" : lead.name;
}

// ─── WHAT TO DO NEXT ────────────────────────────────────────────────────────
// A step somebody typed wins, unless they wrote last: an answer comes first.
// With no step typed, the lead says where it stands. No AI: dates and rules.
export interface Step { text: string; urgency: "now" | "overdue" | "due" | "waiting" | "none" }
const RANK: Record<Step["urgency"], number> = { now: 0, overdue: 1, due: 2, none: 3, waiting: 4 };

export function nextStep(lead: Lead): Step {
  if (lead.stage === "LOST") return { text: lead.lostReason ? `Lost: ${lead.lostReason}` : "Lost", urgency: "none" };
  if (lead.stage === "CLOSED") return { text: "Done", urgency: "none" };
  if (lead.isRestricted) return { text: "Do not contact", urgency: "none" };
  if (lead.last?.isAwaitingReply) return { text: `Reply: they were last in touch, ${named(dayOf(lead.last.occurredAt))}`, urgency: "now" };
  if (lead.nextStep) {
    const today = dayOf(new Date()), day = lead.nextStepDate;
    if (!day) return { text: lead.nextStep, urgency: "none" };
    if (day < today) return { text: `${lead.nextStep} (was due ${named(day)})`, urgency: "overdue" };
    return day === today ? { text: `${lead.nextStep} (due today)`, urgency: "now" } : { text: `${lead.nextStep} (${named(day)})`, urgency: "due" };
  }
  if (!lead.contacts.length) return { text: "Find who is hiring", urgency: "now" };
  if (!lead.last && lead.stage === "IDENTIFIED") return { text: "Send the first message", urgency: "now" };
  return { text: "Waiting on them", urgency: "waiting" };
}
/** The most pressing first, then the furthest along. */
export const byUrgency = (leads: Lead[]) => [...leads].sort((a, b) => RANK[nextStep(a).urgency] - RANK[nextStep(b).urgency] || order(b.stage) - order(a.stage));

// ─── READS ──────────────────────────────────────────────────────────────────
const LEAD = `id name stage lostReason nextStep nextStepDate summary createdAt linkLastOpenedAt company { id name }
  contacts(first: 10) { edges { node { role person { id name title linkedinUrl emails { email } phones ${LAST_CONTACT} } } } }`;
const OPEN_LEADS = `query Leads($stages: [OpportunityStage!]!, $after: String) {
  opportunities(filter: { stages: $stages }, first: 50, after: $after) { edges { node { ${LEAD} } } pageInfo { hasNextPage endCursor } }
}`;
// The list is oldest first, so the ones that finished last are its end.
const FINISHED_LEADS = `query LeadsFinished($stages: [OpportunityStage!]!) {
  opportunities(filter: { stages: $stages }, last: 50) { edges { node { ${LEAD} } } pageInfo { hasPreviousPage } }
}`;
const RESTRICTIONS = `query LeadRestrictions($after: String) {
  restrictions(filter: { isInForce: true, kinds: [DO_NOT_MESSAGE] }, first: 200, after: $after) { edges { node { id person { id } company { id } } } pageInfo { hasNextPage endCursor } }
}`;
/** The most open leads read on opening the board: ten requests. `isPartial` says when there were more. */
const MOST = 500;

type Rule = { person: { id: string } | null; company: { id: string } | null };
/** The ids of every person and company under a do-not-message rule. */
export const loadRestricted = async () =>
  new Set((await allPages<Rule>(async after => (await gql<{ restrictions: Connection<Rule> }>(RESTRICTIONS, { after })).restrictions, 1000)).flatMap(rule => [rule.person?.id, rule.company?.id]).filter((id): id is string => !!id));

const latest = (contacts: LeadContact[]) => contacts.flatMap(contact => contact.lastContact ?? []).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))[0] ?? null;
function shape({ contacts: edges, ...row }: LeadRow, restricted: Set<string>): Lead {
  const parts = edges.edges.map(edge => edge.node).sort((a, b) => Number(b.role === "HIRING_MANAGER") - Number(a.role === "HIRING_MANAGER"));
  const contacts = [...new Map(parts.map(part => [part.person.id, part.person])).values()]; // one person can hold two roles
  return { ...row, contacts, last: latest(contacts), isRestricted: restricted.has(row.company.id) || (!!contacts[0] && restricted.has(contacts[0].id)) };
}

/** Every open lead, and the 50 that finished last. `isPartial` says when a list was longer than is read. `restricted` is who is under a do-not-message rule. */
export async function loadLeads() {
  const [open, finished, restricted] = await Promise.all([
    allPages<LeadRow>(async after => (await gql<{ opportunities: Connection<LeadRow> }>(OPEN_LEADS, { stages: OPEN, after })).opportunities, MOST),
    gql<{ opportunities: { edges: { node: LeadRow }[]; pageInfo: { hasPreviousPage: boolean } } }>(FINISHED_LEADS, { stages: FINISHED }),
    loadRestricted(),
  ]);
  const rows = [...open, ...finished.opportunities.edges.map(edge => edge.node)];
  return { leads: rows.map(row => shape(row, restricted)), restricted, isPartial: open.length >= MOST, hasOlderFinished: finished.opportunities.pageInfo.hasPreviousPage };
}

const TOUCH = `id channel direction occurredAt body externalSource author { id name } authorName person { id name } company { name } job { id title }`;
type Touches = { edges: { node: Logged }[] };
/**
 * Everything logged on one lead or with anyone on it, newest first, 100 at most from each. A message to the same
 * person about another role is still a message to them, so it shows here too.
 */
export async function loadLeadActivity(leadId: string) {
  const { opportunity } = await gql<{ opportunity: { touches: Touches; contacts: { edges: { node: { person: { touches: Touches } } }[] } } | null }>(
    `query LeadActivity($id: ID!) { opportunity(id: $id) {
      touches(first: 100) { edges { node { ${TOUCH} } } }
      contacts(first: 10) { edges { node { person { touches(first: 100) { edges { node { ${TOUCH} } } } } } } }
    } }`, { id: leadId });
  if (!opportunity) return [];
  const rows = [opportunity.touches, ...opportunity.contacts.edges.map(edge => edge.node.person.touches)].flatMap(list => list.edges.map(edge => edge.node));
  return [...new Map(rows.map(row => [row.id, row])).values()].filter(row => Date.parse(row.occurredAt) <= Date.now()).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}

// ─── CHANGES ────────────────────────────────────────────────────────────────
export const moveLead = (opportunityId: string, stage: DealStage, lostReason?: string) =>
  gql(`mutation MoveLead($input: MoveOpportunityStageInput!) { moveOpportunityStage(input: $input) { opportunity { id } } }`, { input: { opportunityId, stage, ...(lostReason ? { lostReason } : {}) } });
export const updateLead = (opportunityId: string, change: { nextStep?: string | null; nextStepDate?: string | null; summary?: string }) =>
  gql(`mutation UpdateLead($input: UpdateOpportunityInput!) { updateOpportunity(input: $input) { opportunity { id } } }`, { input: { opportunityId, ...change } });

/** Notes are the lead's running account, newest first. It is read again first, so a note added elsewhere is not lost. */
export async function addLeadNote(leadId: string, note: string) {
  const { opportunity } = await gql<{ opportunity: { summary: string | null } | null }>(`query LeadSummary($id: ID!) { opportunity(id: $id) { summary } }`, { id: leadId });
  if (!opportunity) throw new Error("This lead is no longer in Kith ATS.");
  const stamp = new Date().toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  await updateLead(leadId, { summary: [`${stamp}  ${note}`, opportunity.summary].filter(Boolean).join("\n\n") });
}

/** What was logged on a lead, and the stage it stood at before, so it can be taken back. */
export interface LoggedOnLead { touchId: string; leadId: string; from: DealStage; moved: boolean }
/**
 * Logs a call, message or meeting with someone on a lead. Nothing is sent. The stage follows what happened, and
 * only ever forwards: a first message makes it Contacted, an answer makes it Replied.
 */
export async function logOnLead(lead: Pick<Lead, "id" | "stage">, personId: string, what: Said): Promise<LoggedOnLead> {
  const touchId = await logTouch({ personId, opportunityId: lead.id, ...what });
  const next: DealStage | null = what.direction === "OUTGOING" ? (lead.stage === "IDENTIFIED" ? "CONTACTED" : null) : lead.stage === "IDENTIFIED" || lead.stage === "CONTACTED" ? "REPLIED" : null;
  if (next) await moveLead(lead.id, next);
  return { touchId, leadId: lead.id, from: lead.stage, moved: !!next };
}
/** Takes back what `logOnLead` did: the lead's move first, so a second try can finish the job, then the entry. */
export async function takeBack({ touchId, leadId, from, moved }: LoggedOnLead) {
  if (moved) await moveLead(leadId, from);
  await undoTouch(touchId);
}

// ─── A NEW LEAD ─────────────────────────────────────────────────────────────
export interface NewLead { company: string; role: string; name: string; title: string; email: string; phone: string; linkedinUrl: string }
/** What a failed save had already made, so the next try carries on from there. */
export interface Made { companyId?: string; leadId?: string; personId?: string }
const web = (url: string | undefined) => (url && !/^https?:\/\//i.test(url) ? `https://${url}` : url);

/** Adds a lead in up to four calls: the company, the lead, the hiring manager, and their place on the lead. */
export async function addLead(fields: NewLead, made: Made) {
  const text = (value: string) => value.trim() || undefined;
  made.companyId ??= (await gql<{ addCompany: { company: { id: string } } }>(`mutation LeadCompany($input: AddCompanyInput!) { addCompany(input: $input) { company { id } } }`, { input: { name: fields.company.trim(), relationship: "LEAD" } })).addCompany.company.id;
  made.leadId ??= (await gql<{ createOpportunity: { opportunity: { id: string } } }>(`mutation CreateLead($input: CreateOpportunityInput!) { createOpportunity(input: $input) { opportunity { id } } }`,
    { input: { companyId: made.companyId, name: [text(fields.role), fields.company.trim()].filter(Boolean).join(" at ").slice(0, 300) } })).createOpportunity.opportunity.id;
  if (!fields.name.trim()) return made.leadId;
  if (!made.personId) {
    const { addClientContact } = await gql<{ addClientContact: { clientContact: { person: { id: string } | null } } }>(
      `mutation LeadContact($input: AddClientContactInput!) { addClientContact(input: $input) { clientContact { person { id } } } }`,
      { input: { companyId: made.companyId, name: fields.name.trim(), role: text(fields.title), email: text(fields.email), phone: text(fields.phone), linkedinUrl: web(text(fields.linkedinUrl)) } });
    made.personId = addClientContact.clientContact.person?.id;
  }
  if (!made.personId) throw new Error("The lead and the contact saved, but the contact could not be put on the lead.");
  await gql(`mutation PutOnLead($input: AddOpportunityContactInput!) { addOpportunityContact(input: $input) { wasCreated } }`, { input: { opportunityId: made.leadId, personId: made.personId, role: "HIRING_MANAGER" } });
  return made.leadId;
}
