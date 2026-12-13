// Jobs, each with who it is for and how its pipeline stands: the open ones first, with chips for
// closed and archived ones. Opens a job.
// "New job" is this app's one form: copy NewJobDialog for the next one.
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Briefcase, Plus } from "lucide-react";
import { JobClientBadge } from "@recruiteros/recruit-ui/recruit/job-client-badge";
import { JobSummaryCard } from "@recruiteros/recruit-ui/recruit/job-summary-card";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { Heading } from "@epicbagel/saas-kit/primitives/heading";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { FileDropzone } from "@epicbagel/saas-kit/primitives/file-dropzone";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { SentimentLabel } from "@epicbagel/saas-kit/primitives/sentiment-dot";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { Textarea } from "@epicbagel/saas-kit/primitives/textarea";
import { allPages, gql, useLoad, type Connection } from "../api";
import { CompanyLogo, type Company } from "../CompanyLogo";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { hasModule } from "../config";
import { KithSourcing, useKithConnected, useOnReturn } from "../KithSourcing";
import { StartInClaude } from "../StartInClaude";
import { DOCUMENT_TYPES } from "../upload";
import { addJobDocument } from "./job/DocumentsTab";
import { KIND } from "../stages";
import { When } from "../When";

export interface Job {
  id: string;
  title: string;
  location: string | null;
  status: "OPEN" | "DRAFT" | "CLOSED" | "ARCHIVED";
  /** The job's search in Kith Sourcing, if it has one. A draft with one is a search Kith is still reading. */
  kithSearch: { status: string | null } | null;
  /** Set by this screen: a draft Kith is still reading, listed as open. */
  fromKith?: boolean;
  createdAt: string;
  updatedAt: string;
  client: Company | null;
  pipelineSummary: { total: number; lastChangedAt: string | null; stages: { stage: string; count: number }[] } | null;
}

