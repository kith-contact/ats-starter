// Calls: transcripts that reach Kith ATS from a call-notes service a recruiter
// connected there (Granola, Fathom and the like). Most are matched to a person
// by email. The ones Kith ATS could not place wait in the inbox to be attached
// to someone, or dismissed. Everything the Calls screens read and change is here.
//
// This app cannot connect a call-notes service or fetch calls from one: Kith
// ATS refuses an app like this both (`connectCallNotes`, `syncCallNotes`).
import { allPages, gql, type Connection } from "../../api";
import type { Grade } from "../../grades";

export interface Participant { name: string | null; email: string | null }
/** Someone a call could belong to: one of Kith ATS's guesses, or a person found by searching. */
export interface CallPerson { id: string; name: string; currentTitle: string | null; currentCompany: string | null; location: string | null; photoUrl: string | null; linkedinUrl: string | null }
const PERSON = `id name currentTitle currentCompany location photoUrl linkedinUrl`;

/** A call nobody has been matched to yet. */
export interface UnmatchedCall {
  id: string; title: string | null; preview: string | null; summary: string | null; participants: Participant[]; heldAt: string | null; source: string | null;
  suggestedCandidates: CallPerson[];
  /** Whose call it is: the teammate whose call-notes account it came from. */
  isOwnedByViewer: boolean; owner: { id: string; name: string } | null;
  /** The participant who is probably the candidate, when Kith ATS holds nobody with their email. */
  suggestedPerson: { name: string; email: string | null } | null;
}
export interface MatchedCall {
  id: string; title: string | null; preview: string | null; summary: string | null; source: string | null; heldAt: string | null;
  links: { edges: { node: { candidate: { id: string; name: string } } }[] };
}
/** What narrows either list: Kith ATS's `UnmatchedCallFilter` (the matched list takes its `search` and `sources`). */
export interface CallsFilter { search?: string; sources?: string[]; hasSuggestedCandidates?: boolean }

const UNMATCHED = `query UnmatchedCalls($filter: UnmatchedCallFilter, $after: String) {
  unmatchedCalls(filter: $filter, first: 25, after: $after) {
    hasAnyCallArrived
    pageInfo { hasNextPage endCursor }
    edges { node { id title preview summary participants { name email } heldAt source suggestedCandidates { ${PERSON} } isOwnedByViewer owner { id name } suggestedPerson { name email } } }
  }
}`;
const MATCHED = `query MatchedCalls($filter: CallFilter, $after: String) {
  calls(filter: $filter, first: 25, after: $after) {
    pageInfo { hasNextPage endCursor }
    edges { node { id title preview summary source heldAt links(first: 50) { edges { node { candidate { id name } } } } } }
  }
}`;

/** The inbox, newest first (200 at most), and whether any call has ever reached the workspace. */
export async function loadUnmatched(filter: CallsFilter) {
  let arrived = false;
  const calls = await allPages<UnmatchedCall>(async after => {
    const { unmatchedCalls } = await gql<{ unmatchedCalls: Connection<UnmatchedCall> & { hasAnyCallArrived: boolean } }>(UNMATCHED, { filter, after });
    arrived = unmatchedCalls.hasAnyCallArrived;
    return unmatchedCalls;
  }, 200);
  return { calls, arrived };
}
/** The calls already matched to someone, newest first (200 at most). */
export const loadMatched = ({ search, sources }: CallsFilter) =>
  allPages<MatchedCall>(async after => (await gql<{ calls: Connection<MatchedCall> }>(MATCHED, { filter: { search, sources }, after })).calls, 200);

/** What was said on a call still in the inbox. */
export async function loadUnmatchedTranscript(id: string) {
  const call = (await gql<{ unmatchedCall: { transcript: string | null; segments: { speaker: string | null; text: string }[] | null } | null }>(`query UnmatchedCallTranscript($id: ID!) { unmatchedCall(id: $id) { transcript segments { speaker text } } }`, { id })).unmatchedCall;
  return call ? { content: call.transcript ?? "", segments: call.segments?.map(segment => ({ speaker: segment.speaker ?? "Speaker", text: segment.text })) ?? null } : null;
}

