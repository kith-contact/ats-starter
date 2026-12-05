// The Rolodex's filters (behind the funnel beside the search), and what the
// search, the filters and the signal chip ask Kith ATS for. Kith ATS does the
// searching and filtering: this turns what is ticked into its `CandidateFilter`.
// To add a filter: a line in `filterSchema`, and a line in `rolodexFilter` that sends it.
import { Users } from "lucide-react";
import type { FilterDefinition } from "@epicbagel/saas-kit/lib/filter-types";
import type { Availability, Teammate } from "../../people/data";
import { kindsFor } from "./signals";

/** Whether someone is looking, in this app's words. */
export const AVAILABILITY: Record<Availability, string> = { OPEN_TO_WORK: "Open to work", OPEN_LATER: "Open later", NOT_LOOKING: "Not looking", UNKNOWN: "Unknown" };

/** What is ticked, by filter id. An unticked filter is absent. */
export type Filters = Record<string, any>;

export function filterSchema(team: Teammate[]): FilterDefinition[] {
  const members = team.map(user => ({ value: user.id, label: user.name }));
  return [
    { id: "availability", field: "availability", label: "Availability", type: "enum", options: Object.entries(AVAILABILITY).map(([value, label]) => ({ value, label })) },
    { id: "favourites", field: "favourites", label: "Favourites only", type: "boolean" },
    { id: "isEmailVerified", field: "isEmailVerified", label: "Verified email only", type: "boolean" },
    { id: "hasLinkedin", field: "hasLinkedin", label: "LinkedIn profiles only", type: "boolean" },
    { id: "unassigned", field: "unassigned", label: "Unassigned only", type: "boolean" },
    { id: "location", field: "location", label: "Location contains", type: "text", placeholder: "London, NYC…" },
    { id: "locationCity", field: "locationCity", label: "City", type: "text", placeholder: "London" },
    { id: "locationRegion", field: "locationRegion", label: "Region", type: "text", placeholder: "Greater London" },
    { id: "locationCountryCode", field: "locationCountryCode", label: "Country code", type: "text", placeholder: "GB" },
    { id: "locationUnknown", field: "locationUnknown", label: "Location unknown", type: "boolean" },
    { id: "currentTitle", field: "currentTitle", label: "Title contains", type: "text", placeholder: "Account Executive…" },
    { id: "hasEmail", field: "hasEmail", label: "Email addresses only", type: "boolean" },
    { id: "hasNote", field: "hasNote", label: "Candidates with notes", type: "boolean" },
    { id: "hasCallTranscript", field: "hasCallTranscript", label: "Candidates with call transcripts", type: "boolean" },
    ...(members.length ? [
      { id: "ownerUserId", field: "ownerUserId", label: "Owner", type: "enum" as const, options: members, icon: Users },
      { id: "knownByUserId", field: "knownByUserId", label: "Known by", type: "enum" as const, options: members, icon: Users },
    ] : []),
  ];
}

const words = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

/** People who are not archived, narrowed by the filters, the search (a name, a title or a company) and the signal chip. */
export function rolodexFilter(filters: Filters, search: string, signalGroup: string | null) {
  const filter: Record<string, unknown> = { isArchived: false };
  if (filters.availability) filter.availability = filters.availability;
  if (filters.favourites) filter.isFavourite = true;
  if (filters.isEmailVerified) filter.isEmailVerified = true;
  if (filters.hasLinkedin) filter.hasLinkedin = true;
  if (filters.ownerUserId) filter.ownerIds = [filters.ownerUserId];
  else if (filters.unassigned) filter.isUnassigned = true; // Kith ATS refuses the two together
  if (filters.knownByUserId) filter.knownByUserId = filters.knownByUserId;
  if (filters.hasEmail) filter.hasEmail = true;
  if (filters.hasNote) filter.hasNote = true;
  if (filters.hasCallTranscript) filter.hasCall = true;
  if (words(filters.currentTitle)) filter.titleContains = words(filters.currentTitle);
  const location = { contains: words(filters.location), city: words(filters.locationCity), region: words(filters.locationRegion), countryCode: words(filters.locationCountryCode)?.toUpperCase(), isUnknown: filters.locationUnknown ? true : undefined };
  if (Object.values(location).some(value => value !== undefined)) filter.location = Object.fromEntries(Object.entries(location).filter(([, value]) => value !== undefined));
  if (search.trim()) filter.search = search.trim().slice(0, 200);
  const kinds = kindsFor(signalGroup);
  if (kinds) filter.relationshipSignalKinds = kinds;
  return filter;
}

/** True when a search, a filter or a chip is narrowing the list, so an empty list means "no matches", not "nobody yet". */
export const isNarrowed = (filters: Filters, search: string, signalGroup: string | null) =>
  !!search.trim() || !!signalGroup || Object.values(filters).some(value => value !== undefined && value !== null && value !== "" && value !== false);
