// A job's Documents tab: the files its brief was built from (a job spec, notes
// from the client, a call transcript). Dropping one sends it to Kith ATS, which
// reads it and merges what it says into the brief. A document is downloaded
// from a link Kith ATS makes when it is asked for, good for two minutes.
import { useEffect, useState } from "react";
import { DocumentListItem, DocumentUploadPanel, formatFileSize } from "@recruiteros/recruit-ui/recruit/document-list";
import { allPages, gql, useLoad, type Connection } from "../../api";
import { DOCUMENT_TYPES, uploadFile } from "../../upload";
import { When } from "../../When";

type Kind = "INFO" | "SPEC" | "TRANSCRIPT" | "OTHER";
interface JobDocument { id: string; filename: string; kind: Kind; sizeBytes: number | null; summary: string | null; isProcessing: boolean; uploadedAt: string }

// ─── THE WORDS ──────────────────────────────────────────────────────────────
const KINDS: { value: Kind; label: string }[] = [{ value: "INFO", label: "Info doc" }, { value: "SPEC", label: "Job spec" }, { value: "TRANSCRIPT", label: "Transcript" }, { value: "OTHER", label: "Other" }];

const DOCUMENTS = `query JobDocuments($id: ID!, $after: String) { job(id: $id) { id documents(first: 50, after: $after) { edges { node { id filename kind sizeBytes summary isProcessing uploadedAt } } pageInfo { hasNextPage endCursor } } } }`;
const LINK = `query JobDocumentLink($id: ID!, $after: String) { job(id: $id) { id documents(first: 50, after: $after) { edges { node { id downloadUrl } } pageInfo { hasNextPage endCursor } } } }`;
const ADD = `mutation AddJobDocument($input: AddJobDocumentInput!) { addJobDocument(input: $input) { document { id } } }`;
const DELETE = `mutation DeleteJobDocument($input: DeleteJobDocumentInput!) { deleteJobDocument(input: $input) { deletedJobDocumentId } }`;

const loadDocuments = (jobId: string) => allPages<JobDocument>(async after => (await gql<{ job: { documents: Connection<JobDocument> } | null }>(DOCUMENTS, { id: jobId, after })).job?.documents);

/** Sends one file to Kith ATS and adds it to the job. Jobs.tsx uses it too, for a job made by dropping its documents. */
export async function addJobDocument(jobId: string, file: File, kind: Kind) {
  const uploaded = await uploadFile(file, "JOB_DOCUMENT", jobId);
  await gql(ADD, { input: { jobId, uploadKey: uploaded.key, filename: uploaded.filename, mimeType: uploaded.mimeType, kind } });
}

export function DocumentsTab({ jobId, onChanged }: { jobId: string; /** The brief follows a new document: the job is read again. */ onChanged: () => void }) {
  const documents = useLoad(() => loadDocuments(jobId), [jobId]);
  const [kind, setKind] = useState<Kind>("INFO");
  const [uploading, setUploading] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  // A new document is read for a little while: look again until none is being read.
  const reading = documents.data?.some(document => document.isProcessing);
  useEffect(() => {
    if (!reading) return;
    const timer = setInterval(() => void documents.reload().then(onChanged), 4000);
    return () => clearInterval(timer);
  }, [reading]);

  async function run(what: string, work: () => Promise<unknown>) {
    setProblem(null);
    try { await work(); } catch (caught) { setProblem(`${what} ${caught instanceof Error ? caught.message : ""}`); }
    await documents.reload();
    onChanged();
  }
  async function add(files: File[]) {
    setUploading(files.length);
    for (const file of files) await run(`${file.name} was not added.`, () => addJobDocument(jobId, file, kind));
    setUploading(0);
  }
  /** Asks for the document's link now (it lasts two minutes) and opens it in a new tab. */
  async function download(document: JobDocument) {
    const links = await allPages<{ id: string; downloadUrl: string | null }>(async after => (await gql<{ job: { documents: Connection<{ id: string; downloadUrl: string | null }> } | null }>(LINK, { id: jobId, after })).job?.documents);
    const url = links.find(link => link.id === document.id)?.downloadUrl;
    if (url) window.open(url, "_blank", "noopener,noreferrer"); else setProblem(`${document.filename} is not held in Kith ATS's storage.`);
  }

  return (
    <DocumentUploadPanel<Kind>
      title="Documents"
      count={documents.data?.length ?? 0}
      loading={documents.loading}
      error={problem ?? documents.error ?? undefined}
      accept={DOCUMENT_TYPES}
      uploading={uploading > 0}
      onFiles={add}
      kindSelect={{ value: kind, options: KINDS, onValueChange: setKind }}
      labels={{ dropzone: "Drop job documents, or choose files", dropzoneDescription: "Each extraction merges into the job brief. Choose the document kind above before uploading.", uploading: `Uploading ${uploading} ${uploading === 1 ? "file" : "files"}…` }}
      empty={{ title: "No documents yet", description: "Drop one above to start building this job's brief." }}
    >
      {(documents.data ?? []).map(document => (
        <DocumentListItem
          key={document.id}
          name={document.filename}
          kind={{ label: KINDS.find(k => k.value === document.kind)?.label ?? "Other" }}
          meta={<>{formatFileSize(document.sizeBytes)} · <When value={document.uploadedAt} tone="muted" /></>}
          summary={document.summary}
          processing={document.isProcessing}
          labels={{ download: "Download original file", processing: "Analyzing… extracting the brief and re-scoring candidates." }}
          onDownload={() => run(`${document.filename} could not be opened.`, () => download(document))}
          onDelete={() => run(`${document.filename} was not deleted.`, () => gql(DELETE, { input: { documentId: document.id } }))}
        />
      ))}
    </DocumentUploadPanel>
  );
}
