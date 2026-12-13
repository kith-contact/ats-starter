// The people on a job and one person in full: what this app reads about them
// from Kith ATS, and every change it may make. The screens hold no GraphQL of
// their own for people: they call the functions here.
//
// A "place" is a person's place on one job (Kith ATS's `JobCandidate`): their
// stage, grade and decision there. One person can hold a place on many jobs.
//
// Every mutation below is one Kith ATS lets an app like this run. Some things
// Kith ATS's own app does are refused to it, so they are not here: enriching a
// profile, running an agent and Kith's own dictation. A file reaches Kith ATS
// through this app's server first (src/upload.ts), then one of the calls here.
import { allPages, gql, type Connection } from "../api";
import type { Grade } from "../grades";
import type { Stage } from "../stages";

// ─── WHAT A LIST OR THE BOARD READS ─────────────────────────────────────────
export type Decision = "YES" | "NO" | "SKIP";
export type Channel = "EMAIL" | "LINKEDIN" | "PHONE" | "WHATSAPP";
/** One reason for a grade. GREEN is for the person, RED against, AMBER in between. */
export interface Signal { sentiment: "GREEN" | "AMBER" | "RED"; text: string }
/** One line of the written summary of a person for a job. */
export interface SummaryPoint { sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE"; text: string }
export interface Contact { channel: Channel; lastContactedAt: string }

export interface Person {
  id: string; name: string; currentTitle: string | null; currentCompany: string | null; location: string | null;
  email: string | null; phone: string | null; linkedinUrl: string | null; photoUrl: string | null; bannerUrl: string | null;
  isEmailVerified: boolean;
  /** When someone marked them exceptional, for the whole workspace. Null when nobody has. */
  favouritedAt: string | null;
  /** Their current roles only: the first one's start is how long they have been where they are. */
  employments: { edges: { node: { startDate: string | null } }[] };
}

export interface Place {
  /** The place's id, not the person's. */
  id: string;
  /** Changes whenever the place does. Sent back with a move on the board, so two people can't overwrite each other. */
  version: string;
  stage: Stage;
  /** Kith's assessment of the person against the job's brief, once there is one. Null for most people in a new workspace. */
  grade: Grade | null;
  /** The recruiter's own call, and why. */
  decision: Decision | null;
  decisionReason: string | null;
  /** Why they were put on this job, in words (whoever sourced them wrote it). */
  notes: string | null;
  /** When they were added to this job. */
  createdAt: string;
  contactedAt: string | null;
  repliedAt: string | null;
  /** When the person signed in became a LinkedIn connection of theirs. */
  viewerConnectedAt: string | null;
  signals: Signal[];
  summary: SummaryPoint[] | null;
  contactChannels: Contact[];
  /** The newest note left about them for this job. */
  latestNote: { source: string; text: string | null; writtenAt: string } | null;
  candidate: Person;
}

const PLACE = `
  id version stage grade decision decisionReason notes createdAt contactedAt repliedAt viewerConnectedAt
  signals { sentiment text }
  summary { sentiment text }
  contactChannels { channel lastContactedAt }
  latestNote { source text writtenAt }
  candidate {
    id name currentTitle currentCompany location email phone linkedinUrl photoUrl bannerUrl isEmailVerified favouritedAt
    employments(filter: { isCurrent: true }, first: 1) { edges { node { startDate } } }
  }`;

const PLACES = `query JobPeople($id: ID!, $filter: JobCandidateFilter, $orderBy: JobCandidateOrder, $after: String) {
  job(id: $id) {
    candidates(first: 200, after: $after, filter: $filter, orderBy: $orderBy) {
      edges { node { ${PLACE} } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

/** Which of a job's people to read, as Kith ATS's `JobCandidateFilter` takes it, and in what order. */
export interface PlacesRequest {
  filter: Record<string, unknown>; orderBy: "HIGHEST_SCORE" | "NEWEST_ADDED" | "NEWEST_CANDIDATE";
  /** Only people this teammate owns. The owner is the person's, not the place's, so it is asked apart and the two answers are crossed. */
  ownerId?: string;
}

/** Every person on the job that `request` keeps. Kith ATS does the searching and filtering. */
export async function loadPlaces(jobId: string, { ownerId, ...request }: PlacesRequest) {
  const [places, owned] = await Promise.all([
    allPages<Place>(async after => (await gql<{ job: { candidates: Connection<Place> } | null }>(PLACES, { id: jobId, ...request, after })).job?.candidates),
    ownerId ? allPages<{ id: string }>(async after => (await gql<{ candidates: Connection<{ id: string }> }>(`query OwnedPeople($ownerIds: [ID!]!, $after: String) { candidates(filter: { ownerIds: $ownerIds }, first: 200, after: $after) { edges { node { id } } pageInfo { hasNextPage endCursor } } }`, { ownerIds: [ownerId], after })).candidates, 10_000) : null,
  ]);
  return owned ? places.filter(place => owned.some(person => person.id === place.candidate.id)) : places;
}

// ─── ONE PERSON IN FULL ─────────────────────────────────────────────────────
interface Edges<Node> { edges: { node: Node }[] }
export interface Teammate { id: string; name: string }
export interface Note {
  id: string;
  /** `typed_note`, `voice_note`, `kith` for one from Kith, `client_share_note` for the one written for a client, and others. */
  source: string;
  text: string | null;
  writtenAt: string;
  /** The teammate who wrote it. Null for a note from an agent or another system. */
  author: Teammate | null;
  agentName: string | null;
  externalAuthorName: string | null;
  /** The job it was left for. Null for a note about the person in general. */
  job: { id: string; title: string } | null;
}
/** A person's place on one of their jobs, as the person view shows it. */
export interface PlaceOnJob {
  id: string; stage: Stage; grade: Grade | null; decision: Decision | null; decisionReason: string | null; decidedAt: string | null; decidedBy: Teammate | null;
  notes: string | null; signals: Signal[]; summary: SummaryPoint[] | null; contactChannels: Contact[];
  job: { id: string; title: string; client: { name: string } | null };
}
export interface PersonDocument { id: string; filename: string; sizeBytes: number | null; kind: "RESUME" | "COVER_LETTER" | "PORTFOLIO" | "REFERENCE" | "OTHER"; summary: string | null; uploadedAt: string }
export interface Profile extends Omit<Person, "employments"> {
  /** Whether they are looking: set by hand in the person view. */
  availability: Availability;
  isArchived: boolean; yearsExperience: number | null; salary: string | null; tags: string[];
  /** A note kept on the person themselves, apart from the timeline's notes. */
  notes: string | null;
  /** A link to their CV. One to an uploaded file works for two minutes after it is read. */
  cvUrl: string | null;
  emailVerifiedAt: string | null; emailVerifiedBy: "LINKEDIN" | "MANUAL" | "PROVIDER" | null;
  /** How they came to be in the workspace, such as an import. */
  source: string | null;
  createdAt: string;
  rolodexRank: { cohort: string; position: number; total: number; grade: string; rankedOn: string } | null;
  owner: Teammate | null;
  knownBy: Edges<{ id: string; relationship: string | null; user: Teammate | null }>;
  jobs: Edges<PlaceOnJob>;
  timelineNotes: Edges<Note>;
  documents: Edges<PersonDocument>;
  facts: Edges<{ id: string; kind: string; value: unknown }>;
}
export type Availability = "OPEN_TO_WORK" | "OPEN_LATER" | "NOT_LOOKING" | "UNKNOWN";
export interface OpenJob { id: string; title: string; client: { name: string } | null }

const PROFILE = `query Person($id: ID!) {
  candidate(id: $id) {
    id name currentTitle currentCompany location email phone linkedinUrl photoUrl bannerUrl isEmailVerified favouritedAt
    availability isArchived yearsExperience salary tags notes cvUrl emailVerifiedAt emailVerifiedBy source createdAt
    rolodexRank { cohort position total grade rankedOn }
    owner { id name }
    knownBy(first: 50) { edges { node { id relationship user { id name } } } }
    jobs(first: 100) { edges { node {
      id stage grade decision decisionReason decidedAt decidedBy { id name } notes
      signals { sentiment text } summary { sentiment text } contactChannels { channel lastContactedAt }
      job { id title client { name } }
    } } }
    timelineNotes(first: 100) { edges { node { id source text writtenAt agentName externalAuthorName author { id name } job { id title } } } }
    documents(first: 50) { edges { node { id filename sizeBytes kind summary uploadedAt } } }
    facts(first: 50) { edges { node { id kind value } } }
  }
  viewer { user { id } }
  jobs(first: 100, filter: { statuses: [OPEN] }) { edges { node { id title client { name } } } }
}`;

/** Everything the person view shows but their career: the person, their jobs, notes, documents and facts, who is asking, and the open jobs they could be added to. */
export async function loadProfile(candidateId: string) {
  const { candidate, viewer, jobs } = await gql<{ candidate: Profile | null; viewer: { user: { id: string } | null }; jobs: Edges<OpenJob> }>(PROFILE, { id: candidateId });
  return { person: candidate, me: viewer.user?.id ?? null, openJobs: jobs.edges.map(edge => edge.node) };
}

export interface Role { id: string; title: string; companyName: string | null; company: { name: string } | null; startDate: string | null; endDate: string | null; isCurrent: boolean; description: string | null }
const CAREER = `query Career($id: ID!, $first: Int!) {
  candidate(id: $id) {
    employments(first: $first) {
      edges { node { id title companyName startDate endDate isCurrent description company { name } } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

/** Where they have worked, newest first: the first `first` roles, and whether there are more. */
export async function loadCareer(candidateId: string, first = 30) {
  const roles = (await gql<{ candidate: { employments: Connection<Role> } | null }>(CAREER, { id: candidateId, first })).candidate?.employments;
  return { roles: (roles?.edges ?? []).map(edge => edge.node), hasMore: roles?.pageInfo.hasNextPage ?? false };
}

/** Roles as Recruit UI's career components take them. A company Kith ATS has matched to a record wins over the name as imported. */
export const careerItems = (roles: Role[]) =>
  roles.map(role => ({ title: role.title, company: role.company?.name ?? role.companyName ?? undefined, startDate: role.startDate, endDate: role.endDate, current: role.isCurrent, description: role.description ?? undefined }));

// ─── CHANGES ────────────────────────────────────────────────────────────────
// Each sends one mutation and throws an ApiError, in plain words, when Kith ATS refuses.
type Moved = Pick<Place, "id" | "stage" | "version" | "decision" | "decisionReason">;
const MOVED = `id stage version decision decisionReason`;

/** Moves a place to a stage. `expectedVersion` makes Kith ATS refuse the move if the place changed since it was read. `reason` is kept for DECLINED: why they withdrew. */
export async function movePlace(placeId: string, stage: Stage, options: { expectedVersion?: string; reason?: string } = {}) {
  const input = { jobCandidateId: placeId, stage, ...options };
  return (await gql<{ moveJobCandidate: { jobCandidate: Moved } }>(`mutation Move($input: MoveJobCandidateInput!) { moveJobCandidate(input: $input) { jobCandidate { ${MOVED} } } }`, { input })).moveJobCandidate.jobCandidate;
}

/** Says Yes or No to a person for a job, with why. Yes takes them to the longlist and No rules them out; with `contactedVia`, a Yes records the contact too and they go to contacted. Kith ATS tells Kith Sourcing about a decision on someone it delivered. */
export async function decidePlace(placeId: string, decision: "YES" | "NO", reason?: string, contactedVia?: Channel) {
  const input = { jobCandidateId: placeId, decision, reason: reason?.trim() || undefined, contactedVia: decision === "YES" ? contactedVia : undefined };
  return (await gql<{ decideJobCandidate: { jobCandidate: Moved } }>(`mutation Decide($input: DecideJobCandidateInput!) { decideJobCandidate(input: $input) { jobCandidate { ${MOVED} } } }`, { input })).decideJobCandidate.jobCandidate;
}

/** Records that they were contacted about the job on a channel, now. A first contact of someone new or longlisted moves them to contacted. */
export async function recordContact(placeId: string, channel: Channel) {
  await gql(`mutation RecordContact($input: RecordCandidateContactInput!) { recordCandidateContact(input: $input) { jobCandidate { id stage } } }`, { input: { jobCandidateId: placeId, channel } });
}

/** Marks a person exceptional for the whole workspace, or takes the mark off. Resolves to when they were marked. */
export async function setFavourite(candidateId: string, favourite: boolean) {
  const field = favourite ? "favouriteCandidate" : "unfavouriteCandidate";
  const input = favourite ? "FavouriteCandidateInput" : "UnfavouriteCandidateInput";
  const answer = await gql<Record<string, { candidate: { favouritedAt: string | null } }>>(`mutation SetFavourite($input: ${input}!) { ${field}(input: $input) { candidate { id favouritedAt } } }`, { input: { candidateId } });
  return answer[field].candidate.favouritedAt;
}

/** Leaves a note on a person. With `jobId` it is about that job, and Kith ATS passes it on to Kith Sourcing for someone it delivered. */
export async function addNote(candidateId: string, note: string, jobId?: string) {
  await gql(`mutation AddNote($input: AddCandidateNoteInput!) { addCandidateNote(input: $input) { candidateNote { id } } }`, { input: { candidateId, note, jobId, source: "typed_note" } });
}

/** Deletes a note for good. */
export async function deleteNote(noteId: string) {
  await gql(`mutation DeleteNote($input: DeleteCandidateNoteInput!) { deleteCandidateNote(input: $input) { deletedCandidateNoteId } }`, { input: { candidateNoteId: noteId } });
}

/** Replaces a person's tags. */
export async function setTags(candidateId: string, tags: string[]) {
  await gql(`mutation SetTags($input: UpdateCandidateInput!) { updateCandidate(input: $input) { candidate { id tags } } }`, { input: { candidateId, tags } });
}

/** Archives a person (they leave lists and searches, and nothing is deleted), or brings them back. */
export async function setArchived(candidateId: string, archived: boolean) {
  const field = archived ? "archiveCandidate" : "restoreCandidate";
  const input = archived ? "ArchiveCandidateInput" : "RestoreCandidateInput";
  await gql(`mutation SetArchived($input: ${input}!) { ${field}(input: $input) { candidate { id isArchived } } }`, { input: { candidateId } });
}

/** Puts a person on a job at a stage. Resolves to false when they were on it already. */
export async function addToJob(candidateId: string, jobId: string, stage: Stage) {
  const answer = await gql<{ addCandidatesToJob: { results: { wasAdded: boolean }[] } }>(`mutation AddToJob($input: AddCandidatesToJobInput!) { addCandidatesToJob(input: $input) { results { wasAdded } } }`, { input: { jobId, candidates: [{ candidateId, stage }] } });
  return answer.addCandidatesToJob.results[0]?.wasAdded ?? false;
}

/** Asks Kith ATS to write the short summary of a person for a job (a model writes it, from the brief and their career). `regenerate` replaces one already written. */
export async function summarise(jobId: string, placeId: string, regenerate: boolean) {
  const answer = await gql<{ summariseJobCandidates: { failures: { message: string }[]; skippedIds: string[] } }>(`mutation Summarise($input: SummariseJobCandidatesInput!) { summariseJobCandidates(input: $input) { failures { message } skippedIds } }`, { input: { jobId, jobCandidateIds: [placeId], regenerate } });
  const { failures, skippedIds } = answer.summariseJobCandidates;
  if (failures.length) throw new Error(failures[0].message || "The summary could not be written.");
  if (skippedIds.length) throw new Error("There is no career history to summarise yet.");
}

/** Says whether a person is looking for work. */
export async function setAvailability(candidateId: string, availability: Availability) {
  await gql(`mutation SetAvailability($input: UpdateCandidateInput!) { updateCandidate(input: $input) { candidate { id availability } } }`, { input: { candidateId, availability } });
}

/** The workspace's open jobs, to pick one from. */
export async function loadOpenJobs() {
  return allPages<OpenJob>(async after => (await gql<{ jobs: Connection<OpenJob> }>(`query JobChoices($after: String) { jobs(first: 100, after: $after, filter: { statuses: [OPEN] }) { edges { node { id title client { name } } } pageInfo { hasNextPage endCursor } } }`, { after })).jobs);
}

/** Puts someone on another open job as well, new there and graded for its brief. `expectedVersion` is their place's version as read. `removeFromSource` takes them off this job, with its history, once they are on the other. */
export async function transferPlace(placeId: string, jobId: string, expectedVersion: string, removeFromSource = false) {
  await gql(`mutation Transfer($input: TransferJobCandidateInput!) { transferJobCandidate(input: $input) { wasAdded } }`, { input: { jobCandidateId: placeId, jobId, expectedVersion, removeFromSource } });
}

/** Deletes one of a person's documents for good. */
export async function deleteDocument(documentId: string) {
  await gql(`mutation DeleteDocument($input: DeleteCandidateDocumentInput!) { deleteCandidateDocument(input: $input) { deletedCandidateDocumentId } }`, { input: { candidateDocumentId: documentId } });
}

// ─── THE PERSON VIEW'S OTHER TABS ───────────────────────────────────────────
/** A role Kith ATS suggests for a person, from what their calls said. `jobCandidate` is their place on it, once they are on it. */
export interface RoleSuggestion { label: string; score: number | null; reason: string | null; job: { id: string } | null; jobCandidate: { stage: Stage } | null }

/** The roles suggested for a person. */
export async function loadRoleSuggestions(candidateId: string) {
  const answer = await gql<{ candidates: { edges: { node: { roleRecommendations: RoleSuggestion[] } }[] } }>(
    `query SuggestedRoles($ids: [ID!]!) { candidates(filter: { ids: $ids }, first: 1) { edges { node { id roleRecommendations { label score reason job { id } jobCandidate { stage } } } } } }`, { ids: [candidateId] });
  return answer.candidates.edges[0]?.node.roleRecommendations ?? [];
}

/** A call the person was on, as Kith ATS matched it to them. */
export interface CallLink {
  id: string; confidence: string | null;
  call: { id: string; title: string | null; source: string | null; heldAt: string | null; summary: string | null; participants: { name: string | null; email: string | null }[] };
}
/** The person's calls, newest first. Calls reach Kith ATS from a call-notes service connected there. */
export const loadCalls = (candidateId: string) =>
  allPages<CallLink>(async after => (await gql<{ candidate: { callLinks: Connection<CallLink> } | null }>(
    `query PersonCalls($id: ID!, $after: String) { candidate(id: $id) { id callLinks(first: 50, after: $after) { pageInfo { hasNextPage endCursor } edges { node { id confidence call { id title source heldAt summary participants { name email } } } } } } }`, { id: candidateId, after })).candidate?.callLinks);

export interface RoleCheck { status: "PENDING" | "COMPLETED" | "FAILED"; matches: { job: { id: string; title: string }; grade: Grade; reason: string }[] }
/** What was said on a call, and whether it has been checked against the open jobs. */
export async function loadCall(callId: string) {
  return (await gql<{ call: { transcript: string | null; segments: { speaker: string | null; text: string }[] | null; roleCheck: RoleCheck | null } | null }>(
    `query PersonCall($id: ID!) { call(id: $id) { transcript segments { speaker text } roleCheck { status matches { grade reason job { id title } } } } }`, { id: callId })).call;
}
/** Asks Kith ATS to check a call against the open jobs (a model reads it). `force` checks again. The answer arrives a little later: read the call again. */
export async function startRoleCheck(callId: string, force: boolean) {
  await gql(`mutation StartRoleCheck($input: StartCallRoleCheckInput!) { startCallRoleCheck(input: $input) { call { id } } }`, { input: { callId, force } });
}
/** Takes a call off a person. The call and its transcript are kept. */
export async function unlinkCall(callId: string, candidateId: string) {
  await gql(`mutation UnlinkCall($input: UnlinkCallFromCandidateInput!) { unlinkCallFromCandidate(input: $input) { call { id } } }`, { input: { callId, candidateId } });
}

export type OutreachChannel = "EMAIL" | "LINKEDIN_NOTE" | "LINKEDIN_INMAIL" | "WHATSAPP";
/** How a job's outreach on one channel should read: the style in force, the default, and whether the job has its own. */
export interface OutreachStyle { channel: OutreachChannel; label: string; inForce: string; defaultStyle: string; isCustom: boolean }
/** The styles of the job a place is on. */
export async function loadOutreachStyles(placeId: string) {
  return (await gql<{ jobCandidate: { job: { outreachStyles: OutreachStyle[] } } | null }>(
    `query OutreachStyles($id: ID!) { jobCandidate(id: $id) { job { id outreachStyles { channel label inForce: style defaultStyle isCustom } } } }`, { id: placeId })).jobCandidate?.job.outreachStyles ?? [];
}
/** Asks Kith ATS to draft a message to a person about the job (a model writes it). Nothing is sent. */
export async function draftOutreach(placeId: string, channel: OutreachChannel) {
  return (await gql<{ draftOutreach: { subject: string; message: string; tone: string } }>(
    `mutation DraftOutreach($input: DraftOutreachInput!) { draftOutreach(input: $input) { subject message tone } }`, { input: { jobCandidateId: placeId, channel } })).draftOutreach;
}
/** Sets how a job's outreach on a channel should read. Null goes back to the default. */
export async function setOutreachStyle(jobId: string, channel: OutreachChannel, style: string | null) {
  await gql(`mutation SetOutreachStyle($input: SetOutreachStyleInput!) { setOutreachStyle(input: $input) { job { id } } }`, { input: { jobId, channel, style } });
}

/** One thing that happened to a person: a stage move or a decision (STAGE), a note (NOTE), or something an agent did (AGENT). */
export interface HistoryEntry {
  id: string; kind: "STAGE" | "NOTE" | "AGENT"; occurredAt: string;
  actor: { label: string | null; user: { id: string } | null } | null;
  job: { id: string; title: string } | null;
  candidate: { id: string; name: string } | null;
  fromStage: Stage | null; toStage: Stage | null; decision: Decision | null; reason: string | null; noteText: string | null; agentName: string | null; agentStatus: string | null;
}
const ENTRY = `id kind occurredAt actor { label user { id } } job { id title } candidate { id name } fromStage toStage decision reason noteText agentName agentStatus`;
const historyPage = (history: (Connection<HistoryEntry> & { totalCount: number }) | undefined) =>
  ({ entries: (history?.edges ?? []).map(edge => edge.node), total: history?.totalCount ?? 0, next: history?.pageInfo.hasNextPage ? history.pageInfo.endCursor : null });
/** What has happened to a person on every job, newest first: one page of 50, and how many there are in all. */
export async function loadHistory(candidateId: string, category: "DECISIONS" | "NOTES" | "SYSTEM" | null, after: string | null = null) {
  const history = (await gql<{ candidate: { history: Connection<HistoryEntry> & { totalCount: number } } | null }>(
    `query PersonHistory($id: ID!, $filter: AuditFilter, $after: String) { candidate(id: $id) { id history(filter: $filter, first: 50, after: $after) { totalCount pageInfo { hasNextPage endCursor } edges { node { ${ENTRY} } } } } }`,
    { id: candidateId, filter: category ? { category } : null, after })).candidate?.history;
  return historyPage(history);
}
/** What has happened on one job, to everyone on it, newest first. */
export async function loadJobAudit(jobId: string, category: "DECISIONS" | "NOTES" | "SYSTEM" | null, after: string | null = null) {
  const trail = (await gql<{ job: { auditTrail: Connection<HistoryEntry> & { totalCount: number } } | null }>(
    `query JobAudit($id: ID!, $filter: AuditFilter, $after: String) { job(id: $id) { id auditTrail(filter: $filter, first: 50, after: $after) { totalCount pageInfo { hasNextPage endCursor } edges { node { ${ENTRY} } } } } }`,
    { id: jobId, filter: category ? { category } : null, after })).job?.auditTrail;
  return historyPage(trail);
}

/** A link that shows a person's profile to a client. Kith ATS serves the page at `url`. */
export interface ProfileShare { id: string; url: string; status: string; isAnonymised: boolean; clientNote: string | null; job: { id: string } | null }
const SHARE = `id url status isAnonymised clientNote job { id }`;
/** The links already made for a person. */
export const loadShares = (candidateId: string) =>
  allPages<ProfileShare>(async after => (await gql<{ profileShares: Connection<ProfileShare> }>(
    `query PersonShares($ids: [ID!]!, $after: String) { profileShares(filter: { candidateIds: $ids }, first: 200, after: $after) { pageInfo { hasNextPage endCursor } edges { node { ${SHARE} } } } }`, { ids: [candidateId], after })).profileShares);
/** Makes a link to a person's profile, named or blind (which cannot be changed after), with a note for the client. */
export async function createShare(candidateId: string, jobId: string | undefined, isAnonymised: boolean, clientNote: string) {
  return (await gql<{ createProfileShare: { profileShare: ProfileShare } }>(
    `mutation CreateShare($input: CreateProfileShareInput!) { createProfileShare(input: $input) { profileShare { ${SHARE} } } }`, { input: { candidateId, jobId, isAnonymised, clientNote: clientNote.trim() || null } })).createProfileShare.profileShare;
}
/** Changes the note on a link already made. */
export async function updateShare(profileShareId: string, clientNote: string) {
  return (await gql<{ updateProfileShare: { profileShare: ProfileShare } }>(
    `mutation UpdateShare($input: UpdateProfileShareInput!) { updateProfileShare(input: $input) { profileShare { ${SHARE} } } }`, { input: { profileShareId, clientNote: clientNote.trim() || null } })).updateProfileShare.profileShare;
}

// ─── DOCUMENTS ──────────────────────────────────────────────────────────────
/** Attaches an uploaded file (src/upload.ts) to a person. Kith ATS reads it and fills in what it can of their record. */
export async function attachDocument(candidateId: string, file: { key: string; filename: string; mimeType: string }) {
  await gql(`mutation AttachDocument($input: AttachCandidateDocumentInput!) { attachCandidateDocument(input: $input) { candidateDocument { id } changedFields } }`, { input: { candidateId, uploadKey: file.key, filename: file.filename, mimeType: file.mimeType } });
}
/** Asks Kith ATS to read one of a person's documents again. */
export async function reanalyseDocument(documentId: string) {
  await gql(`mutation ReanalyseDocument($input: ReanalyseCandidateDocumentInput!) { reanalyseCandidateDocument(input: $input) { candidateDocument { id } } }`, { input: { candidateDocumentId: documentId } });
}

/** A message an outreach agent in Kith ATS wrote and kept for a person on a job, waiting to be approved, sent or set aside. */
export interface StoredDraft { id: string; channel: "EMAIL" | "LINKEDIN" | "SMS" | "WHATSAPP"; subject: string | null; body: string; status: "DRAFT" | "APPROVED" | "SENT" | "DISMISSED" }
export async function loadStoredDrafts(placeId: string) {
  return (await gql<{ jobCandidate: { outreachDrafts: { edges: { node: StoredDraft }[] } } | null }>(
    `query StoredDrafts($id: ID!) { jobCandidate(id: $id) { id outreachDrafts(first: 20) { edges { node { id channel subject body status } } } } }`, { id: placeId })).jobCandidate?.outreachDrafts.edges.map(edge => edge.node) ?? [];
}
/**
 * Marks a stored draft approved, sent or dismissed. Nothing is sent by Kith ATS. `DRAFT` puts a follow-up that was
 * sent or dismissed back to waiting (src/pages/toContact/), which Kith ATS refuses while another one waits.
 */
export async function reviewDraft(outreachDraftId: string, status: "APPROVED" | "SENT" | "DISMISSED" | "DRAFT") {
  await gql(`mutation ReviewDraft($input: ReviewOutreachDraftInput!) { reviewOutreachDraft(input: $input) { outreachDraft { id status } } }`, { input: { outreachDraftId, status } });
}
