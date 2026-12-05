// The person view's first tab: why they are on this job and what has been
// decided, the notes about them (with a box to leave one), their tags, and
// every job they are on, each with its stage, grade and the reasons behind it.
import { useState } from "react";
import { useNavigate } from "react-router";
import { Plus } from "lucide-react";
import { CandidateAddToJobPopover } from "@recruiteros/recruit-ui/recruit/candidate-add-to-job-popover";
import { CandidateDecisionSummary } from "@recruiteros/recruit-ui/recruit/candidate-decision-summary";
import { CandidateGradeBadge } from "@recruiteros/recruit-ui/recruit/candidate-grade";
import { CandidateJobEvidence } from "@recruiteros/recruit-ui/recruit/candidate-job-evidence";
import { CandidateNoteCard, CandidateNoteComposer, CandidateNoteList } from "@recruiteros/recruit-ui/recruit/candidate-notes";
import { CandidatePipelineList, CandidateSummaryBullets } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-list";
import { useIsMobile } from "@epicbagel/saas-kit/hooks/use-mobile";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { DeleteConfirmationDialog } from "@epicbagel/saas-kit/primitives/delete-confirmation-dialog";
import { PanelSection } from "@epicbagel/saas-kit/primitives/panel-section";
import { SectionHeader } from "@epicbagel/saas-kit/primitives/section-header";
import { TagInput } from "@epicbagel/saas-kit/primitives/tag-input";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { GRADES, gradeBadge, gradeWords } from "../../grades";
import { STAGE_OPTIONS, stageLabel, type Stage } from "../../stages";
import { When } from "../../When";
import { addNote, addToJob, deleteNote, movePlace, setTags, summarise, type Note, type PlaceOnJob } from "../data";
import type { Change, PersonTabProps } from "../PersonDialog";

// ─── QUICK NOTES ────────────────────────────────────────────────────────────
// One press fills the note box with these. Change them to what your desk writes most.
const NOTE_SUGGESTIONS = ["Strong cultural fit", "Overqualified for this role", "Great progression, worth a call", "Spoke to them: interested", "Not a fit, wrong industry", "Follow up next quarter"];

