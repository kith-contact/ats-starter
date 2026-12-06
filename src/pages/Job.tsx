// One job: who it is for, and its people three ways.
//
//   Review   the queue waiting for a Yes or No          src/pages/job/ReviewTab.tsx
//   From calls  people a call suggests for the job      src/pages/job/FromCallsTab.tsx
//   Screen   the people being worked, longlist to offer  src/pages/job/ScreenTab.tsx
//   Placements  the people placed, and their terms       src/pages/placements/PlacementsList.tsx
//   Board    everyone, a column for each stage           src/pages/job/BoardTab.tsx
//   Present     what the client has been shown           src/pages/job/PresentTab.tsx  (an agency with the "clients" module)
//   Documents   the files the brief was built from       src/pages/job/DocumentsTab.tsx
//   Audit       what has happened on the job             src/people/person/AuditTab.tsx (AuditTimeline)
//
// This file reads the job and the people the open tab asks for, makes every
// change to them (`work` below), and opens the person view over whichever tab
// is showing (src/people/PersonDialog.tsx). Each tab has its own address
// (/jobs/:jobId/screen), so a tab can be linked to and Back works.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { JobClientBadge } from "@recruiteros/recruit-ui/recruit/job-client-badge";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { BackBar } from "@epicbagel/saas-kit/primitives/back-bar";
import { CountBadge } from "@epicbagel/saas-kit/primitives/count-badge";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { PageTabs } from "@epicbagel/saas-kit/primitives/page-tabs";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { gql, useLoad } from "../api";
import { CompanyLogo, type Company } from "../CompanyLogo";
import { KithSourcing } from "../KithSourcing";
import { decidePlace, loadJobAudit, loadPlaces, movePlace, recordContact, type Person, type Place, type Teammate } from "../people/data";
import { PersonDialog } from "../people/PersonDialog";
import { TransferDialog } from "../people/TransferDialog";
import type { Work } from "../people/work";
import { stageLabel } from "../stages";
import { BoardTab } from "./job/BoardTab";
import { filterSchema, placesRequest, type Filters, type View, type Wave } from "./job/filters";
import { DocumentsTab } from "./job/DocumentsTab";
import { FromCallsTab } from "./job/FromCallsTab";
import { PresentTab } from "./job/PresentTab";
import { HAS_CLIENTS } from "./Jobs";
import { AuditTimeline } from "../people/person/AuditTab";
import { JobActions } from "./job/JobActions";
import { BRIEF_FIELDS, JobBrief } from "./job/JobBrief";
import { ReviewTab } from "./job/ReviewTab";
import { ScreenTab } from "./job/ScreenTab";
import { PlacementsList } from "./placements/PlacementsList";

interface Job {
  id: string; title: string; location: string | null; status: string; client: (Company & { id: string }) | null;
  briefRevision: number; companyName: string | null; description: string | null; salaryMin: number | null; salaryMax: number | null; mustHaves: string[]; niceToHaves: string[]; redFlags: string[];
  pipelineSummary: { total: number } | null;
  /** How many people are waiting for a Yes or No: the number on the Review tab. */
  toReview: { totalCount: number };
  tranches: { edges: { node: Wave }[] };
}
const JOB = `query Job($id: ID!) {
  job(id: $id) {
    id title location status client { id name website logoUrl } ${BRIEF_FIELDS}
    pipelineSummary { total }
    toReview: candidates(first: 1, filter: { stages: [SOURCED, LONGLIST], isDecided: false }) { totalCount }
    tranches(first: 50) { edges { node { id ordinal name narrative } } }
  }
  users(first: 200) { edges { node { id name } } }
}`;

async function loadJob(id: string) {
  const { job, users } = await gql<{ job: Job | null; users: { edges: { node: Teammate }[] } }>(JOB, { id });
  return { job, team: users.edges.map(edge => edge.node), waves: job?.tranches.edges.map(edge => edge.node) ?? [] };
}

/** `value`, once it has stopped changing for a moment: a search is sent when the typing pauses. */
function useSettled<T>(value: T, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return settled;
}

