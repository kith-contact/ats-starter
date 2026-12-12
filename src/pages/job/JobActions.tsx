// What can be done with the job itself, from its header: rename it, set or
// change its client, open the client, and archive it: one "Actions" menu in
// the header (the kit's PageHeaderActions), so a long title keeps its room.
import { useState } from "react";
import { useNavigate } from "react-router";
import { Archive, Building2, Pencil } from "lucide-react";
import { ArchiveConfirmationDialog } from "@epicbagel/saas-kit/primitives/archive-confirmation-dialog";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { PageHeaderActions } from "@epicbagel/saas-kit/primitives/page-header-actions";
import { ApiError, gql, useLoad } from "../../api";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { HAS_CLIENTS, loadClientOptions } from "../Jobs";

export interface JobInHeader { id: string; title: string; briefRevision: number; status: string; client: { id: string; name: string } | null }

const RENAME = `mutation RenameJob($input: EditJobBriefInput!) { editJobBrief(input: $input) { job { id title briefRevision } } }`;
const SET_CLIENT = `mutation SetJobClient($input: SetJobClientInput!) { setJobClient(input: $input) { job { id client { id name } } } }`;
const ARCHIVE = `mutation ArchiveJob($input: SetJobStatusInput!) { setJobStatus(input: $input) { job { id status } } }`;

export function JobActions({ job, onChanged, say }: { job: JobInHeader; onChanged: () => Promise<unknown>; say: (problem: string | null) => void }) {
  const navigate = useNavigate();
  const [doing, setDoing] = useState<"rename" | "client" | "archive" | null>(null);
  const [busy, setBusy] = useState(false);

  async function archive() {
    setBusy(true);
    say(null);
    try { await gql(ARCHIVE, { input: { jobId: job.id, status: "ARCHIVED" } }); navigate("/jobs"); }
    catch { say("Could not archive job"); setBusy(false); setDoing(null); }
  }

  return (
    <>
      <PageHeaderActions presentation="menu" mobileLabel="Actions" actions={[
        { id: "rename", label: "Rename", icon: <Pencil />, variant: "outline", onSelect: () => setDoing("rename") },
        ...(HAS_CLIENTS ? [
          { id: "client", label: job.client ? "Change client" : "Set client", icon: <Building2 />, variant: job.client ? "ghost" as const : "outline" as const, title: job.client ? `Change the client (${job.client.name})` : undefined, onSelect: () => setDoing("client") },
          ...(job.client ? [{ id: "view-client", label: `View client: ${job.client.name}`, variant: "ghost" as const, onSelect: () => navigate(`/clients/${job.client!.id}`) }] : []),
        ] : []),
        ...(job.status === "ARCHIVED" ? [] : [{ id: "archive", label: "Archive", icon: <Archive />, variant: "ghost" as const, tone: "destructive" as const, separatorBefore: true, title: "Archive this job", onSelect: () => setDoing("archive") }]),
      ]} />
      {doing === "rename" ? <RenameDialog job={job} onSaved={onChanged} onClose={() => setDoing(null)} /> : null}
      {doing === "client" ? <ClientDialog job={job} onSaved={onChanged} onClose={() => setDoing(null)} /> : null}
      <ArchiveConfirmationDialog open={doing === "archive"} onOpenChange={open => { if (!open) setDoing(null); }} title="Archive job" itemName={job.title}
        descriptionSuffix="? Its pipeline, decisions and documents will be kept." loading={busy} onConfirm={() => void archive()} />
    </>
  );
}

function RenameDialog({ job, onSaved, onClose }: { job: JobInHeader; onSaved: () => Promise<unknown>; onClose: () => void }) {
  const [title, setTitle] = useState(job.title);
  async function save() {
    // The title is part of the job's brief, which is saved against the revision it was read at.
    try { await gql(RENAME, { input: { jobId: job.id, baseRevision: job.briefRevision, title: title.trim() } }); }
    catch { await onSaved(); throw new Error("Couldn't rename the job"); }
    await onSaved();
  }
  return (
    <FormDialog title="Rename job" canSubmit={!!title.trim() && title.trim() !== job.title} onSubmit={save} onClose={onClose}>
      <FormField label="Job title" htmlFor="rename-job"><Input id="rename-job" required autoFocus maxLength={300} value={title} onChange={event => setTitle(event.target.value)} /></FormField>
    </FormDialog>
  );
}

/** Pick one of the workspace's clients and leads, or type a new company's name: Kith ATS finds the company with that name or makes one. */
function ClientDialog({ job, onSaved, onClose }: { job: JobInHeader; onSaved: () => Promise<unknown>; onClose: () => void }) {
  const clients = useLoad(loadClientOptions, []);
  const [companyId, setCompanyId] = useState("");
  const [companyName, setCompanyName] = useState("");
  async function save() {
    try { await gql(SET_CLIENT, { input: { jobId: job.id, ...(companyId ? { companyId } : { companyName: companyName.trim() }), ...(job.client ? { replacingClientId: job.client.id } : {}) } }); }
    catch (caught) {
      const code = caught instanceof ApiError ? caught.code : undefined;
      void onSaved();
      throw new Error(code === "JOB_CLIENT_CHANGED" ? "This job's client was changed meanwhile. It has been read again." : code === "INVALID_INPUT" ? "Enter the client's company name, not a placeholder such as “Unknown”." : "Couldn't set the client. Please try again.");
    }
    await onSaved();
  }
  return (
    <FormDialog title={job.client ? "Change client" : "Set client"} submitLabel={job.client ? "Change client" : "Set client"} canSubmit={!!companyId || !!companyName.trim()} onSubmit={save} onClose={onClose}>
      <FormField label="Existing clients" htmlFor="job-client-pick">
        <NativeSelect id="job-client-pick" value={companyId} onChange={event => setCompanyId(event.target.value)} options={[{ value: "", label: clients.loading ? "Loading clients…" : "Choose a client…" }, ...(clients.data ?? []).filter(client => client.id !== job.client?.id).map(client => ({ value: client.id, label: client.name }))]} />
      </FormField>
      <FormField label="Or a new company" htmlFor="job-client-new" description="Type a company name to find or create a client.">
        <Input id="job-client-new" maxLength={300} disabled={!!companyId} value={companyName} onChange={event => setCompanyName(event.target.value)} />
      </FormField>
    </FormDialog>
  );
}