export function DetailTab({ person, job, here, me, openJobs, change, onClose }: PersonTabProps) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [deleting, setDeleting] = useState<Note | null>(null);
  const notes = person.timelineNotes.edges.map(edge => edge.node);
  const places = person.jobs.edges.map(edge => edge.node);
  const decided = here?.decision === "YES" || here?.decision === "NO";

  /** Who a note is from: the agent or system that wrote it, "You", a teammate, or Kith. */
  const author = (note: Note) => note.agentName ?? (note.author ? (note.author.id === me ? "You" : note.author.name) : note.source === "kith" ? note.externalAuthorName?.trim() || "Kith" : "Recruiter");

  return (
    <>
      {person.rolodexRank ? (
        <PanelSection border="bottom">
          <SectionHeader label="Rolodex rank" />
          <Text size="sm">{[person.rolodexRank.cohort, `#${person.rolodexRank.position.toLocaleString()} of ${person.rolodexRank.total.toLocaleString()}`, `Grade ${person.rolodexRank.grade}`].join(" · ")}</Text>
        </PanelSection>
      ) : null}

      {/* This job: why they were put on it, then the decision and Kith's grade. */}
      {here ? (
        <>
          <CandidateJobEvidence padding="default" border="bottom" sourced={here.notes ? { title: `Why sourced for ${job.title}`, text: here.notes } : undefined} />
          <CandidateDecisionSummary
            decision={decided ? {
              heading: here.decidedBy?.id === me && me ? "Your decision" : `${here.decidedBy?.name ?? "Recruiter"}'s decision`,
              verdict: here.decision === "YES" ? "Yes" : "No",
              tone: here.decision === "YES" ? "positive" : "negative",
              stage: stageLabel(here.stage),
              reason: here.decisionReason ?? undefined,
            } : undefined}
            assessment={here.grade ? {
              letter: GRADES[here.grade].grade,
              tone: GRADES[here.grade].tone,
              title: `Kith's grade: ${gradeWords(here.grade)}`,
              heading: "AI assessment",
              label: <>{GRADES[here.grade].label}{decided ? null : " · awaiting your call"}</>,
            } : undefined}
          />
        </>
      ) : null}

      {/* Notes, newest first, with the box to leave one. A note left here is about this job. */}
      <CandidateNoteList
        count={notes.length}
        empty={{ title: "No notes yet", description: "Add the first note below." }}
        composer={<CandidateNoteComposer suggestions={NOTE_SUGGESTIONS} onSubmit={text => change("Your note did not save.", () => addNote(person.id, text, here ? job.id : undefined))} />}
      >
        {notes.map(note => (
          <CandidateNoteCard
            key={note.id}
            author={author(note)}
            kind={note.source === "voice_note" ? "voice" : note.agentName ? "agent" : "note"}
            pinned={note.source === "client_share_note" ? { label: "Client note · pinned", title: "Written for a profile shared with a client" } : undefined}
            scope={{ label: note.job?.title ?? "General", title: note.job ? `Note left for ${note.job.title}` : "General note: no job", highlighted: !!note.job }}
            date={<When value={note.writtenAt} size="xs" tone="subtle" />}
            text={note.text}
            onDelete={note.source === "client_share_note" ? undefined : () => setDeleting(note)}
            revealDelete={isMobile ? "always" : "hover"}
          />
        ))}
      </CandidateNoteList>
      <DeleteConfirmationDialog
        open={!!deleting}
        onOpenChange={isOpen => { if (!isOpen) setDeleting(null); }}
        title="Delete note"
        description="This note will be permanently removed from the candidate's timeline."
        itemName={deleting?.text ?? undefined}
        confirmText="Delete"
        onConfirm={() => { if (deleting) void change("The note was not deleted.", () => deleteNote(deleting.id)).catch(() => null); setDeleting(null); }}
      />

      <PanelSection border="bottom">
        <SectionHeader label="Tags" />
        <TagInput value={person.tags} placeholder="Add tag…" onChange={tags => void change("The tags did not save.", () => setTags(person.id, tags)).catch(() => null)} />
      </PanelSection>

      {person.notes ? (
        <PanelSection border="bottom">
          <SectionHeader label="Notes" />
          <Text size="sm" whitespace="pre-wrap">{person.notes}</Text>
        </PanelSection>
      ) : null}

      {/* Every job they are on. The stage is set here; a press on a job's name opens that job. */}
      <CandidatePipelineList<Stage>
        empty={{ title: "Not on any jobs yet", description: "Use Add to job to start tracking them against a role." }}
        labels={{ open: "Open job pipeline" }}
        action={
          <CandidateAddToJobPopover<string, Stage>
            jobs={openJobs.filter(open => !places.some(place => place.job.id === open.id)).map(open => ({ value: open.id, label: open.client ? `${open.title} · ${open.client.name}` : open.title }))}
            stages={STAGE_OPTIONS}
            defaultStage="LONGLIST"
            align="end"
            trigger={<Button variant="outline" size="sm"><Plus />Add to job</Button>}
            onConfirm={(jobId, stage) => change(`${person.name} was not added to the job.`, () => addToJob(person.id, jobId, stage))}
          />
        }
        rows={places.map(place => ({
          id: place.id,
          title: place.job.title,
          subtitle: place.job.client?.name,
          grade: place.grade ? <CandidateGradeBadge {...gradeBadge(place.grade)} size="compact" format="inline" as="span" shrink title={`Kith's grade: ${gradeWords(place.grade)}`} /> : undefined,
          onOpen: () => { onClose(); navigate(`/jobs/${place.job.id}`); },
          stage: { value: place.stage, options: STAGE_OPTIONS, onChange: stage => void change(`${person.name} was not moved to ${stageLabel(stage)}.`, () => movePlace(place.id, stage)).catch(() => null) },
          children: (
            <>
              {/* For this job the reasons are at the top of the tab already. */}
              {place.job.id === job.id ? null : (
                <CandidateJobEvidence
                  sourced={place.notes ? { title: `Why sourced for ${place.job.title}`, text: place.notes } : undefined}
                  feedback={place.decisionReason ? {
                    title: `Recruiter feedback${place.decision ? ` · ${place.decision.toLowerCase()}` : ""}`,
                    text: place.decisionReason,
                    byline: <>{place.decidedBy?.name ?? "Recruiter"}{place.decidedAt ? <> · <When value={place.decidedAt} /></> : null}</>,
                  } : undefined}
                />
              )}
              <Summary place={place} change={change} />
            </>
          ),
        }))}
      />
    </>
  );
}

const SIGNAL = { GREEN: "positive", AMBER: "warning", RED: "negative" } as const;
const POINT = { POSITIVE: "positive", NEUTRAL: "neutral", NEGATIVE: "negative" } as const;

/** The reasons for a grade on one job: the written summary, or Kith's first four reasons until one is written. "Generate" asks Kith ATS to write it. */
function Summary({ place, change }: { place: PlaceOnJob; change: Change }) {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bullets = place.summary?.length
    ? place.summary.map(point => ({ text: point.text, sentiment: POINT[point.sentiment] }))
    : place.signals.slice(0, 4).map(signal => ({ text: signal.text, sentiment: SIGNAL[signal.sentiment] }));
  async function generate() {
    setGenerating(true);
    setError(null);
    try {
      await summarise(place.job.id, place.id, !!place.summary?.length);
      await change("", async () => {});
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The summary could not be written.");
    }
    setGenerating(false);
  }
  return <CandidateSummaryBullets bullets={bullets} onGenerate={() => void generate()} generating={generating} generated={!!place.summary?.length} error={error} />;
}
