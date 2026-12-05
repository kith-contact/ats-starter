// One job's pipeline as a board. A card moves to another stage by a drag or
// from its move menu; a click opens the person, where the stage can be set too.
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { FaLinkedinIn } from "react-icons/fa";
import { CandidateCareerHistoryTimeline } from "@recruiteros/recruit-ui/recruit/candidate-career-history-timeline";
import { CandidateContactDetails } from "@recruiteros/recruit-ui/recruit/candidate-contact-details";
import { CandidateDetailHeader, CandidateDetailTabs } from "@recruiteros/recruit-ui/recruit/candidate-detail-layout";
import { CandidateGradeBadge } from "@recruiteros/recruit-ui/recruit/candidate-grade";
import { CandidatePipelineBoard } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-board";
import { CandidatePipelineCard } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-card";
import { CandidatePipelineList, CandidateSummaryBullets } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-list";
import { CandidateProfileDialog } from "@recruiteros/recruit-ui/recruit/candidate-profile-dialog";
import { CandidateProfileLinkButton } from "@recruiteros/recruit-ui/recruit/candidate-profile-link-button";
import { CurrentCompanyLabel } from "@recruiteros/recruit-ui/recruit/current-company-label";
import { JobClientBadge } from "@recruiteros/recruit-ui/recruit/job-client-badge";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { BackBar } from "@epicbagel/saas-kit/primitives/back-bar";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Image } from "@epicbagel/saas-kit/primitives/image";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { PanelSection } from "@epicbagel/saas-kit/primitives/panel-section";
import { PersonAvatar } from "@epicbagel/saas-kit/primitives/person-avatar";
import { SectionHeader } from "@epicbagel/saas-kit/primitives/section-header";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { allPages, gql, useLoad, type Connection } from "../api";
import { CompanyLogo, type Company } from "../CompanyLogo";
import { KithSourcing } from "../KithSourcing";
import { STAGES, stageLabel, type Stage } from "../stages";

type Grade = "A" | "B" | "C" | "REJECT";
/** A person's place on this job. `id` is the place's, not the person's. */
interface Place {
  id: string;
  stage: Stage;
  /** Changes whenever the place does. Sent back with a move, so two people can't overwrite each other. */
  version: string;
  /** Kith's assessment of the person against this job's brief, once there is one. */
  grade: Grade | null;
  /** The recruiter's own call on them. */
  decision: "YES" | "NO" | "SKIP" | null;
  candidate: {
    id: string; name: string; currentTitle: string | null; currentCompany: string | null; location: string | null;
    email: string | null; phone: string | null; linkedinUrl: string | null; photoUrl: string | null; bannerUrl: string | null;
  };
}
interface Job { id: string; title: string; location: string | null; client: Company | null }

