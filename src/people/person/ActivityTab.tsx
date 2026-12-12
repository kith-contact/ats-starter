// The person view's Activity tab: the calls, messages and meetings logged with
// them, newest first, a month at a time, and a press to log one just made.
// Nothing is sent from here. This is what was said and when; stage moves,
// decisions and notes are the Audit tab, and "contacted about this job" is the
// Contact tab. The whole team's activity is the Activity screen.
import { useState } from "react";
import { CalendarDays, Mail, MessageSquare, Phone, Reply } from "lucide-react";
import { CandidateActivityTimeline } from "@recruiteros/recruit-ui/recruit/candidate-activity-timeline";
import { RecordActivityUndo, RecordQuickActions } from "@recruiteros/recruit-ui/recruit/record-activity-actions";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { BY_HAND, CHANNELS, loadPersonActivity, logTouch, undoTouch, type Channel, type Logged } from "../../pages/activity/data";
import { LogDialog } from "../../pages/activity/LogDialog";
import { When } from "../../When";
import type { PersonTabProps } from "../PersonDialog";

const ICON: Record<Channel, typeof Mail> = { CALL: Phone, EMAIL: Mail, LINKEDIN: MessageSquare, MEETING: CalendarDays, TEXT: MessageSquare, WHATSAPP: MessageSquare };
const monthOf = (when: string) => new Date(when).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const titleOf = (row: Logged) => `${CHANNELS[row.channel] ?? "Message"}${row.channel === "MEETING" ? "" : row.direction === "INCOMING" ? " from them" : " to them"}`;

export function ActivityTab({ person, job, here, say }: PersonTabProps) {
  const read = useLoad(() => loadPersonActivity(person.id), [person.id]);
  const [replying, setReplying] = useState(false);
  // What is logged is about the job they were opened from, when they are on it.
  const jobId = here ? job.id : undefined;

  /** One press: it happened just now, from you to them. */
  async function log(channel: Channel) {
    try { await logTouch({ candidateId: person.id, jobId, channel, direction: "OUTGOING", once: crypto.randomUUID() }); }
    catch (caught) { say(`That may not have been logged: look at the list before you press again. ${caught instanceof Error ? caught.message : ""}`); }
    await read.reload();
  }
  const months = [...new Set((read.data?.rows ?? []).map(row => monthOf(row.occurredAt)))];
  return (
    <Stack gap="md" padding="lg">
      <RecordQuickActions label="Log activity" actions={[
        { id: "linkedin", label: "LinkedIn sent", icon: MessageSquare, onSelect: () => log("LINKEDIN") },
        { id: "email", label: "Email sent", icon: Mail, onSelect: () => log("EMAIL") },
        { id: "call", label: "Called", icon: Phone, onSelect: () => log("CALL") },
        { id: "reply", label: "They replied", icon: Reply, onSelect: () => setReplying(true) },
      ]} />
      {read.error ? <Alert variant="destructive"><AlertDescription>{read.error}</AlertDescription></Alert> : null}
      {read.error && !read.data ? null : (
        <CandidateActivityTimeline
          loading={read.loading && !read.data}
          empty={{ title: "Nothing logged yet", description: "Press a button above when you have messaged or called them. Nothing is sent." }}
          groups={months.map(month => {
            const rows = read.data!.rows.filter(row => monthOf(row.occurredAt) === month);
            return {
              id: month, label: month, count: rows.length,
              items: rows.map(row => ({
                id: row.id, icon: ICON[row.channel] ?? MessageSquare, iconTone: row.direction === "INCOMING" ? "success" as const : "muted" as const,
                title: titleOf(row),
                subtitle: [row.author?.name ?? row.authorName, row.job?.title].filter(Boolean).join(" · ") || undefined,
                timestamp: <When value={row.occurredAt} size="xs" tone="muted" />,
                body: row.body ?? undefined,
                // Only what was logged by hand in this app can be taken back here.
                actions: row.externalSource === BY_HAND ? <RecordActivityUndo subject={titleOf(row)} onUndo={async () => { await undoTouch(row.id); await read.reload(); }} /> : undefined,
              })),
            };
          })}
        />
      )}
      {read.data?.isPartial ? <Text size="sm" tone="muted">These are the latest. Older ones are in Kith ATS.</Text> : null}
      {replying ? <LogDialog candidateId={person.id} jobId={jobId} title="Log a reply" channel="LINKEDIN" direction="INCOMING" onLogged={read.reload} onClose={() => setReplying(false)} /> : null}
    </Stack>
  );
}
