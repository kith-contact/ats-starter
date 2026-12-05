// Open jobs, each with how many people are at each stage. Opens a job's board.
// "New job" is this app's one form: copy NewJobDialog for the next one.
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Briefcase, Plus } from "lucide-react";
import { JobClientBadge } from "@recruiteros/recruit-ui/recruit/job-client-badge";
import { JobSummaryCard } from "@recruiteros/recruit-ui/recruit/job-summary-card";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { Skeleton } from "@epicbagel/saas-kit/primitives/skeleton";
import { Textarea } from "@epicbagel/saas-kit/primitives/textarea";
import { allPages, gql, useLoad, type Connection } from "../api";
import { FormDialog } from "../FormDialog";
import { hasModule } from "../config";
import { StartInClaude } from "../StartInClaude";
import { KIND, STAGES } from "../stages";

interface Job {
  id: string;
  title: string;
  location: string | null;
  client: { name: string } | null;
  pipelineSummary: { total: number; stages: { stage: string; count: number }[] } | null;
}

const OPEN_JOBS = `query OpenJobs($after: String) {
  jobs(first: 100, after: $after, filter: { statuses: [OPEN] }) {
    edges { node { id title location client { name } pipelineSummary { total stages { stage count } } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

const loadJobs = () => allPages<Job>(async after => (await gql<{ jobs: Connection<Job> }>(OPEN_JOBS, { after })).jobs);

export function JobsPage() {
  const navigate = useNavigate();
  const { data: jobs, error, loading } = useLoad(loadJobs, []);
  const [adding, setAdding] = useState(false);

  return (
    <PageShell width="wide">
      {/* First-run call-out: how to start changing this app in Claude Code. Yours to delete (see src/StartInClaude.tsx). */}
      <StartInClaude />
      <PageHeader title="Open jobs" description="Each job you are working, and how many people are at each stage.">
        <Button size="sm" onClick={() => setAdding(true)}><Plus />New job</Button>
      </PageHeader>
      {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      {loading && !jobs ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Skeleton preset="card-md" /><Skeleton preset="card-md" /></div>
      ) : jobs?.length === 0 ? (
        <EmptyState variant="empty" size="md" icon={Briefcase} title="No open jobs yet" description="Open your first job to start adding people to it." action={{ label: "New job", onClick: () => setAdding(true) }} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {jobs?.map(job => {
            // The API lists only the stages with someone in them; STAGES puts them in pipeline order.
            const counts = new Map(job.pipelineSummary?.stages.map(s => [s.stage, s.count]));
            const facts = STAGES.filter(stage => counts.get(stage.id)).map(stage => ({ id: stage.id, label: stage.label, value: counts.get(stage.id) }));
            return (
              <JobSummaryCard
                key={job.id}
                title={job.title}
                subtitle={job.location ?? undefined}
                badge={job.client ? <JobClientBadge name={job.client.name} /> : undefined}
                facts={facts.length ? facts : [{ id: "none", label: "Nobody on this job yet", value: 0 }]}
                onSelect={() => navigate(`/jobs/${job.id}`)}
              />
            );
          })}
        </div>
      )}
      {adding ? <NewJobDialog onClose={() => setAdding(false)} onCreated={id => navigate(`/jobs/${id}`)} /> : null}
    </PageShell>
  );
}

interface Company { id: string; name: string }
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
const HAS_CLIENTS = KIND === "agency" && hasModule("clients");

const loadClients = async () => (HAS_CLIENTS ? (await allPages<Company>(async after => (await gql<{ companies: Connection<Company> }>(CLIENTS, { after })).companies)).sort((a, b) => a.name.localeCompare(b.name)) : []);

/** The pattern for a form: fields in state, one `save` that writes and throws on failure, and FormDialog round it. */
function NewJobDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (jobId: string) => void }) {
  const clients = useLoad(loadClients, []);
  const [title, setTitle] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const created = useRef<NewJob | null>(null);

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
  }
  // Closing once the job exists goes to it, whether its brief saved or not.
  const close = () => (created.current ? onCreated(created.current.id) : onClose());

  return (
    <FormDialog title="New job" description="It opens straight away, ready for people to be added." submitLabel="Open job" canSubmit={!!title.trim()} onSubmit={save} onClose={close}>
      <FormField label="Job title" htmlFor="job-title">
        <Input id="job-title" required autoFocus value={title} onChange={event => setTitle(event.target.value)} placeholder="Head of Sales" />
      </FormField>
      {HAS_CLIENTS ? (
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
    </FormDialog>
  );
}
