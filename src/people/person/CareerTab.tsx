// The person view's second tab: their documents, where they have worked, and
// the facts Kith ATS holds about them (deal sizes, languages and the like).
import { useState } from "react";
import { CandidateCareerHistoryTimeline } from "@recruiteros/recruit-ui/recruit/candidate-career-history-timeline";
import { CandidateFactList, formatFactValue } from "@recruiteros/recruit-ui/recruit/candidate-fact-list";
import { DocumentListItem, DocumentUploadPanel, formatFileSize } from "@recruiteros/recruit-ui/recruit/document-list";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { PanelSection } from "@epicbagel/saas-kit/primitives/panel-section";
import { SectionHeader } from "@epicbagel/saas-kit/primitives/section-header";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { When } from "../../When";
import { DOCUMENT_TYPES, uploadFile } from "../../upload";
import { attachDocument, careerItems, deleteDocument, loadCareer, reanalyseDocument } from "../data";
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
  const [uploading, setUploading] = useState(0);
  /** One file at a time, in order: each is uploaded, then attached. */
  async function attach(files: File[]) {
    setUploading(files.length);
    try { for (const file of files) await change(`${file.name} was not attached.`, async () => attachDocument(person.id, await uploadFile(file, "CANDIDATE_DOCUMENT", person.id))); }
    catch { /* said at the top of the dialog */ }
    finally { setUploading(0); }
  }
  return (
    <>
      {/* Drop a CV or notes to attach them: Kith ATS reads each and fills in what it can of the record. Only the CV has a link to open (the Contact tab). */}
      <DocumentUploadPanel
        title="Documents"
        count={documents.length}
        density="compact"
        border="bottom"
        accept={DOCUMENT_TYPES}
        uploading={uploading > 0}
        onFiles={attach}
        labels={{ dropzone: "Drop candidate documents, or choose files", dropzoneDescription: "AI extracts skills and experience, then enriches the candidate profile.", uploading: `Uploading ${uploading} ${uploading === 1 ? "file" : "files"}…` }}
        empty={{ title: "No documents yet", description: "Drop a CV or any notes above to attach them to this person." }}
      >
        {documents.map(document => (
          <DocumentListItem
            key={document.id}
            density="compact"
            name={document.filename}
            kind={KINDS[document.kind]}
            meta={<>{formatFileSize(document.sizeBytes)} · <When value={document.uploadedAt} tone="muted" /></>}
            summary={document.summary}
            onReanalyse={() => change(`${document.filename} was not read again.`, () => reanalyseDocument(document.id))}
            onDelete={() => change(`${document.filename} was not deleted.`, () => deleteDocument(document.id))}
          />
        ))}
      </DocumentUploadPanel>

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
