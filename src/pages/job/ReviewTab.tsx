// A job's review queue: the people waiting for a Yes or No, newest first, each
// a full card (src/people/ReviewCard.tsx). Yes sends someone on to the
// longlist and the Screen list; No rules them out.
import { CheckCircle2, SearchX, Users } from "lucide-react";
import { CandidateCardList } from "@recruiteros/recruit-ui/recruit/candidate-card-list";
import type { FilterDefinition } from "@epicbagel/saas-kit/lib/filter-types";
import { Callout } from "@epicbagel/saas-kit/primitives/callout";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import type { Place } from "../../people/data";
import { ReviewCard } from "../../people/ReviewCard";
import type { Work } from "../../people/work";
import { CHIPS, isNarrowed, waveLabel, type Filters, type Wave } from "./filters";

export interface PeopleTabProps {
  people: Place[] | undefined;
  loading: boolean;
  error: string | null;
  reload: () => void;
  search: string;
  onSearchChange: (search: string) => void;
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  schema: FilterDefinition[];
  work: Work;
}

interface ReviewTabProps extends PeopleTabProps {
  /** The wave the list is filtered to, shown above it with what was searched and why. */
  wave?: Wave;
  /** True when the job has people and none of them is waiting: the queue has been worked through. */
  cleared: boolean;
  onGoToScreen: () => void;
}

export function ReviewTab({ people, loading, error, reload, search, onSearchChange, filters, onFiltersChange, schema, work, wave, cleared, onGoToScreen }: ReviewTabProps) {
  return (
    <Stack gap="sm">
      {wave ? (
        <Callout padding="compact">
          <Stack as="section" aria-label={waveLabel(wave)} gap="xs">
            <Text as="span" size="sm" weight="medium">{waveLabel(wave)}</Text>
            {wave.narrative?.trim() ? <Text size="sm" tone="muted" whitespace="pre-line">{wave.narrative.trim()}</Text> : null}
          </Stack>
        </Callout>
      ) : null}
      {/* Recruit UI's list of cards: the search, the chips, the funnel, one or two cards a row (remembered), and a strip of faces to jump by. */}
      <CandidateCardList<Place>
        title="Review queue"
        columnsViewId="job-people"
        getItemKey={place => place.id}
        scrollNavigation={{ label: "Browse the review queue", topOffset: 64, getItem: place => ({ label: place.candidate.name, imageSrc: place.candidate.photoUrl ?? undefined }) }}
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
        quickFilters={CHIPS.review}
        quickFiltersShowLabel={false}
        renderItem={place => <ReviewCard place={place} mode="review" work={work} />}
        renderEmpty={() => isNarrowed(filters, search)
          ? <EmptyState variant="search" size="md" icon={SearchX} title="No candidates match this view" description="Clear the search or filters to see the whole review queue." />
          : cleared
            ? <EmptyState variant="success" size="md" icon={CheckCircle2} title="Review queue clear" description="Everyone has a Yes or a No. Next: work the people you kept in Screen." action={{ label: "Go to Screen", onClick: onGoToScreen }} />
            : <EmptyState variant="empty" size="md" icon={Users} title="No candidates yet" description="People added to this job show up here to review." />}
      />
    </Stack>
  );
}
