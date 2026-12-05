// The person view's Outreach tab: a message to them about the job, drafted by
// Kith ATS for the channel picked, to change and copy. Nothing is sent from
// here. Under the channels is how the job's messages on that channel should
// read, which can be set for the job.
import { useState } from "react";
import { CandidateOutreachComposer } from "@recruiteros/recruit-ui/recruit/candidate-outreach-composer";
import { CandidateOutreachDraftList } from "@recruiteros/recruit-ui/recruit/candidate-outreach-drafts";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { useLoad } from "../../api";
import { draftOutreach, loadOutreachStyles, loadStoredDrafts, reviewDraft, setOutreachStyle, type OutreachChannel } from "../data";
import type { PersonTabProps } from "../PersonDialog";

const CHANNELS: { value: OutreachChannel; label: string }[] = [
  { value: "EMAIL", label: "Email" }, { value: "LINKEDIN_NOTE", label: "LinkedIn note" }, { value: "LINKEDIN_INMAIL", label: "LinkedIn InMail" }, { value: "WHATSAPP", label: "WhatsApp" },
];
const STORED_CHANNELS = { EMAIL: "Email", LINKEDIN: "LinkedIn", SMS: "SMS", WHATSAPP: "WhatsApp" };
const HAS_SUBJECT: OutreachChannel[] = ["EMAIL", "LINKEDIN_INMAIL"];

export function OutreachTab({ person, here }: PersonTabProps) {
  // The job they were opened from, else the only job they are on.
  const place = here ?? (person.jobs.edges.length === 1 ? person.jobs.edges[0].node : undefined);
  const styles = useLoad(() => (place ? loadOutreachStyles(place.id) : Promise.resolve([])), [place?.id]);
  const [channel, setChannel] = useState<OutreachChannel>("EMAIL");
  const [draft, setDraft] = useState<{ subject: string; message: string; tone: string } | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState<string | null>(null); // the style as it is being changed, or null
  const [saving, setSaving] = useState(false);

  const stored = useLoad(() => (place ? loadStoredDrafts(place.id) : Promise.resolve([])), [place?.id]);
  const review = (id: string, status: "APPROVED" | "SENT" | "DISMISSED") => reviewDraft(id, status).then(() => stored.reload(), () => setProblem("Could not update this draft"));

  if (!place) return <EmptyState variant="empty" size="md" title="Pick a job first" description="Open this person from one of their jobs to draft outreach." />;
  const style = styles.data?.find(s => s.channel === channel);

  async function write() {
    setDrafting(true);
    setProblem(null);
    try { setDraft(await draftOutreach(place!.id, channel)); }
    catch (caught) { setProblem(caught instanceof Error && caught.message ? caught.message : "Failed to generate draft. Try again in a moment."); }
    finally { setDrafting(false); }
  }
  async function copy() {
    if (!draft) return;
    await navigator.clipboard.writeText(HAS_SUBJECT.includes(channel) ? `Subject: ${draft.subject}\n\n${draft.message}` : draft.message).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => setProblem("Your browser would not copy it. Select the message and copy it by hand."));
  }
  async function saveStyle() {
    setSaving(true);
    setProblem(null);
    try { await setOutreachStyle(place!.job.id, channel, editing?.trim() || null); await styles.reload(); setEditing(null); }
    catch { setProblem("Couldn't save the style"); }
    finally { setSaving(false); }
  }

  return (
    <>
    <CandidateOutreachComposer<OutreachChannel>
      channels={CHANNELS}
      channel={channel}
      onChannelChange={next => { setChannel(next); setDraft(null); setEditing(null); }}
      guidance={{
        text: style?.inForce ?? "", custom: style?.isCustom, editing: editing !== null, value: editing ?? "", saving, canSave: editing !== null && editing !== (style?.inForce ?? ""),
        onEdit: () => setEditing(style?.inForce ?? ""), onChange: setEditing, onReset: () => setEditing(style?.defaultStyle ?? ""), onSave: () => void saveStyle(), onCancel: () => setEditing(null),
      }}
      draft={draft ? { subject: HAS_SUBJECT.includes(channel) ? draft.subject : undefined, message: draft.message, tone: draft.tone } : null}
      drafting={drafting}
      error={problem ?? undefined}
      copied={copied}
      onDraft={() => void write()}
      onCopy={() => void copy()}
      onEditDraft={message => setDraft(current => current && { ...current, message })}
    />
    {/* Messages an outreach agent in Kith ATS has written and kept. This app cannot run that agent: it shows what there is. */}
    {stored.data?.length ? (
      <CandidateOutreachDraftList
        border="top"
        drafts={stored.data.map(draft => ({ ...draft, channel: { label: STORED_CHANNELS[draft.channel] }, status: draft.status.toLowerCase() as Lowercase<typeof draft.status> }))}
        onApprove={draft => review(String(draft.id), "APPROVED")}
        onMarkSent={draft => review(String(draft.id), "SENT")}
        onDismiss={draft => review(String(draft.id), "DISMISSED")}
      />
    ) : null}
    </>
  );
}
