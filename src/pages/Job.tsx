// One job's pipeline as a board. A card moves to another stage by a drag or
// from its move menu; a click opens the person.
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { ChevronLeft } from "lucide-react";
import { CandidatePipelineBoard } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-board";
import { CandidatePipelineCard } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-card";
import { CandidateProfileHeader } from "@recruiteros/recruit-ui/recruit/candidate-profile";
import { CandidateProfileDialog } from "@recruiteros/recruit-ui/recruit/candidate-profile-dialog";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { DefinitionItem, DefinitionList } from "@epicbagel/saas-kit/primitives/definition-list";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { allPages, gql, useLoad, type Connection } from "../api";
import { STAGES, stageLabel, type Stage } from "../stages";

/** A person's place on this job. `id` is the place's, not the person's. */
interface Place {
  id: string;
  stage: Stage;
  /** Changes whenever the place does. Sent back with a move, so two people can't overwrite each other. */
  version: string;
  candidate: { id: string; name: string; currentTitle: string | null; currentCompany: string | null; location: string | null; email: string | null; linkedinUrl: string | null };
}
interface Job { id: string; title: string; location: string | null; client: { name: string } | null }

const JOB = `query Job($id: ID!) { job(id: $id) { id title location client { name } } }`;
const PEOPLE = `query JobPeople($id: ID!, $after: String) {
  job(id: $id) {
    candidates(first: 200, after: $after) {
      edges { node { id stage version candidate { id name currentTitle currentCompany location email linkedinUrl } } }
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

export function JobPage() {
  const { jobId = "" } = useParams();
  const { data, setData, error, loading, reload } = useLoad(() => loadJob(jobId), [jobId]);
  const [problem, setProblem] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const columns = useMemo(() => STAGES.map(stage => ({ id: stage.id, title: stage.label, tone: stage.tone })), []);
  const open = data?.people.find(place => place.id === openId);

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

  const notFound = !loading && data && !data.job;
  return (
    <PageShell width="full">
      <PageHeader
        eyebrow={<Anchor asChild variant="muted" display="inline-flex"><Link to="/jobs"><ChevronLeft size={14} />Open jobs</Link></Anchor>}
        title={data?.job?.title ?? (notFound ? "Job not found" : "…")}
        description={[data?.job?.client?.name, data?.job?.location].filter(Boolean).join(" · ") || undefined}
        spacing="compact"
      />
      {error || problem || notFound ? (
        <Alert variant="destructive"><AlertDescription>{problem || error || "This job is not in your Kith ATS account."}</AlertDescription></Alert>
      ) : null}
      {notFound ? null : (
        <CandidatePipelineBoard<Place>
          columns={columns}
          items={data?.people}
          loading={loading && !data}
          getId={place => place.id}
          getStage={place => place.stage}
          getName={place => place.candidate.name}
          onMove={move}
          columnWidth="narrow"
          columnHeadingLevel={2}
          empty={{ title: "Nobody on this job yet", description: "People added to this job in Kith ATS show here." }}
          labels={{ columnEmpty: stage => `Nobody in ${stage}` }}
          renderCard={place => (
            <CandidatePipelineCard
              name={place.candidate.name}
              headline={place.candidate.currentTitle ?? undefined}
              company={place.candidate.currentCompany ?? undefined}
              cover={null}
              onSelect={() => setOpenId(place.id)}
            />
          )}
        />
      )}
      {open ? <PersonDialog place={open} onClose={() => setOpenId(null)} /> : null}
    </PageShell>
  );
}

/** What this app knows about a person, from what the board already read. The place to grow a full person screen. */
function PersonDialog({ place, onClose }: { place: Place; onClose: () => void }) {
  const person = place.candidate;
  const facts = [
    { id: "stage", label: "Stage", value: stageLabel(place.stage) },
    { id: "company", label: "Company", value: person.currentCompany },
    { id: "location", label: "Based in", value: person.location },
    { id: "email", label: "Email", value: person.email ? <Anchor variant="text" underline href={`mailto:${person.email}`}>{person.email}</Anchor> : null },
    { id: "linkedin", label: "LinkedIn", value: person.linkedinUrl ? <Anchor variant="text" underline href={person.linkedinUrl} target="_blank" rel="noreferrer">Open profile</Anchor> : null },
  ].filter(fact => fact.value);
  return (
    <CandidateProfileDialog
      open
      onOpenChange={isOpen => { if (!isOpen) onClose(); }}
      accessibleTitle={person.name}
      height="content"
      header={<CandidateProfileHeader name={person.name} meta={person.currentTitle ?? undefined} cover={null} padding="dialog" titleLevel={2} />}
    >
      <DefinitionList variant="divided">
        {facts.map(fact => <DefinitionItem key={fact.id} label={fact.label}>{fact.value}</DefinitionItem>)}
      </DefinitionList>
    </CandidateProfileDialog>
  );
}