const JOB = `query Job($id: ID!) { job(id: $id) { id title location client { name logoUrl } } }`;
const PEOPLE = `query JobPeople($id: ID!, $after: String) {
  job(id: $id) {
    candidates(first: 200, after: $after) {
      edges { node { id stage version grade decision candidate { id name currentTitle currentCompany location email phone linkedinUrl photoUrl bannerUrl } } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;
const MOVE = `mutation Move($input: MoveJobCandidateInput!) {
  moveJobCandidate(input: $input) { jobCandidate { id stage version } }
}`;

async function loadJob(id: string) {
  const [{ job }, people] = await Promise.all([
    gql<{ job: Job | null }>(JOB, { id }),
    allPages<Place>(async after => (await gql<{ job: { candidates: Connection<Place> } | null }>(PEOPLE, { id, after })).job?.candidates),
  ]);
  return { job, people };
}

// ─── GRADES ─────────────────────────────────────────────────────────────────
// Kith ATS grades a person A, B, C or REJECT against the job's brief. These are this app's words and colours for each.
const GRADES = {
  A: { grade: "A", label: "Strong fit", tone: "success" },
  B: { grade: "B", label: "Good fit", tone: "info" },
  C: { grade: "C", label: "Worth a screen", tone: "warning" },
  REJECT: { grade: "D", label: "Poor fit", tone: "error" },
} as const;
const GRADE_FILTERS = [{ id: "all", label: "All", filters: {} }, ...Object.entries(GRADES).map(([id, { grade }]) => ({ id, label: grade, filters: { grade: id } }))];

const matches = (place: Place, search: string, grade?: string) =>
  (!grade || place.grade === grade) && `${place.candidate.name} ${place.candidate.currentTitle ?? ""} ${place.candidate.currentCompany ?? ""}`.toLowerCase().includes(search.trim().toLowerCase());

export function JobPage() {
  const { jobId = "" } = useParams();
  const { data, setData, error, loading, reload } = useLoad(() => loadJob(jobId), [jobId]);
  const [problem, setProblem] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<{ grade?: string }>({});
  const columns = useMemo(() => STAGES.map(stage => ({ id: stage.id, title: stage.label, tone: stage.tone })), []);
  const shown = useMemo(() => data?.people.filter(place => matches(place, search, filters.grade)), [data, search, filters]);
  const open = data?.people.find(place => place.id === openId);
  const job = data?.job;

  async function move(place: Place, toStage: string) {
    setProblem(null);
    try {
      const { moveJobCandidate } = await gql<{ moveJobCandidate: { jobCandidate: Pick<Place, "id" | "stage" | "version"> } }>(MOVE, {
        input: { jobCandidateId: place.id, stage: toStage, expectedVersion: place.version },
      });
      const moved = moveJobCandidate.jobCandidate;
      setData(current => current && { ...current, people: current.people.map(p => (p.id === moved.id ? { ...p, ...moved } : p)) });
    } catch (caught) {
      setProblem(`${place.candidate.name} was not moved to ${stageLabel(toStage)}. ${caught instanceof Error ? caught.message : ""}`);
      void reload();
      throw caught; // tells the board to put the card back
    }
  }

  const notFound = !loading && data && !job;
  return (
    <PageShell width="full" padding="relaxed">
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
      </PageHeader>
      {problem || notFound ? (
        <Alert variant="destructive"><AlertDescription>{problem || "This job is not in your Kith ATS account."}</AlertDescription></Alert>
      ) : null}
      {/* Kith Sourcing for this job: "Connect" while nobody is on it, then "Start a search" and how the search stands (see src/KithSourcing.tsx). */}
      {job && data ? <KithSourcing jobId={job.id} blank={data.people.length === 0} /> : null}
      {notFound ? null : (
        <CandidatePipelineBoard<Place>
          columns={columns}
          items={shown}
          loading={loading && !data}
          error={error ?? undefined}
          getId={place => place.id}
          getStage={place => place.stage}
          getName={place => place.candidate.name}
          onMove={move}
          columnHeadingLevel={2}
          // The board's own toolbar. It narrows nothing itself: `shown` above is the people who match.
          searchTerm={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search name, company, role…"
          filterSchema={[]}
          filters={filters}
          onFiltersChange={setFilters}
          quickFilters={GRADE_FILTERS}
          empty={{ title: "Nobody on this job yet", description: "People added to this job in Kith ATS show here." }}
          labels={{ columnEmpty: stage => `Nobody in ${stage}` }}
          renderCard={place => (
            <CandidatePipelineCard
              name={place.candidate.name}
              headline={place.candidate.currentTitle ?? undefined}
              company={place.candidate.currentCompany ? <CurrentCompanyLabel company={place.candidate.currentCompany} size="xs" /> : undefined}
              // A person's own banner shows; nobody gets a stock one here, so a column fits more people.
              cover={place.candidate.bannerUrl ? <Image src={place.candidate.bannerUrl} alt="" width="full" fit="cover" loading="lazy" /> : null}
              badges={place.grade || place.decision === "YES" || place.decision === "NO" ? (
                <>
                  {place.grade ? <CandidateGradeBadge {...GRADES[place.grade]} tone="outline" size="micro-compact" format="inline" /> : null}
                  {place.decision === "YES" ? <Badge variant="default" size="micro-compact">Yes</Badge> : place.decision === "NO" ? <Badge variant="destructive" size="micro-compact">No</Badge> : null}
                </>
              ) : undefined}
              onSelect={() => setOpenId(place.id)}
            />
          )}
        />
      )}
      {open && job ? <PersonDialog place={open} job={job} onMove={stage => move(open, stage).catch(() => null)} onClose={() => setOpenId(null)} /> : null}
    </PageShell>
  );
}

/** What a person's profile adds to what the board already read. Loaded when the person is opened. */
interface Profile {
  summary: { sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE"; text: string }[] | null;
  candidate: { about: string | null; employments: Connection<{ id: string; title: string; companyName: string | null; startDate: string | null; endDate: string | null; isCurrent: boolean; description: string | null }> };
}
const PROFILE = `query Profile($id: ID!) {
  jobCandidate(id: $id) {
    summary { sentiment text }
    candidate { about employments(first: 30) { edges { node { id title companyName startDate endDate isCurrent description } } pageInfo { hasNextPage endCursor } } }
  }
}`;
const TABS = [{ value: "detail", label: "Detail" }, { value: "career", label: "Career" }, { value: "contact", label: "Contact" }] as const;

/** One person on this job: how they fit and where they stand, where they have worked, and how to reach them. The place to grow a full person screen. */
function PersonDialog({ place, job, onMove, onClose }: { place: Place; job: Job; onMove: (stage: Stage) => void; onClose: () => void }) {
  const person = place.candidate;
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("detail");
  const profile = useLoad(async () => (await gql<{ jobCandidate: Profile | null }>(PROFILE, { id: place.id })).jobCandidate, [place.id]);
  return (
    <CandidateProfileDialog
      open
      onOpenChange={isOpen => { if (!isOpen) onClose(); }}
      accessibleTitle={person.name}
      showClose={false}
      bodyClassName="p-0" // each section below brings its own inset
      header={
        <>
          <CandidateDetailHeader
            avatar={<PersonAvatar name={person.name} photoUrl={person.photoUrl} size={56} decorative />}
            name={person.name}
            headline={[person.currentTitle, person.currentCompany].filter(Boolean).join(" at ") || undefined}
            provenance={person.location ?? undefined}
            actions={person.linkedinUrl ? <CandidateProfileLinkButton href={person.linkedinUrl} title="Open LinkedIn profile" icon={FaLinkedinIn} /> : undefined}
            onClose={onClose}
          />
          <CandidateDetailTabs tabs={TABS} value={tab} onChange={setTab} />
        </>
      }
    >
      {profile.error ? <Alert variant="destructive"><AlertDescription>{profile.error}</AlertDescription></Alert> : null}
      {tab === "detail" ? (
        <>
          <CandidatePipelineList
            rows={[{
              id: place.id,
              title: job.title,
              subtitle: job.client?.name,
              grade: place.grade ? <CandidateGradeBadge {...GRADES[place.grade]} size="compact" format="inline" as="span" shrink /> : undefined,
              stage: { value: place.stage, options: STAGES.map(stage => ({ value: stage.id, label: stage.label })), onChange: onMove },
              // Kith's reasons for the grade, each marked for or against.
              children: profile.data?.summary?.length ? <CandidateSummaryBullets bullets={profile.data.summary.map(point => ({ text: point.text, sentiment: point.sentiment.toLowerCase() as Lowercase<typeof point.sentiment> }))} /> : undefined,
            }]}
          />
          {profile.data?.candidate.about ? (
            <PanelSection><SectionHeader label="About" /><Text size="sm" tone="muted">{profile.data.candidate.about}</Text></PanelSection>
          ) : null}
        </>
      ) : tab === "career" ? (
        <PanelSection>
          <CandidateCareerHistoryTimeline
            loading={profile.loading}
            items={(profile.data?.candidate.employments.edges ?? []).map(({ node: role }) => ({ title: role.title, company: role.companyName ?? undefined, startDate: role.startDate, endDate: role.endDate, current: role.isCurrent, description: role.description ?? undefined }))}
          />
        </PanelSection>
      ) : (
        <CandidateContactDetails email={person.email} phone={person.phone} profileUrl={person.linkedinUrl} location={person.location} labels={{ profile: "LinkedIn" }} border="none" />
      )}
    </CandidateProfileDialog>
  );
}