export function JobPage() {
  const { jobId = "", tab } = useParams();
  const view: View = tab === "screen" || tab === "board" ? tab : "review";
  /** The Placements tab is a list of its own: it reads its own people, and the three views above are not shown. */
  const placements = tab === "placements";
  const documents = tab === "docs";
  const fromCalls = tab === "calls";
  const present = tab === "present" && HAS_CLIENTS; // showing people to a client is for an agency with the "clients" module
  const audit = tab === "audit";
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<View, Filters>>({ review: {}, screen: {}, board: {} });
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState<Place | null>(null);
  const [transferring, setTransferring] = useState<Place | null>(null);
  const [openPerson, setOpenPerson] = useState<Person | null>(null); // someone opened who has no place on the job yet (From calls)

  const header = useLoad(() => loadJob(jobId), [jobId]);
  const sought = useSettled(search);
  // What the open tab asks Kith ATS for. The answer is kept with its question, so a tab never shows another tab's people.
  const asked = useMemo(() => JSON.stringify(placesRequest(view, filters[view], sought)), [view, filters, sought]);
  const read = useLoad(async () => ({ asked, places: await loadPlaces(jobId, JSON.parse(asked)) }), [jobId, asked]);
  const people = read.data?.asked === asked ? read.data.places : undefined;
  const refresh = () => Promise.all([read.reload(), header.reload()]);
  const job = header.data?.job;

  // ─── EVERY CHANGE TO A PERSON ON THIS JOB ─────────────────────────────────
  /** Runs a change. On failure it says so, reads the lists again and rejects. */
  async function change(what: string, save: () => Promise<Partial<Place> | void>) {
    setProblem(null);
    try {
      const changed = await save();
      // Show what Kith ATS answered at once, then read the lists again: a decision takes someone out of Review.
      if (changed) read.setData(current => current && { ...current, places: current.places.map(place => (place.id === changed.id ? { ...place, ...changed } : place)) });
      await refresh();
    } catch (caught) {
      setProblem(`${what} ${caught instanceof Error ? caught.message : ""}`);
      void refresh();
      throw caught;
    }
  }
  const work: Work = {
    open: setOpen,
    move: (place, stage, reason) => change(`${place.candidate.name} was not moved to ${stageLabel(stage)}.`, () => movePlace(place.id, stage, { expectedVersion: place.version, reason })),
    decide: (place, decision, reason, contactedVia) => change(`Your ${decision === "YES" ? "Yes" : "No"} on ${place.candidate.name} did not save.`, () => decidePlace(place.id, decision, reason, contactedVia)),
    rejectMany: async (places, reason) => {
      setProblem(null);
      const answers = await Promise.allSettled(places.map(place => decidePlace(place.id, "NO", reason)));
      const failed = answers.filter(answer => answer.status === "rejected").length;
      if (failed) setProblem(`${failed} of ${places.length} were not rejected. They are still in the queue: try them again.`);
      await refresh();
    },
    contact: (place, channel) => change(`The contact with ${place.candidate.name} was not recorded.`, () => recordContact(place.id, channel)),
    transfer: setTransferring,
    say: setProblem,
  };

  const notFound = !header.loading && header.data && !job;
  const tabProps = {
    people, loading: !people && !read.error, error: read.error, reload: () => void read.reload(), work,
    search, onSearchChange: setSearch,
    filters: filters[view], onFiltersChange: (next: Filters) => setFilters(all => ({ ...all, [view]: next })),
    schema: filterSchema(view, header.data?.waves ?? [], header.data?.team ?? []),
  };
  return (
    <PageShell width={view === "board" ? "full" : "wide"} padding="relaxed">
      <BackBar visibility="mobile" label="Open jobs" href="/jobs" renderLink={({ href, className, children }) => <Link to={href} className={className}>{children}</Link>} />
      <PageHeader
        title={
          <Stack as="span" direction="horizontal" gap="sm" align="center" minWidth="zero">
            {job?.client ? <CompanyLogo company={job.client} size="md" /> : null}
            {job?.title ?? (notFound ? "Job not found" : "…")}
          </Stack>
        }
        description={job?.location ?? undefined}
        spacing="none"
      >
        {job?.client ? <JobClientBadge name={job.client.name} title={`Client: ${job.client.name}`} /> : null}
        {job ? <JobActions job={job} onChanged={refresh} say={setProblem} /> : null}
      </PageHeader>
      {problem || header.error || notFound ? (
        <Alert variant="destructive"><AlertDescription>{problem || header.error || "This job is not in your Kith ATS account."}</AlertDescription></Alert>
      ) : null}
      {/* The brief people are graded against, with its three lists to change in place (src/pages/job/JobBrief.tsx). */}
      {job ? <JobBrief job={job} onChanged={refresh} say={setProblem} /> : null}
      {/* Kith Sourcing for this job: "Connect" while nobody is on it, then "Start a search" and how the search stands (see src/KithSourcing.tsx). */}
      {job ? <KithSourcing jobId={job.id} blank={job.pipelineSummary?.total === 0} /> : null}
      {notFound ? null : (
        <>
          <PageTabs<View | "placements" | "docs" | "calls" | "present" | "audit">
            ariaLabel="This job's people"
            layout="scroll" // four tabs do not fit a phone at equal widths
            value={placements ? "placements" : documents ? "docs" : fromCalls ? "calls" : present ? "present" : audit ? "audit" : view}
            onValueChange={next => navigate(`/jobs/${jobId}/${next}`)}
            items={[
              { value: "review", label: "Review", badge: job?.toReview.totalCount ? <CountBadge value={job.toReview.totalCount} /> : undefined },
              { value: "calls", label: "From calls" },
              { value: "screen", label: "Screen" },
              ...(HAS_CLIENTS ? [{ value: "present" as const, label: "Present" }] : []),
              { value: "placements", label: "Placements" },
              { value: "board", label: "Board" },
              { value: "docs", label: "Documents" },
              { value: "audit", label: "Audit" },
            ]}
          />
          {placements ? <PlacementsList jobId={jobId} /> : present ? <PresentTab jobId={jobId} /> : audit ? <AuditTimeline of={jobId} me={null} ofJob load={(category, after) => loadJobAudit(jobId, category, after)} /> : fromCalls ? <FromCallsTab jobId={jobId} onOpenPerson={setOpenPerson} onChanged={() => void refresh()} /> : documents ? <DocumentsTab jobId={jobId} onChanged={() => void header.reload()} /> : view === "review" ? (
            <ReviewTab {...tabProps} wave={header.data?.waves.find(wave => wave.id === filters.review.wave)} cleared={!!job?.pipelineSummary?.total && job.toReview.totalCount === 0} onGoToScreen={() => navigate(`/jobs/${jobId}/screen`)} />
          ) : view === "screen" ? <ScreenTab {...tabProps} /> : <BoardTab {...tabProps} />}
        </>
      )}
      {transferring ? <TransferDialog place={transferring} fromJobId={jobId} onDone={() => void refresh()} onClose={() => setTransferring(null)} /> : null}
      {open && job ? <PersonDialog candidate={open.candidate} job={job} onChanged={() => void refresh()} onClose={() => setOpen(null)} /> : null}
      {openPerson && job ? <PersonDialog candidate={openPerson} job={job} onChanged={() => void refresh()} onClose={() => setOpenPerson(null)} /> : null}
    </PageShell>
  );
}
