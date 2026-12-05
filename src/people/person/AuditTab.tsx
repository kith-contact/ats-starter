// The person view's Audit tab: what has happened to them on every job (stage
// moves, decisions, notes, what an agent did), newest first, a day at a time.
// The chips narrow it to one kind.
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

type Category = "DECISIONS" | "NOTES" | "SYSTEM";
const CHIPS: { value: Category; label: string }[] = [{ value: "DECISIONS", label: "Decisions" }, { value: "NOTES", label: "Notes" }, { value: "SYSTEM", label: "System" }];

/** An entry as a line of the timeline: what happened, who did it and on which job. */
function line(entry: HistoryEntry, me: string | null): CandidateActivityItem {
  const who = !entry.actor ? "System" : entry.actor.user?.id === me && me ? "You" : entry.actor.label ?? "System";
  const subtitle = [who, entry.job?.title].filter(Boolean).join(" · ");
  const base = { id: entry.id, subtitle, timestamp: <When value={entry.occurredAt} /> };
  if (entry.kind === "NOTE") return { ...base, icon: StickyNote, title: "Note", body: entry.noteText ?? undefined };
  if (entry.kind === "AGENT") return { ...base, icon: Bot, title: `${entry.agentName ?? "Agent"}${entry.agentStatus ? ` · ${entry.agentStatus.toLowerCase()}` : ""}` };
  if (entry.decision === "YES" || entry.decision === "NO") return { ...base, icon: entry.decision === "YES" ? ThumbsUp : ThumbsDown, iconTone: entry.decision === "YES" ? "success" : "destructive", title: entry.decision === "YES" ? "Approved" : "Rejected", body: entry.reason ?? undefined };
  return { ...base, icon: GitCommitHorizontal, title: entry.toStage ? `Moved to ${stageLabel(entry.toStage)}${entry.fromStage ? ` from ${stageLabel(entry.fromStage)}` : ""}` : "Updated", body: entry.reason ?? undefined };
}

export function AuditTab({ person, me }: PersonTabProps) {
  const [category, setCategory] = useState<Category | null>(null);
  const [more, setMore] = useState<HistoryEntry[]>([]);
  const [next, setNext] = useState<string | null | undefined>(undefined); // undefined: as the first page said
  const first = useLoad(async () => { setMore([]); setNext(undefined); return loadHistory(person.id, category); }, [person.id, category]);
  const entries = [...(first.data?.entries ?? []), ...more];
  const cursor = next === undefined ? first.data?.next ?? null : next;
  // A group for each day.
  const days = [...new Set(entries.map(entry => entry.occurredAt.slice(0, 10)))];

  async function loadMore() {
    if (!cursor) return;
    const page = await loadHistory(person.id, category, cursor);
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
        groups={days.map(day => ({ id: day, label: new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), items: entries.filter(entry => entry.occurredAt.startsWith(day)).map(entry => line(entry, me)) }))}
      />
      {cursor ? <Button variant="outline" size="sm" onClick={() => void loadMore()}>Load more ({entries.length} of {first.data?.total ?? entries.length})</Button> : null}
    </Stack>
  );
}
