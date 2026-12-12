// What the Rolodex reads and changes: everyone in the workspace that the
// search and filters keep (200 at most, as Kith ATS's own app shows), the jobs
// each is on, their current roles, the roles suggested for them, and the
// signals about them. The screen holds no GraphQL of its own.
//
// A person's jobs and current roles are read in two workspace-wide lists by
// the people on the page, not under each person: a list of lists costs more
// than one query may (see "The API" in AGENTS.md).
import { allPages, gql, type Connection } from "../../api";
import type { Grade } from "../../grades";
import type { Availability, Person, Teammate } from "../../people/data";
import type { Stage } from "../../stages";
import { LAST_CONTACT, type LastContact } from "../activity/data";

/** The most people the Rolodex shows at once. Search or filter to reach the rest. */
export const LIMIT = 200;

/** One of a person's places on a job, as their card reads it. */
export interface CardPlace {
  id: string; stage: Stage; grade: Grade | null; score: number | null; adjustedScore: number | null; confidence: string | null;
  decisionReason: string | null; decidedAt: string | null; decidedBy: Teammate | null; notes: string | null;
  candidate: { id: string }; job: { id: string; title: string; companyName: string | null };
}
/** A role suggested for a person from what Kith ATS knows of them. */
export interface SuggestedRole { label: string; score: number | null; job: { id: string } | null }

/** A person as the Rolodex holds them: what a card shows, and enough to open the person view. */
export interface RolodexPerson extends Person {
  availability: Availability; availabilityFollowUpOn: string | null;
  /** A note kept on the person themselves. */
  notes: string | null;
  /** The last message, call or meeting with them, a "contacted via" mark on a job, or a recorded call. Null when there has been none. */
  lastContact: LastContact | null;
  /** The person they are in Kith ATS, when it has linked one: whether they are a client's contact too, and whose. */
  person: { isClientContact: boolean; company: { relationship: "CLIENT" | "LEAD" | null } | null } | null;
  /** The company record they work at today, when Kith ATS has matched one: signals about it are theirs too. */
  currentEmployer: { id: string } | null;
  places: CardPlace[];
  suggestedRoles: SuggestedRole[];
}

const PERSON = `id name currentTitle currentCompany location email phone linkedinUrl photoUrl bannerUrl isEmailVerified favouritedAt
  availability availabilityFollowUpOn notes currentEmployer { id } ${LAST_CONTACT} person { isClientContact company { relationship } }`;
const PEOPLE = `query Rolodex($filter: CandidateFilter!, $first: Int!) { candidates(filter: $filter, first: $first) { edges { node { ${PERSON} } } } }`;
const ONE = `query RolodexPerson($id: ID!) { candidate(id: $id) { ${PERSON} } }`;
const PLACES = `query RolodexPlaces($ids: [ID!]!, $after: String) {
  jobCandidates(filter: { candidateIds: $ids }, first: 200, after: $after) {
    edges { node { id stage grade score adjustedScore confidence decisionReason decidedAt decidedBy { id name } notes candidate { id } job { id title companyName } } }
    pageInfo { hasNextPage endCursor }
  }
}`;
const ROLES = `query RolodexCurrentRoles($ids: [ID!]!, $after: String) {
  candidateEmployments(filter: { candidateIds: $ids, isCurrent: true }, first: 200, after: $after) {
    edges { node { id startDate candidate { id } } }
    pageInfo { hasNextPage endCursor }
  }
}`;
const SUGGESTED = `query RolodexSuggestedRoles($ids: [ID!]!) { candidates(filter: { ids: $ids }, first: 200) { edges { node { id roleRecommendations { label score job { id } } } } } }`;

type Row = Omit<RolodexPerson, "employments" | "places" | "suggestedRoles">;
interface Role { id: string; startDate: string | null; candidate: { id: string } }

/** Adds to each person the jobs they are on, when their current role began, and the roles suggested for them. */
async function withTheRest(rows: Row[]): Promise<RolodexPerson[]> {
  const ids = rows.map(row => row.id);
  if (!ids.length) return [];
  const [places, roles, suggested] = await Promise.all([
    allPages<CardPlace>(async after => (await gql<{ jobCandidates: Connection<CardPlace> }>(PLACES, { ids, after })).jobCandidates),
    allPages<Role>(async after => (await gql<{ candidateEmployments: Connection<Role> }>(ROLES, { ids, after })).candidateEmployments),
    // Suggestions are an extra: a card is whole without them, so a failure here does not fail the screen.
    gql<{ candidates: { edges: { node: { id: string; roleRecommendations: SuggestedRole[] } }[] } }>(SUGGESTED, { ids }).then(answer => answer.candidates.edges.map(edge => edge.node), () => []),
  ]);
  return rows.map(row => ({
    ...row,
    places: places.filter(place => place.candidate.id === row.id),
    employments: { edges: roles.filter(role => role.candidate.id === row.id).map(node => ({ node })) },
    suggestedRoles: suggested.find(person => person.id === row.id)?.roleRecommendations ?? [],
  }));
}

/** The people `filter` keeps (Kith ATS's `CandidateFilter`: see filters.ts), `LIMIT` at most. */
export async function loadRolodex(filter: Record<string, unknown>) {
  const { candidates } = await gql<{ candidates: { edges: { node: Row }[] } }>(PEOPLE, { filter, first: LIMIT });
  return withTheRest(candidates.edges.map(edge => edge.node));
}

/** One person by id, for a link to them. Null when the workspace has no such person. */
export async function loadRolodexPerson(id: string) {
  const { candidate } = await gql<{ candidate: Row | null }>(ONE, { id });
  return candidate ? (await withTheRest([candidate]))[0] : null;
}

/** The workspace's members, for the Owner and Known by filters. */
export async function loadTeam() {
  return (await gql<{ users: { edges: { node: Teammate }[] } }>(`query RolodexTeam { users(first: 200) { edges { node { id name } } } }`)).users.edges.map(edge => edge.node);
}

/** Adds a person from a few words about them: Kith ATS reads the words and fills in the record. Someone it already holds is matched, not added twice. */
export async function addContact(description: string) {
  const answer = await gql<{ addCandidateFromDescription: { wasCreated: boolean; candidate: { id: string; name: string } } }>(
    `mutation AddContact($input: AddCandidateFromDescriptionInput!) { addCandidateFromDescription(input: $input) { wasCreated candidate { id name } } }`, { input: { description } });
  return answer.addCandidateFromDescription;
}

/** Adds a person from an uploaded CV (src/upload.ts): Kith ATS reads it, fills in the record and their career, and keeps the file. */
export async function addContactFromCv(file: { key: string; filename: string; mimeType: string }) {
  const answer = await gql<{ addCandidateFromCv: { wasCreated: boolean; candidate: { id: string; name: string } } }>(
    `mutation AddContactFromCv($input: AddCandidateFromCvInput!) { addCandidateFromCv(input: $input) { wasCreated candidate { id name } } }`, { input: { uploadKey: file.key, filename: file.filename, mimeType: file.mimeType } });
  return answer.addCandidateFromCv;
}
