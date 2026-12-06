// Clients and leads: the companies you fill jobs for, or hope to. Everything
// the Clients screens read and change is here; the screens hold no GraphQL.
//
// A client or a lead is a `Company` whose `relationship` is CLIENT or LEAD.
// (Kith ATS keeps a company for every employer in a career history too: those
// have no relationship and never show here.) The whole directory is read once,
// with each company's contacts, jobs and pitch pages, and searched and
// filtered on the page.
import { allPages, gql, type Connection } from "../../api";
import { hasModule } from "../../config";
import type { Job } from "../Jobs";

export type Relationship = "CLIENT" | "LEAD";
export type PursuitDecision = "RECOMMENDED" | "PURSUE" | "LATER" | "DISMISSED" | "WON" | "LOST";
export type PitchStatus = "BUILDING" | "READY" | "SENT" | "VIEWED" | "WON" | "REVOKED" | "EXPIRED";

export interface Contact { id: string; company: { id: string }; name: string; role: string | null; email: string | null; phone: string | null; linkedinUrl: string | null; updatedAt: string }
export interface ClientJob extends Job { client: { id: string; name: string; website: string | null; logoUrl: string | null } | null }
/** A pitch page: a role a prospective client is hiring for and a shortlist for it, behind a link Kith ATS serves. */
export interface Pitch {
  id: string; company: { id: string } | null; role: { title: string | null } | null;
  /** The page's address on Kith ATS, to send or open. */
  url: string | null;
  status: PitchStatus; candidateCount: number; viewCount: number; job: { id: string } | null;
  sentAt: string | null; lastViewedAt: string | null; expiresAt: string | null; createdAt: string;
}
export interface Client {
  id: string; name: string; website: string | null; logoUrl: string | null; sector: string | null; location: string | null;
  relationship: Relationship | null; isArchived: boolean; notes: string | null; createdAt: string;
  pursuits: { edges: { node: { id: string; decision: PursuitDecision; updatedAt: string } }[] };
  contacts: Contact[]; jobs: ClientJob[]; pitches: Pitch[];
}

// ─── THE WORDS ──────────────────────────────────────────────────────────────
export const RELATIONSHIPS: Record<Relationship, string> = { LEAD: "Lead", CLIENT: "Client" };
export const PITCH_STATES: Record<PitchStatus, string> = { BUILDING: "Preparing", READY: "Ready to send", SENT: "Sent", VIEWED: "Opened", WON: "Won", REVOKED: "Revoked", EXPIRED: "Expired" };
export const PURSUITS: Record<PursuitDecision, string> = { RECOMMENDED: "To review", PURSUE: "Pursuing", LATER: "Later", DISMISSED: "Not a fit", WON: "Won", LOST: "Lost" };
export const clientBadge = (client: Pick<Client, "isArchived" | "relationship">) => (client.isArchived ? "Archived" : client.relationship ? RELATIONSHIPS[client.relationship] : "Company");
export const sectorAndPlace = (client: Pick<Client, "sector" | "location">) => [client.sector, client.location].filter(Boolean).join(" · ") || undefined;