/** People whose name holds `query`, ten at most. Under two letters finds nobody. */
export async function searchPeople(query: string): Promise<CallPerson[]> {
  const text = query.trim();
  if (text.length < 2) return [];
  const { candidates } = await gql<{ candidates: { edges: { node: CallPerson }[] } }>(`query CallPeople($search: String!) { candidates(filter: { search: $search, isArchived: false }, first: 50) { edges { node { ${PERSON} } } } }`, { search: text });
  return candidates.edges.map(edge => edge.node).filter(person => person.name.toLowerCase().includes(text.toLowerCase())).slice(0, 10);
}

// ─── CHANGES ────────────────────────────────────────────────────────────────
/** Attaches a call in the inbox to a person: it becomes one of their calls. */
export const attachCall = (unmatchedCallId: string, candidateId: string) =>
  gql(`mutation AttachCall($input: AttachUnmatchedCallInput!) { attachUnmatchedCall(input: $input) { unmatchedCall { id status } } }`, { input: { unmatchedCallId, candidateId } });
/** Attaches a call to someone new, added by name. Someone who already has that email is used instead. */
export const attachCallToNew = (unmatchedCallId: string, name: string, email?: string) =>
  gql(`mutation AttachCallToNew($input: AttachUnmatchedCallToNewCandidateInput!) { attachUnmatchedCallToNewCandidate(input: $input) { unmatchedCall { id status } } }`, { input: { unmatchedCallId, name, email: email?.trim() || undefined } });
/** Takes a call out of the inbox without attaching it to anyone. */
export const dismissCall = (unmatchedCallId: string) =>
  gql(`mutation DismissCall($input: DismissUnmatchedCallInput!) { dismissUnmatchedCall(input: $input) { unmatchedCall { id status } } }`, { input: { unmatchedCallId } });
/** Adds another person to a call that is already matched. */
export const linkCall = (callId: string, candidateId: string) =>
  gql(`mutation LinkCall($input: LinkCallToCandidateInput!) { linkCallToCandidate(input: $input) { callLink { id } } }`, { input: { callId, candidateId } });

// ─── A JOB'S "FROM CALLS" ───────────────────────────────────────────────────
/** Someone a call suggests for a job: what they said fits its brief. */
export interface CallSuggestion {
  candidate: CallPerson & { email: string | null; favouritedAt: string | null };
  call: { id: string; heldAt: string | null } | null;
  grade: Grade; reason: string | null; suggestedAction: string | null; blockers: string[]; status: "OPEN" | "DISMISSED"; dismissedAt: string | null;
}
/** A job's suggestions from calls, open and dismissed. */
export const loadSuggestions = (jobId: string) =>
  allPages<CallSuggestion>(async after => (await gql<{ job: { callSuggestions: Connection<CallSuggestion> } | null }>(`query JobCallSuggestions($id: ID!, $after: String) {
    job(id: $id) { id callSuggestions(first: 100, after: $after) { pageInfo { hasNextPage endCursor } edges { node { candidate { ${PERSON} email favouritedAt } call { id heldAt } grade reason suggestedAction blockers status dismissedAt } } } }
  }`, { id: jobId, after })).job?.callSuggestions);
/** Sets a suggestion aside, or (with `reopen`) brings it back. */
export async function setSuggestionDismissed(jobId: string, suggestion: CallSuggestion, reopen = false) {
  const input = { jobId, candidateId: suggestion.candidate.id, callId: suggestion.call?.id };
  if (reopen) await gql(`mutation ReopenCallSuggestion($input: ReopenJobCallSuggestionInput!) { reopenJobCallSuggestion(input: $input) { suggestion { status } } }`, { input });
  else await gql(`mutation DismissCallSuggestion($input: DismissJobCallSuggestionInput!) { dismissJobCallSuggestion(input: $input) { suggestion { status } } }`, { input });
}
