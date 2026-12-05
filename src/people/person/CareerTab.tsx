// The person view's second tab: their documents, where they have worked, and
// the facts Kith ATS holds about them (deal sizes, languages and the like).
import { useState } from "react";
import { CandidateCareerHistoryTimeline } from "@recruiteros/recruit-ui/recruit/candidate-career-history-timeline";
import { CandidateFactList, formatFactValue } from "@recruiteros/recruit-ui/recruit/candidate-fact-list";
import { DocumentList, DocumentListItem, formatFileSize } from "@recruiteros/recruit-ui/recruit/document-list";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { PanelSection } from "@epicbagel/saas-kit/primitives/panel-section";
import { SectionHeader } from "@epicbagel/saas-kit/primitives/section-header";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { When } from "../../When";
import { careerItems, deleteDocument, loadCareer } from "../data";
import type { PersonTabProps } from "../PersonDialog";

const KINDS = {
  RESUME: { label: "CV", tone: "info" },
  COVER_LETTER: { label: "Cover letter", tone: "default" },
  PORTFOLIO: { label: "Portfolio", tone: "default" },
  REFERENCE: { label: "Reference", tone: "success" },
  OTHER: { label: "Other", tone: "default" },
} as const;

/** How many roles the timeline shows at first, and adds with each "Show more roles". */
const STEP = 30;

export function CareerTab({ person, change }: PersonTabProps) {
  const [shown, setShown] = useState(STEP);
  const career = useLoad(() => loadCareer(person.id, shown), [person.id, shown]);
  const documents = person.documents.edges.map(edge => edge.node);
  return (
    <>
      {/* Documents are attached in Kith ATS: an app like this one can list and delete them, not upload or open them. */}
      <PanelSection border="bottom">
        <SectionHeader label="Documents" count={documents.length} />
        <DocumentList count={documents.length} density="compact" empty={{ title: "No documents yet", description: "A CV or notes attached to this person in Kith ATS show here." }}>
          {documents.map(document => (
            <DocumentListItem
              key={document.id}
              density="compact"
              name={document.filename}
              kind={KINDS[document.kind]}
              meta={<>{formatFileSize(document.sizeBytes)} · <When value={document.uploadedAt} tone="muted" /></>}
              summary={document.summary}
              onDelete={() => change(`${document.filename} was not deleted.`, () => deleteDocument(document.id))}
            />
          ))}
        </DocumentList>
      </PanelSection>

      <PanelSection border="bottom">
        <SectionHeader label="Career timeline" count={career.data?.roles.length} />
        {career.error
          ? <Text size="sm" tone="destructive">Career history could not be loaded.</Text>
          : <CandidateCareerHistoryTimeline items={careerItems(career.data?.roles ?? [])} loading={career.loading} emptyDescription="Career history has not been imported yet." />}
        {career.error ? <Button variant="outline" onClick={() => void career.reload()}>Retry</Button> : null}
        {career.data?.hasMore ? <Button variant="outline" onClick={() => setShown(count => count + STEP)}>Show more roles</Button> : null}
      </PanelSection>

      {/* Draws nothing until there is a fact. */}
      <CandidateFactList facts={person.facts.edges.map(({ node: fact }) => ({ id: fact.id, label: fact.kind.replace(/_/g, " "), value: formatFactValue(fact.value) }))} />
    </>
  );
}
