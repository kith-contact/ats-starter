// A job's pipeline as a board: a column for each stage and a small card for
// each person (src/people/BoardCard.tsx). A card moves by a drag or from its
// move menu; a press opens the person.
import { CandidatePipelineBoard } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-board";
import { BoardCard } from "../../people/BoardCard";
import type { Place } from "../../people/data";
import { STAGES, type Stage } from "../../stages";
import { CHIPS, isNarrowed } from "./filters";
import type { PeopleTabProps } from "./ReviewTab";

const COLUMNS = STAGES.map(stage => ({ id: stage.id, title: stage.label, tone: stage.tone }));

export function BoardTab({ people, loading, error, search, onSearchChange, filters, onFiltersChange, schema, work }: PeopleTabProps) {
  const occupied = new Set(people?.map(place => place.stage));
  const openingStage = COLUMNS.find(column => occupied.has(column.id));
  return (
    <CandidatePipelineBoard<Place>
      columns={COLUMNS}
      defaultStage={openingStage?.id}
      items={people}
      loading={loading}
      error={error ?? undefined}
      getId={place => place.id}
      getStage={place => place.stage}
      getName={place => place.candidate.name}
      // The card shows in its new stage while the move saves, and goes back if this rejects.
      onMove={(place, stage) => work.move(place, stage as Stage)}
      columnHeadingLevel={2}
      // The board's own toolbar. Kith ATS does the narrowing: `people` is already who matches.
      searchTerm={search}
      onSearchChange={onSearchChange}
      searchPlaceholder="Search name, company, role…"
      filterSchema={schema}
      filters={filters}
      onFiltersChange={onFiltersChange}
      quickFilters={CHIPS.board}
      narrowed={isNarrowed(filters, search)}
      empty={{ title: "Nobody on this job yet", description: "Say Yes to someone in Review and they move through the pipeline here." }}
      labels={{ columnEmpty: stage => `Nobody in ${stage}` }}
      renderCard={place => <BoardCard place={place} onOpen={() => work.open(place)} />}
    />
  );
}
