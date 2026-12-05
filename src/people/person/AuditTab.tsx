// What has happened, newest first, a day at a time: stage moves, decisions,
// notes and what an agent did. The person view's Audit tab shows one person's
// history on every job; a job's Audit tab (src/pages/Job.tsx) shows everyone's
// on that job. The chips narrow it to one kind.
import { useState } from "react";
import { Bot, GitCommitHorizontal, StickyNote, ThumbsDown, ThumbsUp } from "lucide-react";
import { CandidateActivityTimeline, type CandidateActivityItem } from "@recruiteros/recruit-ui/recruit/candidate-activity-timeline";
import { CandidateFilterChips } from "@recruiteros/recruit-ui/recruit/candidate-filter-chips";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { useLoad } from "../../api";
import { stageLabel } from "../../stages";
import { When } from "../../When";
import { loadHistory, type HistoryEntry } from "../data";
import type { PersonTabProps } from "../PersonDialog";

const CHIPS: { value: Category; label: string }[] = [{ value: "DECISIONS", label: "Decisions" }, { value: "NOTES", label: "Notes" }, { value: "SYSTEM", label: "System" }];

/** An entry as a line of the timeline: what happened, who did it and on which job. */
function line(entry: HistoryEntry, me: string | null, ofJob: boolean): CandidateActivityItem {
  const who = !entry.actor ? "System" : entry.actor.user?.id === me && me ? "You" : entry.actor.label ?? "System";
  // A job's trail names the person; a person's names the job.
  const subtitle = [who, ofJob ? entry.candidate?.name : entry.job?.title].filter(Boolean).join(" · ");
  const base = { id: entry.id, subtitle, timestamp: <When value={entry.occurredAt} /> };
  if (entry.kind === "NOTE") return { ...base, icon: StickyNote, title: "Note", body: entry.noteText ?? undefined };
  if (entry.kind === "AGENT") return { ...base, icon: Bot, title: `${entry.agentName ?? "Agent"}${entry.agentStatus ? ` · ${entry.agentStatus.toLowerCase()}` : ""}` };
  if (entry.decision === "YES" || entry.decision === "NO") return { ...base, icon: entry.decision === "YES" ? ThumbsUp : ThumbsDown, iconTone: entry.decision === "YES" ? "success" : "destructive", title: entry.decision === "YES" ? "Approved" : "Rejected", body: entry.reason ?? undefined };
  return { ...base, icon: GitCommitHorizontal, title: entry.toStage ? `Moved to ${stageLabel(entry.toStage)}${entry.fromStage ? ` from ${stageLabel(entry.fromStage)}` : ""}` : "Updated", body: entry.reason ?? undefined };
}

export function AuditTab({ person, me }: PersonTabProps) {
  return <AuditTimeline of={person.id} me={me} load={(category, after) => loadHistory(person.id, category, after)} />;
}

type Category = "DECISIONS" | "NOTES" | "SYSTEM";

export function AuditTimeline({ of, me, load, ofJob = false }: { /** What the trail is about: read again when it changes. */ of: string; me: string | null; load: (category: Category | null, after?: string | null) => ReturnType<typeof loadHistory>; ofJob?: boolean }) {
  const [category, setCategory] = useState<Category | null>(null);
  const [more, setMore] = useState<HistoryEntry[]>([]);
  const [next, setNext] = useState<string | null | undefined>(undefined); // undefined: as the first page said
  const first = useLoad(async () => { setMore([]); setNext(undefined); return load(category); }, [of, category]);
  const entries = [...(first.data?.entries ?? []), ...more];
  const cursor = next === undefined ? first.data?.next ?? null : next;
  // A group for each day.
  const days = [...new Set(entries.map(entry => entry.occurredAt.slice(0, 10)))];

  async function loadMore() {
    if (!cursor) return;
    const page = await load(category, cursor);
    setMore(shown => [...shown, ...page.entries]);
    setNext(page.next);
  }

  return (
    <Stack gap="md" padding="lg">
      <CandidateFilterChips value={category} onChange={setCategory} allLabel="All" options={CHIPS} />
      {first.error ? <Alert variant="destructive"><AlertDescription>Audit trail unavailable. {first.error}</AlertDescription></Alert> : null}
      <CandidateActivityTimeline
        loading={first.loading}
        empty={{ title: category ? "No matching activity" : "No activity yet", description: "Stage moves, decisions and notes show here as they happen." }}
        groups={days.map(day => ({ id: day, label: new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), items: entries.filter(entry => entry.occurredAt.startsWith(day)).map(entry => line(entry, me, ofJob)) }))}
      />
      {cursor ? <Button variant="outline" size="sm" onClick={() => void loadMore()}>Load more ({entries.length} of {first.data?.total ?? entries.length})</Button> : null}
    </Stack>
  );
}
