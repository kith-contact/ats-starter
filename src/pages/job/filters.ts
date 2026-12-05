// A job's three views of its people, and what each one's search, chips and
// filters ask Kith ATS for. Kith ATS does the searching and filtering: this
// file turns what is ticked on screen into its `JobCandidateFilter`.
//
//   review   people waiting for a Yes or No (new and longlisted, undecided)
//   screen   people being worked: longlist to offer
//   board    everyone, by stage
import type { FilterDefinition } from "@epicbagel/saas-kit/lib/filter-types";
import type { QuickFilter } from "@epicbagel/saas-kit/primitives/quick-filters";
import { GRADE_CHIPS } from "../../grades";
import { CHANNELS } from "../../people/Contacted";
import type { PlacesRequest, Teammate } from "../../people/data";
import { SCREEN_STAGES, stageLabel } from "../../stages";

export type View = "review" | "screen" | "board";
/** What is ticked on a view, by filter id. An unticked filter is absent. */
export type Filters = Record<string, any>;
/** One shortlist delivered to the job (Kith ATS's `Tranche`). */
export interface Wave { id: string; ordinal: number; name: string; narrative: string | null }

/** "Wave 3 · Name", without repeating a name that already starts "Wave 3". */
export function waveLabel(wave: Wave) {
  const rest = wave.name.replace(new RegExp(`^wave\\s*${wave.ordinal}\\s*[-—,:·]*\\s*`, "i"), "").trim();
  return rest ? `Wave ${wave.ordinal} · ${rest}` : `Wave ${wave.ordinal}`;
}

// ─── THE CHIPS ──────────────────────────────────────────────────────────────
// The row of one-press filters over each view. Chips in one `group` replace each other; pressing the lit one clears it.
export const CHIPS: Record<View, QuickFilter[]> = {
  review: [
    ...GRADE_CHIPS.map(chip => ({ ...chip, group: "grade" })),
    { id: "week", label: "New this week", filters: { addedWithin: "7" }, group: "recency" },
    { id: "month", label: "New this month", filters: { addedWithin: "30" }, group: "recency" },
  ],
  screen: [
    { id: "uncontacted", label: "Uncontacted", filters: { contacted: false }, group: "contact" },
    { id: "any-stage", label: "All", filters: {}, group: "stage" },
    ...(["CONTACTED", "REPLIED", "SCREENED"] as const).map(stage => ({ id: stage, label: stageLabel(stage), filters: { stage }, group: "stage" })),
  ],
  board: GRADE_CHIPS,
};

// ─── THE FILTERS ────────────────────────────────────────────────────────────
// Behind the funnel button beside the search. To add one: a line here, and a line in `placesRequest` below that sends it.
export function filterSchema(view: View, waves: Wave[], team: Teammate[]): FilterDefinition[] {
  return [
    { id: "verified", field: "verified", label: "Verified email only", type: "boolean" },
    { id: "hasNote", field: "hasNote", label: "Notes", type: "boolean", booleanMode: "tri-state", trueLabel: "Has a note", falseLabel: "No note" },
    { id: "hasCall", field: "hasCall", label: "Call transcript", type: "boolean", booleanMode: "tri-state", trueLabel: "Has a transcript", falseLabel: "No transcript" },
    { id: "channels", field: "channels", label: "Contacted via", type: "multiselect", options: CHANNELS.map(channel => ({ value: channel.id, label: channel.label })) },
    ...(team.length ? [{ id: "owner", field: "owner", label: "Owner", type: "enum" as const, options: team.map(user => ({ value: user.id, label: user.name })) }] : []),
    ...(team.length ? [{ id: "knownBy", field: "knownBy", label: "Known by", type: "enum" as const, options: team.map(user => ({ value: user.id, label: user.name })) }] : []),
    ...(view === "review" ? [{
      id: "outcome", field: "outcome", label: "Review outcome", type: "enum" as const,
      options: [{ value: "yes", label: "Kept" }, { value: "no", label: "Ruled out" }, { value: "reviewed", label: "All reviewed" }, { value: "all", label: "Everyone" }],
    }] : []),
    ...(view !== "board" && waves.length ? [{ id: "wave", field: "wave", label: "Wave", type: "enum" as const, options: waves.map(wave => ({ value: wave.id, label: waveLabel(wave) })) }] : []),
  ];
}

const ticked = (value: unknown) => (value === true ? true : value === false ? false : undefined);

/** What to read for a view with these filters and this search. */
export function placesRequest(view: View, filters: Filters, search: string): PlacesRequest {
  const filter: Record<string, unknown> = {};
  let orderBy: PlacesRequest["orderBy"] = "HIGHEST_SCORE"; // the board: everyone, the best fit first in each column
  if (view === "screen") {
    filter.stages = filters.stage ? [filters.stage] : SCREEN_STAGES;
    orderBy = "NEWEST_CANDIDATE";
  } else if (view === "review") {
    orderBy = "NEWEST_ADDED";
    if (filters.outcome === "yes") filter.decisions = ["YES"];
    else if (filters.outcome === "no") filter.decisions = ["NO"];
    else if (filters.outcome === "reviewed") filter.isDecided = true;
    else if (filters.outcome !== "all") Object.assign(filter, { stages: ["SOURCED", "LONGLIST"], isDecided: false }); // the queue itself
  }
  if (search.trim()) filter.search = search.trim().slice(0, 200);
  if (filters.grade) filter.grades = [filters.grade];
  if (filters.verified === true) filter.isEmailVerified = true;
  if (ticked(filters.hasNote) !== undefined) filter.hasNote = filters.hasNote;
  if (ticked(filters.hasCall) !== undefined) filter.hasCall = filters.hasCall;
  if (ticked(filters.contacted) !== undefined) filter.isContacted = filters.contacted;
  if (Array.isArray(filters.channels) && filters.channels.length) filter.contactChannels = filters.channels;
  if (filters.knownBy) filter.knownByUserId = filters.knownBy;
  if (filters.addedWithin) filter.addedWithinDays = Number(filters.addedWithin);
  if (filters.wave && view !== "board") filter.trancheId = filters.wave;
  return { filter, orderBy, ownerId: filters.owner || undefined };
}

/** True when a search or a filter is narrowing the view, so an empty list means "no matches", not "nobody yet". */
export const isNarrowed = (filters: Filters, search: string) => !!search.trim() || Object.values(filters).some(value => (Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== ""));
