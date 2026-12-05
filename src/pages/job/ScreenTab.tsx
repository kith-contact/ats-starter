// A job's Screen list: the people being worked, from the longlist to an offer.
// The same card as Review (src/people/ReviewCard.tsx) with other controls:
// the next step, "Contacted via", rule out, and withdrew.
import { Users } from "lucide-react";
import { CandidateCardList } from "@recruiteros/recruit-ui/recruit/candidate-card-list";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import type { Place } from "../../people/data";
import { ReviewCard } from "../../people/ReviewCard";
import { CHIPS, isNarrowed } from "./filters";
import type { PeopleTabProps } from "./ReviewTab";

export function ScreenTab({ people, loading, error, reload, search, onSearchChange, filters, onFiltersChange, schema, work }: PeopleTabProps) {
  return (
    <CandidateCardList<Place>
      title="Screen"
      columnsViewId="job-people"
      getItemKey={place => place.id}
      scrollNavigation={{ label: "Browse the people in screening", topOffset: 64, getItem: place => ({ label: place.candidate.name, imageSrc: place.candidate.photoUrl ?? undefined }) }}
      data={people}
      loading={loading}
      error={error ? new Error(error) : null}
      refetch={reload}
      enableServerSearch
      searchTerm={search}
      onSearchChange={onSearchChange}
      searchPlaceholder="Search name, company, role…"
      showFilters
      filterSchema={schema}
      filters={filters}
      onFiltersChange={onFiltersChange}
      quickFilters={CHIPS.screen}
      quickFiltersShowLabel={false}
      renderItem={place => <ReviewCard place={place} mode="screen" work={work} />}
      renderEmpty={() => isNarrowed(filters, search)
        ? <EmptyState variant="search" size="md" icon={Users} title="No candidates match this view" description="Clear the search or filters to see everyone being screened." />
        : <EmptyState variant="empty" size="md" icon={Users} title="Nothing to screen yet" description="Say Yes to someone in Review and they land here on the longlist, ready to contact and move on." />}
    />
  );
}