const OPEN_JOBS = `query OpenJobs($after: String) {
  jobs(first: 100, after: $after, filter: { statuses: [OPEN, DRAFT, CLOSED, ARCHIVED] }) {
    edges { node { id title location status createdAt updatedAt client { name website logoUrl } kithSearch { status } pipelineSummary { total lastChangedAt stages { stage count } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

/**
 * A draft Kith made from a brief: listed as open, tagged "Synced from Kith", until Kith names the role.
 * Every other draft (a private brief behind a lead's shortlist) stays out.
 */
export const isKithDraft = (job: Job) => job.status === "DRAFT" && !!job.kithSearch;

/** Every job but drafts (a Kith search's draft aside), newest first. A Kith draft is listed as open. */
const loadJobs = async () => (await allPages<Job>(async after => (await gql<{ jobs: Connection<Job> }>(OPEN_JOBS, { after })).jobs))
  .filter(job => job.status !== "DRAFT" || isKithDraft(job))
  .map(job => (isKithDraft(job) ? { ...job, status: "OPEN" as const, fromKith: true } : job))
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

// ─── THE CHIPS AND THE FILTERS ──────────────────────────────────────────────
// The screen opens on the open jobs. Archived jobs show only under "Archived". Each chip says how many it holds.
const chips = (jobs: Job[] = []) => {
  const count = (status: Job["status"]) => jobs.filter(job => job.status === status).length;
  return [
    { id: "open", label: "Open", filters: { status: "OPEN" }, count: count("OPEN") },
    { id: "closed", label: "Closed", filters: { status: "CLOSED" }, count: count("CLOSED") },
    { id: "archived", label: "Archived", filters: { status: "ARCHIVED" }, count: count("ARCHIVED") },
    { id: "all", label: "All", filters: {}, count: jobs.filter(job => job.status !== "ARCHIVED").length },
  ];
};
const kept = (job: Job, filters: Record<string, any>) => (!filters.status || job.status === filters.status) && (!filters.client || job.client?.name === filters.client);

/** Stages that are not "in pipeline": placed and ruled out. (People waiting for a first look are counted apart, as "To review".) */
const DONE = ["HIRED", "REJECTED"];
const found = (job: Job, query: string) => `${job.title} ${job.client?.name ?? ""} ${job.location ?? ""}`.toLowerCase().includes(query.trim().toLowerCase());

export function JobsPage() {
  const navigate = useNavigate();
  const { data: jobs, error, loading, reload } = useLoad(loadJobs, []);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, any>>({ status: "OPEN" });
  const kithConnected = useKithConnected();
  const shown = jobs?.filter(job => (job.status === "ARCHIVED") === (filters.status === "ARCHIVED") && kept(job, filters));
  const clients = [...new Set((jobs ?? []).flatMap(job => (job.client ? [job.client.name] : [])))].sort();
  // A search started in Kith makes its job by itself: read the jobs again when the person comes back to this tab.
  useOnReturn(reload);

  return (
    <PageShell width="wide" padding="relaxed">
      {/* First-run call-out: how to start changing this app in Claude Code. Yours to delete (see src/StartInClaude.tsx). */}
      <StartInClaude />
      {/* Kith Sourcing, at the top: once connected, drop a brief here to start a search in Kith; "Connect" until then. Yours to delete (see src/KithSourcing.tsx). */}
      <KithSourcing blank={jobs?.length === 0} />
      {/* No visible title: the screen is plainly the jobs list. Screen readers still get its heading. */}
      <Heading level={1} visuallyHidden>Jobs</Heading>
      {/* The kit's list: the search box, the grid, and what to show while loading, on an error and when empty. */}
      <ResourceList<Job>
        title="Jobs"
        showTitle={false}
        variant="flush"
        data={shown}
        loading={loading && !jobs}
        error={error ? new Error(error) : null}
        refetch={reload}
        showFilters
        // A search (and with it the job) starts from the drop zone above. "New job" is for one you already have:
        // a quiet place on the search row, beside the filters and in their size, and in the empty state.
        filterActions={jobs?.length && !kithConnected ? <Button size="toolbar" variant="outline" onClick={() => setAdding(true)}><Plus />New job</Button> : undefined}
        filterSchema={[
          { id: "status", field: "status", label: "Status", type: "enum", options: [{ value: "OPEN", label: "Open" }, { value: "CLOSED", label: "Closed" }, { value: "ARCHIVED", label: "Archived" }] },
          ...(HAS_CLIENTS && clients.length ? [{ id: "client", field: "client", label: "Client", type: "enum" as const, options: clients.map(name => ({ value: name, label: name })) }] : []),
        ]}
        filters={filters}
        onFiltersChange={setFilters}
        filterPredicate={() => true} // `shown` is already what the chips and filters keep
        quickFilters={chips(jobs)}
        quickFiltersAppearance="underline"
        showViewToggle={false}
        searchTerm={search}
        onSearchChange={setSearch}
        searchPredicate={found}
        searchPlaceholder={HAS_CLIENTS ? "Search by title or client…" : "Search by title…"}
        renderItem={job => <JobCard key={job.id} job={job} onOpen={() => navigate(`/jobs/${job.id}`)} />}
        renderEmpty={() => jobs?.length
          ? <EmptyState variant="search" size="md" icon={Briefcase} title="No jobs match this view" description="Try another filter or search." />
          : <EmptyState variant="empty" size="md" icon={Briefcase} title="No jobs yet." description={kithConnected ? "Drop a brief above. The search shows up here as a job." : "Searches you start show up here as jobs. You can add one by hand too."} action={kithConnected ? undefined : { label: "New job", onClick: () => setAdding(true), variant: "outline" }} />}
      />
      {adding ? <NewJobDialog onClose={() => setAdding(false)} onCreated={id => navigate(`/jobs/${id}`)} /> : null}
    </PageShell>
  );
}

/** One job at a glance. Every card has the same rows, so a page of them lines up. */
export function JobCard({ job, onOpen }: { job: Job; onOpen: () => void }) {
  // The API lists only the stages with someone in them.
  const count = (stages: (stage: string) => boolean) => (job.pipelineSummary?.stages ?? []).filter(s => stages(s.stage)).reduce((sum, s) => sum + s.count, 0);
  const waiting = count(stage => stage === "SOURCED");
  const moving = count(stage => stage !== "SOURCED" && !DONE.includes(stage));
  const quiet = (value: number) => <Text as="span" variant="inherit" tone="muted">{value}</Text>;
  // The later of the job's own last change and the last change to anyone on it.
  const touched = [job.updatedAt, job.pipelineSummary?.lastChangedAt].filter((when): when is string => !!when).sort().at(-1);
  return (
    <JobSummaryCard
      title={job.title}
      logo={job.client ? <CompanyLogo company={job.client} /> : undefined}
      badge={job.client ? <JobClientBadge name={job.client.name} title={`Client: ${job.client.name}`} /> : undefined}
      facts={[
        ...(job.location ? [{ id: "location", label: "Location", value: job.location }] : []),
        { id: "status", label: "Status", value: <SentimentLabel sentiment={job.status === "OPEN" && !job.fromKith ? "positive" : "neutral"}>{job.fromKith ? "draft" : job.status.toLowerCase()}</SentimentLabel> },
        { id: "waiting", label: "To review", value: waiting ? <Text as="span" variant="inherit" weight="medium" tone="warning">{waiting}</Text> : quiet(0) },
        { id: "moving", label: "In pipeline", value: moving ? <Text as="span" variant="inherit" weight="medium">{moving}</Text> : quiet(0) },
        { id: "total", label: "Total", value: quiet(job.pipelineSummary?.total ?? 0) },
        { id: "touched", label: "Last touched", value: <When value={touched} tone="muted" /> },
        { id: "created", label: "Created", value: <When value={job.createdAt} tone="muted" /> },
      ]}
      onSelect={onOpen}
      footer={job.fromKith ? <Badge variant="primary" shape="rounded" size="micro-compact" font="mono" transform="uppercase" data-from-kith>Synced from Kith</Badge> : undefined}
    />
  );
}

interface ClientOption { id: string; name: string }
interface NewJob { id: string; briefRevision: number }

const CLIENTS = `query Clients($after: String) {
  companies(first: 200, after: $after, filter: { relationships: [CLIENT, LEAD], isArchived: false }) {
    edges { node { id name } }
    pageInfo { hasNextPage endCursor }
  }
}`;
const CREATE_JOB = `mutation CreateJob($input: CreateJobInput!) { createJob(input: $input) { job { id briefRevision } } }`;
const EDIT_BRIEF = `mutation EditBrief($input: EditJobBriefInput!) { editJobBrief(input: $input) { job { id briefRevision } } }`;

/** A job has a client when this is an agency's app and it has the "clients" module (both in kith.config.json). */
export const HAS_CLIENTS = KIND === "agency" && hasModule("clients");

export const loadClientOptions = async () => (HAS_CLIENTS ? (await allPages<ClientOption>(async after => (await gql<{ companies: Connection<ClientOption> }>(CLIENTS, { after })).companies)).sort((a, b) => a.name.localeCompare(b.name)) : []);

/** The pattern for a form: fields in state, one `save` that writes and throws on failure, and FormDialog round it. */
export function NewJobDialog({ onClose, onCreated, client }: { onClose: () => void; onCreated: (jobId: string) => void; /** The client the job is for, when it is opened from that client's screen: the picker is left out. */ client?: { id: string; name: string } }) {
  const clients = useLoad(() => (client ? Promise.resolve([]) : loadClientOptions()), []);
  const [title, setTitle] = useState("");
  const [companyId, setCompanyId] = useState(client?.id ?? "");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const created = useRef<NewJob | null>(null);
  const sent = useRef(0); // how many documents have gone

  async function save() {
    // Two calls: createJob takes a title and a client, and everything else is the job's brief.
    // The new job is remembered, so if the second call fails, a second try does not open the job twice.
    const job = (created.current ??= (await gql<{ createJob: { job: NewJob } }>(CREATE_JOB, { input: { title: title.trim(), companyId: companyId || undefined } })).createJob.job);
    const brief = { location: location.trim() || undefined, description: description.trim() || undefined };
    if (brief.location || brief.description) {
      await gql(EDIT_BRIEF, { input: { jobId: job.id, baseRevision: job.briefRevision, ...brief } }).catch(() => {
        throw new Error("The job is open, but its location and description did not save. Try again, or cancel to carry on without them.");
      });
    }
    // The brief's documents, one at a time: the first is the job spec. Kith ATS reads each into the brief. One that is sent is not sent again.
    while (files.length) {
      const [file] = files;
      await addJobDocument(job.id, file, sent.current++ ? "INFO" : "SPEC").catch(caught => {
        throw new Error(`The job is open, but ${file.name} was not added. ${caught instanceof Error ? caught.message : ""} Try again, or cancel and add it from the job's Documents tab.`);
      });
      files.shift();
    }
  }
  // Closing once the job exists goes to it, whether its brief saved or not.
  const close = () => (created.current ? onCreated(created.current.id) : onClose());

  return (
    <FormDialog title={client ? `Create a job for ${client.name}` : "New job"} description="It opens straight away, ready for people to be added." submitLabel="Open job" canSubmit={!!title.trim()} onSubmit={save} onClose={close}>
      <FormField label="Job title" htmlFor="job-title">
        <Input id="job-title" required autoFocus value={title} onChange={event => setTitle(event.target.value)} placeholder="Head of Sales" />
      </FormField>
      {HAS_CLIENTS && !client ? (
        <FormField label="Client" htmlFor="job-client" description="Your clients and leads. Leave it empty if you do not know yet.">
          <NativeSelect id="job-client" value={companyId} onChange={event => setCompanyId(event.target.value)} options={[{ value: "", label: clients.loading ? "Loading…" : "No client yet" }, ...(clients.data ?? []).map(c => ({ value: c.id, label: c.name }))]} />
        </FormField>
      ) : null}
      <FormField label="Location" htmlFor="job-location">
        <Input id="job-location" value={location} onChange={event => setLocation(event.target.value)} placeholder="London, hybrid" />
      </FormField>
      <FormField label="About the role" htmlFor="job-description">
        <Textarea id="job-description" rows={4} value={description} onChange={event => setDescription(event.target.value)} />
      </FormField>
      {/* The brief's own documents (a job spec, notes from the client): Kith ATS reads them into the brief once the job is open. */}
      <FileDropzone multiple accept={DOCUMENT_TYPES} onFiles={added => setFiles(current => [...current, ...added])} label="Drop the role's documents, or choose files" description={files.length ? files.map(file => file.name).join(", ") : "Optional. PDF, Word, Markdown, text or HTML."} />
    </FormDialog>
  );
}
