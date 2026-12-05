// Placements: the people who reached the last stage of a job (HIRED: "Placed"
// for an agency, "Hired" in-house), each with the terms of the hire. A
// placement is that person's place on the job (Kith ATS's `JobCandidate`), so
// there is nothing to create: move someone to that stage and they are here.
import { allPages, gql, type Connection } from "../../api";
import type { Teammate } from "../../people/data";

export interface Placement {
  /** The place's id (a `JobCandidate`). */
  id: string;
  /** Changes whenever the terms do. Sent back with a save, so two people can't overwrite each other. */
  placementVersion: string;
  owner: { id: string } | null;
  /** Money comes as text ("95000.00"), in `currency` (an ISO code such as GBP). */
  offerSalary: string | null; placementFee: string | null; currency: string;
  /** A date with no time: "2027-01-12". */
  startDate: string | null;
  notes: string | null;
  candidate: { id: string; name: string; currentTitle: string | null };
  job: { id: string; title: string; companyName: string | null };
}

const PLACEMENTS = `query Placements($filter: JobCandidateFilter!, $after: String) {
  jobCandidates(filter: $filter, first: 200, after: $after) {
    edges { node { id placementVersion owner { id } offerSalary placementFee currency startDate notes candidate { id name currentTitle } job { id title companyName } } }
    pageInfo { hasNextPage endCursor }
  }
  users(first: 200) { edges { node { id name } } }
}`;

/** Every placement in the workspace, or one job's, and the workspace's members (a placement's owner is one of them). */
export async function loadPlacements(jobId?: string) {
  let team: Teammate[] = [];
  const filter = { stages: ["HIRED"], ...(jobId ? { jobIds: [jobId] } : {}) };
  const placements = await allPages<Placement>(async after => {
    const answer = await gql<{ jobCandidates: Connection<Placement>; users: { edges: { node: Teammate }[] } }>(PLACEMENTS, { filter, after });
    team = answer.users.edges.map(edge => edge.node);
    return answer.jobCandidates;
  });
  return { placements, team };
}

/** A placement's terms as the form holds them. `owner` is a member's id, or "none". */
export interface Terms { startDate: string; owner: string; offerSalary: string; placementFee: string; currency: string; notes: string }
export const termsOf = (placement: Placement): Terms => ({
  startDate: placement.startDate ?? "", owner: placement.owner?.id ?? "none", offerSalary: placement.offerSalary ?? "", placementFee: placement.placementFee ?? "", currency: placement.currency ?? "", notes: placement.notes ?? "",
});

/** Saves a placement's terms. An emptied field is cleared. The owner is sent only when it changed, so one who has left the workspace is not wiped by saving something else. */
export async function savePlacement(placement: Placement, terms: Terms) {
  const input = {
    jobCandidateId: placement.id, expectedVersion: placement.placementVersion,
    ...(terms.owner === termsOf(placement).owner ? {} : { ownerId: terms.owner === "none" ? null : terms.owner }),
    offerSalary: terms.offerSalary.trim() || null, placementFee: terms.placementFee.trim() || null, currency: terms.currency.trim().toUpperCase(),
    startDate: terms.startDate || null, notes: terms.notes.trim() || null,
  };
  await gql(`mutation SavePlacement($input: UpdatePlacementInput!) { updatePlacement(input: $input) { jobCandidate { id placementVersion } } }`, { input });
}
