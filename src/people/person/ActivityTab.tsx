// The person view's Activity tab: the calls, messages and meetings logged with
// them, newest first, a month at a time, and a press to log one just made.
// Nothing is sent from here. This is what was said and when; stage moves,
// decisions and notes are the Audit tab, and "contacted about this job" is the
// Contact tab. The whole team's activity is the Activity screen.
import { useState } from "react";
import { RecordTouchTimeline } from "@recruiteros/recruit-ui/recruit/record-touch-timeline";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { loadPersonActivity, logTouch, undoTouch, type Channel } from "../../pages/activity/data";
import { LogDialog } from "../../pages/activity/LogDialog";
import { QuickLog, touchItems } from "../../pages/activity/touches";
import type { PersonTabProps } from "../PersonDialog";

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
  return (
    <Stack gap="md" padding="lg">
      <QuickLog onLog={log} onReply={() => setReplying(true)} />
      {read.error ? <Alert variant="destructive"><AlertDescription>{read.error}</AlertDescription></Alert> : null}
      {read.error && !read.data ? null : (
        <RecordTouchTimeline
          groupBy="month"
          loading={read.loading && !read.data}
          empty={{ title: "Nothing logged yet", description: "Press a button above when you have messaged or called them. Nothing is sent." }}
          // Only what was logged by hand in this app can be taken back here.
          touches={touchItems(read.data?.rows ?? [], { detail: row => [row.author?.name ?? row.authorName, row.job?.title], onUndo: async row => { await undoTouch(row.id); await read.reload(); } })}
        />
      )}
      {read.data?.isPartial ? <Text size="sm" tone="muted">These are the latest. Older ones are in Kith ATS.</Text> : null}
      {replying ? <LogDialog candidateId={person.id} jobId={jobId} title="Log a reply" channel="LINKEDIN" direction="INCOMING" onLogged={read.reload} onClose={() => setReplying(false)} /> : null}
    </Stack>
  );
}
