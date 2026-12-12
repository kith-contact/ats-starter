// What the Activity screen, a person's Activity tab and a lead share: logged
// rows as Recruit UI's timeline takes them, and the buttons that log what
// just happened in one press.
import { Mail, MessageSquare, Phone, Reply } from "lucide-react";
import { RecordActivityUndo, RecordQuickActions } from "@recruiteros/recruit-ui/recruit/record-activity-actions";
import { recordTouchTitle, type RecordTouchItem } from "@recruiteros/recruit-ui/recruit/record-touch-timeline";
import { BY_HAND, channelShown, directionShown, type Channel, type Logged } from "./data";

interface Shown {
  /** Names the person in each row's title ("Call to Alex Sample"), where the list is of more than one person. */
  named?: boolean;
  /** The muted line under a row's title, a part each. Empty parts are left out. */
  detail: (row: Logged) => (string | null | undefined)[];
  /** Takes one back. Only what was logged by hand in this app is offered it. */
  onUndo: (row: Logged) => Promise<unknown>;
}
export function touchItems(rows: Logged[], { named = false, detail, onUndo }: Shown): RecordTouchItem[] {
  return rows.map(row => {
    const touch = { channel: channelShown(row.channel), direction: directionShown(row.direction), with: named ? row.person.name : undefined };
    return {
      id: row.id, ...touch, occurredAt: row.occurredAt, body: row.body ?? undefined,
      detail: detail(row).filter(Boolean).join(" · ") || undefined,
      actions: row.externalSource === BY_HAND ? <RecordActivityUndo subject={recordTouchTitle(touch)} onUndo={() => onUndo(row)} /> : undefined,
    };
  });
}

/**
 * One press each for what just happened, from you to them, now: a LinkedIn
 * message, an email or a call. "They replied" opens the log form, since a
 * reply has words worth keeping. Nothing is sent.
 */
export function QuickLog({ onLog, onReply }: { onLog: (channel: Channel) => unknown; onReply: () => void }) {
  return (
    <RecordQuickActions label="Log activity" actions={[
      { id: "linkedin", label: "LinkedIn sent", icon: MessageSquare, onSelect: () => onLog("LINKEDIN") },
      { id: "email", label: "Email sent", icon: Mail, onSelect: () => onLog("EMAIL") },
      { id: "call", label: "Called", icon: Phone, onSelect: () => onLog("CALL") },
      { id: "reply", label: "They replied", icon: Reply, onSelect: onReply },
    ]} />
  );
}