// ─── THE DIRECTORY ──────────────────────────────────────────────────────────
const COMPANIES = `query ClientCompanies($after: String) {
  companies(filter: { relationships: [LEAD, CLIENT] }, orderBy: NAME, first: 100, after: $after) {
    edges { node { id name website logoUrl sector location relationship isArchived notes createdAt pursuits(first: 10) { edges { node { id decision updatedAt } } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;
const CONTACTS = `query ClientContacts($after: String) {
  clientContacts(first: 100, after: $after) { edges { node { id company { id } name role email phone linkedinUrl updatedAt } } pageInfo { hasNextPage endCursor } }
}`;
const JOBS = `query ClientJobs($after: String) {
  jobs(filter: { hasClient: true, statuses: [OPEN, CLOSED, ARCHIVED] }, first: 100, after: $after) {
    edges { node { id title location status createdAt updatedAt client { id name website logoUrl } pipelineSummary { total lastChangedAt stages { stage count } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;
const PITCHES = `query ClientPitches($after: String) {
  pitchPages(first: 100, after: $after) {
    edges { node { id company { id } role { title } url status candidateCount viewCount job { id } sentAt lastViewedAt expiresAt createdAt } }
    pageInfo { hasNextPage endCursor }
  }
}`;
const FEATURES = `query ClientFeatures { viewer { workspace { enabledFeatures } } }`;

/** Pitch pages are for an app with the "gtm" module (kith.config.json) in a workspace Kith ATS has switched business development on for. */
async function pitchesOn() {
  if (!hasModule("gtm")) return false;
  const { viewer } = await gql<{ viewer: { workspace: { enabledFeatures: string[] } | null } }>(FEATURES).catch(() => ({ viewer: { workspace: null } }));
  return viewer.workspace?.enabledFeatures.includes("BUSINESS_DEVELOPMENT") ?? false;
}

const newestFirst = <Row extends { createdAt: string }>(rows: Row[]) => rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Every client and lead, archived ones too, each with its contacts, jobs and pitch pages; and whether this workspace has pitch pages. */
export async function loadClients() {
  const hasPitches = await pitchesOn();
  const [companies, contacts, jobs, pitches] = await Promise.all([
    allPages<Omit<Client, "contacts" | "jobs" | "pitches">>(async after => (await gql<{ companies: Connection<Client> }>(COMPANIES, { after })).companies),
    allPages<Contact>(async after => (await gql<{ clientContacts: Connection<Contact> }>(CONTACTS, { after })).clientContacts),
    allPages<ClientJob>(async after => (await gql<{ jobs: Connection<ClientJob> }>(JOBS, { after })).jobs),
    hasPitches ? allPages<Pitch>(async after => (await gql<{ pitchPages: Connection<Pitch> }>(PITCHES, { after })).pitchPages) : [],
  ]);
  const clients: Client[] = companies.map(company => ({
    ...company,
    contacts: contacts.filter(contact => contact.company.id === company.id).sort((a, b) => a.name.localeCompare(b.name)),
    jobs: newestFirst(jobs.filter(job => job.client?.id === company.id)),
    pitches: newestFirst(pitches.filter(pitch => pitch.company?.id === company.id)),
  }));
  return { clients, hasPitches };
}

/** When something last happened with a client: a contact changed, a job or someone on it moved, a pitch was made, sent or opened, a pursuit decided. */
export function lastActivity(client: Client) {
  return [
    ...client.contacts.map(contact => contact.updatedAt),
    ...client.jobs.flatMap(job => [job.updatedAt, job.pipelineSummary?.lastChangedAt]),
    ...client.pitches.flatMap(pitch => [pitch.createdAt, pitch.sentAt, pitch.lastViewedAt]),
    ...client.pursuits.edges.map(edge => edge.node.updatedAt),
  ].filter((when): when is string => !!when).sort().at(-1) ?? null;
}

// ─── CHANGES ────────────────────────────────────────────────────────────────
export interface CompanyFields { name: string; relationship: Relationship; website: string; sector: string; location: string; notes: string }
const orNull = (value: string) => value.trim() || null;

/** Adds a client or a lead. A company the workspace already holds under that name (someone's employer, say) becomes one. */
export async function addCompany(fields: CompanyFields) {
  const input = { name: fields.name.trim(), relationship: fields.relationship, ...(fields.website.trim() ? { website: fields.website.trim() } : {}), sector: orNull(fields.sector), location: orNull(fields.location), notes: orNull(fields.notes) };
  return (await gql<{ addCompany: { company: { id: string } } }>(`mutation AddCompany($input: AddCompanyInput!) { addCompany(input: $input) { company { id } } }`, { input })).addCompany.company.id;
}

/** Saves a company's details. The website is sent only when it changed: Kith ATS looks a new one up. */
export async function updateCompany(company: Client, fields: CompanyFields) {
  const input = { companyId: company.id, name: fields.name.trim(), relationship: fields.relationship, ...(fields.website.trim() !== (company.website ?? "") ? { website: orNull(fields.website) } : {}), sector: orNull(fields.sector), location: orNull(fields.location), notes: orNull(fields.notes) };
  await gql(`mutation UpdateCompany($input: UpdateCompanyInput!) { updateCompany(input: $input) { company { id } } }`, { input });
}

/** Archives a company (it leaves the active lists; its contacts, jobs and pitch pages are kept), or brings it back. */
export async function setCompanyArchived(companyId: string, archived: boolean) {
  if (archived) await gql(`mutation ArchiveCompany($input: ArchiveCompanyInput!) { archiveCompany(input: $input) { company { id isArchived } } }`, { input: { companyId } });
  else await gql(`mutation RestoreCompany($input: RestoreCompanyInput!) { restoreCompany(input: $input) { company { id isArchived } } }`, { input: { companyId } });
}

export interface ContactFields { name: string; role: string; email: string; phone: string; linkedinUrl: string }

/** Adds a contact to a company, or (with `contactId`) saves one: every field is sent, so a cleared one is cleared. */
export async function saveContact(companyId: string, fields: ContactFields, contactId?: string) {
  const details = { name: fields.name.trim(), role: orNull(fields.role), email: orNull(fields.email), phone: orNull(fields.phone), linkedinUrl: orNull(fields.linkedinUrl) };
  if (contactId) await gql(`mutation UpdateContact($input: UpdateClientContactInput!) { updateClientContact(input: $input) { clientContact { id } } }`, { input: { clientContactId: contactId, ...details } });
  else await gql(`mutation AddClientContact($input: AddClientContactInput!) { addClientContact(input: $input) { clientContact { id } } }`, { input: { companyId, ...details } });
}

// ─── PITCH PAGES ────────────────────────────────────────────────────────────
/** Records that the page's link was sent. Nothing is sent by Kith ATS. */
export const markPitchSent = (pitchPageId: string) => gql(`mutation MarkPitchSent($input: MarkPitchPageSentInput!) { markPitchPageSent(input: $input) { pitchPage { id } } }`, { input: { pitchPageId } });
/** Stops the page's link working, for good. */
export const revokePitch = (pitchPageId: string) => gql(`mutation RevokePitch($input: RevokePitchPageInput!) { revokePitchPage(input: $input) { pitchPage { id } } }`, { input: { pitchPageId } });
/** Turns a won pitch into a live job: the company becomes a client and the shortlist moves onto the job. Resolves to the job's id. */
export async function convertPitch(pitchPageId: string) {
  return (await gql<{ convertPitchPageToJob: { job: { id: string } } }>(`mutation ConvertPitch($input: ConvertPitchPageToJobInput!) { convertPitchPageToJob(input: $input) { job { id } } }`, { input: { pitchPageId } })).convertPitchPageToJob.job.id;
}

export interface Role { title: string; description: string; location: string; salaryMin: string; salaryMax: string; currency: "USD" | "GBP" | "EUR"; mustHaves: string[]; niceToHaves: string[]; redFlags: string[] }
export interface PitchDraft { role: Role; isAnonymised: boolean; message: string; bookingUrl: string; loomUrl: string; senderTitle: string }
interface ReadRole { title: string | null; description: string | null; location: string | null; salaryMin: number | null; salaryMax: number | null; currency?: Role["currency"] | null; mustHaves: string[] | null; niceToHaves: string[] | null; redFlags: string[] | null }
const roleOf = (read: ReadRole | null): Role => ({
  title: read?.title ?? "", description: read?.description ?? "", location: read?.location ?? "", salaryMin: read?.salaryMin?.toString() ?? "", salaryMax: read?.salaryMax?.toString() ?? "",
  currency: read?.currency ?? "USD", mustHaves: read?.mustHaves ?? [], niceToHaves: read?.niceToHaves ?? [], redFlags: read?.redFlags ?? [],
});

const PITCH = `query PitchForEdit($id: ID!) {
  pitchPage(id: $id) {
    id url status candidateCount company { id name } contact { id }
    role { title description location salaryMin salaryMax currency mustHaves niceToHaves redFlags }
    isAnonymised message bookingUrl loomUrl sender { title }
  }
}`;

/** One pitch page, as its editor holds it. Null when the workspace has no such page. */
export async function loadPitch(id: string) {
  const { pitchPage: page } = await gql<{ pitchPage: { id: string; url: string | null; status: PitchStatus; candidateCount: number; company: { id: string; name: string } | null; contact: { id: string } | null; role: ReadRole | null; isAnonymised: boolean; message: string | null; bookingUrl: string | null; loomUrl: string | null; sender: { title: string | null } | null } | null }>(PITCH, { id });
  if (!page) return null;
  const draft: PitchDraft = { role: roleOf(page.role), isAnonymised: page.isAnonymised, message: page.message ?? "", bookingUrl: page.bookingUrl ?? "", loomUrl: page.loomUrl ?? "", senderTitle: page.sender?.title ?? "" };
  return { id: page.id, url: page.url, status: page.status, candidateCount: page.candidateCount, company: page.company, contactId: page.contact?.id ?? null, draft };
}

const BRIEF = `brief { title description location salaryMin salaryMax mustHaves niceToHaves redFlags }`;
/** Reads a pasted job description into the role's fields (a model reads it). */
export async function readRoleFromText(text: string) {
  return roleOf((await gql<{ parseBriefText: { brief: ReadRole } }>(`mutation ReadRoleText($input: ParseBriefTextInput!) { parseBriefText(input: $input) { ${BRIEF} } }`, { input: { text } })).parseBriefText.brief);
}
/** Reads a job listing's page into the role's fields. */
export async function readRoleFromLink(url: string) {
  return roleOf((await gql<{ parseBriefUrl: { brief: ReadRole } }>(`mutation ReadRoleLink($input: ParseBriefUrlInput!) { parseBriefUrl(input: $input) { ${BRIEF} } }`, { input: { url } })).parseBriefUrl.brief);
}

/** Reads an uploaded job description (src/upload.ts gives its key) into the role's fields. */
export async function readRoleFromFile(file: { key: string; filename: string; mimeType: string }) {
  return roleOf((await gql<{ parseBriefUpload: { brief: ReadRole } }>(`mutation ReadRoleFile($input: ParseBriefUploadInput!) { parseBriefUpload(input: $input) { ${BRIEF} } }`, { input: { uploadKey: file.key, filename: file.filename, mimeType: file.mimeType } })).parseBriefUpload.brief);
}

/** Asks Kith ATS to draft the note that sits above the shortlist. */
export async function draftPitchMessage(role: Role, candidateCount: number, isAnonymised: boolean) {
  const input = { title: role.title.trim(), location: orNull(role.location), mustHaves: role.mustHaves, candidateCount, isAnonymised };
  return (await gql<{ draftPitchMessage: { message: string } }>(`mutation DraftPitchMessage($input: DraftPitchMessageInput!) { draftPitchMessage(input: $input) { message } }`, { input })).draftPitchMessage.message;
}

const whole = (value: string) => (value.trim() && Number.isFinite(Number(value)) ? Math.round(Number(value)) : null);

/** Saves a pitch page's role, note and links. `extendDays` moves its expiry on by that many days. Resolves to the page's address. */
export async function updatePitch(pitchPageId: string, draft: PitchDraft, extendDays: string) {
  const role = { ...draft.role, title: draft.role.title.trim(), description: orNull(draft.role.description), location: orNull(draft.role.location), salaryMin: whole(draft.role.salaryMin), salaryMax: whole(draft.role.salaryMax) };
  const input = { pitchPageId, role, isAnonymised: draft.isAnonymised, message: orNull(draft.message), bookingUrl: orNull(draft.bookingUrl), loomUrl: orNull(draft.loomUrl), senderTitle: orNull(draft.senderTitle), ...(whole(extendDays) ? { expiresInDays: whole(extendDays) } : {}) };
  return (await gql<{ updatePitchPage: { pitchPage: { id: string; url: string | null } } }>(`mutation UpdatePitch($input: UpdatePitchPageInput!) { updatePitchPage(input: $input) { pitchPage { id url } } }`, { input })).updatePitchPage.pitchPage.url;
}

/** Where Kith ATS's own app is (GET /api/session says: the address of the API this app calls, without its path). Null when the server does not say. */
export async function loadKithAts() {
  return fetch("/api/session").then(response => response.json() as Promise<{ kithAts?: string }>).then(session => session.kithAts ?? null, () => null);
}
