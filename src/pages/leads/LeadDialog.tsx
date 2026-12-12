// One lead: who is hiring and how to reach them, what to do next, its stage,
// a press to log what just happened, everything logged with anyone on it, and
// the notes. Opened from the Leads board. Nothing here sends anything.
import { useRef, useState } from "react";
import { Link2, Mail, Phone } from "lucide-react";
import { CandidateDefinitionSection } from "@recruiteros/recruit-ui/recruit/candidate-contact-details";
import { CandidateNoteComposer } from "@recruiteros/recruit-ui/recruit/candidate-notes";
import { CandidateProfileDialog } from "@recruiteros/recruit-ui/recruit/candidate-profile-dialog";
import { LeadHeader } from "@recruiteros/recruit-ui/recruit/lead-header";
import { RecordNextStep } from "@recruiteros/recruit-ui/recruit/record-next-step";
import { RecordTouchTimeline } from "@recruiteros/recruit-ui/recruit/record-touch-timeline";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { PersonAvatar } from "@epicbagel/saas-kit/primitives/person-avatar";
import { formatPhone } from "@epicbagel/saas-kit/primitives/phone";
import { SectionHeader } from "@epicbagel/saas-kit/primitives/section-header";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { NextStepDialog } from "../../NextStepDialog";
import { undoTouch, type Channel, type Said } from "../activity/data";
import { LogDialog } from "../activity/LogDialog";
import { QuickLog, touchItems } from "../activity/touches";
import { addLeadNote, DEAL_STAGES, loadLeadActivity, logOnLead, moveLead, nextStep, roleOf, takeBack, updateLead, type DealStage, type Lead, type LeadContact, type LoggedOnLead } from "./data";

/** How to reach someone, as the header lists it. */
export const channelsOf = (contact: Pick<LeadContact, "linkedinUrl" | "emails" | "phones">) => [
  ...(contact.linkedinUrl ? [{ kind: "profile", label: "LinkedIn", href: contact.linkedinUrl, copyText: contact.linkedinUrl, icon: Link2 }] : []),
  ...contact.emails.map(({ email }) => ({ kind: "email", label: "Email", value: email, href: `mailto:${email}`, copyText: email, icon: Mail })),
  ...contact.phones.map(phone => ({ kind: "phone", label: "Phone", value: formatPhone(phone).display, href: formatPhone(phone).href, copyText: phone, icon: Phone })),
];

export function LeadDialog({ lead, onChanged, onClose }: { lead: Lead; onChanged: () => Promise<unknown>; onClose: () => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [losing, setLosing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [busy, setBusy] = useState(false);
  const activity = useLoad(() => loadLeadActivity(lead.id), [lead.id]);
  // What was logged from this dialog, by its entry's id, so taking one back also puts the lead's stage back.
  const logged = useRef(new Map<string, LoggedOnLead>());
  const step = nextStep(lead);
  const [contact, ...others] = lead.contacts;
  const changed = () => Promise.all([onChanged(), activity.reload()]);

  async function move(stage: DealStage) {
    if (stage === "LOST") return setLosing(true);
    setBusy(true);
    setProblem(null);
    try { await moveLead(lead.id, stage); }
    catch (caught) { setProblem(`The lead was not moved. ${caught instanceof Error ? caught.message : ""}`); }
    await onChanged();
    setBusy(false);
  }
  /** Logs it on the lead, which moves the lead on when this is the first message or the first answer. */
  async function log(said: Said) {
    const done = await logOnLead(lead, contact.id, said);
    logged.current.set(done.touchId, done);
  }
  /** One press: it happened just now, from you to them. */
  async function logNow(channel: Channel) {
    setProblem(null);
    try { await log({ channel, direction: "OUTGOING", once: crypto.randomUUID() }); }
    catch (caught) { setProblem(`That may not have been logged: look at the activity below before you press again. ${caught instanceof Error ? caught.message : ""}`); }
    await changed();
  }

  return (
    <CandidateProfileDialog open onOpenChange={isOpen => { if (!isOpen) onClose(); }} accessibleTitle={lead.name} bodyClassName="p-0" header={
      <Stack padding="lg" border="bottom">
        <LeadHeader
          company={lead.company.name}
          jobTitle={roleOf(lead) || undefined}
          restriction={lead.isRestricted ? "Do not contact" : undefined}
          contact={contact ? { name: contact.name, title: contact.title ?? undefined, avatar: <PersonAvatar name={contact.name} size={40} decorative /> } : undefined}
          // Nobody reaches out to someone under a do-not-message rule, so there is nothing to press.
          channels={contact && !lead.isRestricted ? channelsOf(contact) : []}
        />
      </Stack>
    }>
      <Stack gap="lg" padding="lg">
        {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
        <RecordNextStep size="default" step={step.text} urgency={step.urgency} action={<Button size="sm" variant="outline" onClick={() => setPlanning(true)}>Set next step</Button>} />
        <FormField label="Stage" htmlFor="lead-stage"><NativeSelect id="lead-stage" disabled={busy} value={lead.stage} onChange={event => void move(event.target.value as DealStage)} options={DEAL_STAGES.map(stage => ({ value: stage.id, label: stage.title }))} /></FormField>
        {contact ? <QuickLog onLog={logNow} onReply={() => setReplying(true)} /> : <Text size="sm" tone="muted">There is nobody on this lead yet, so there is nothing to log. Add who is hiring in Kith ATS.</Text>}
      </Stack>
      {others.length ? <CandidateDefinitionSection title="Also on this lead" border="top" items={others.map(other => ({ id: other.id, label: other.name, value: other.title ?? "No title" }))} /> : null}
      <Stack gap="lg" padding="lg" border="top">
        <div>
          <SectionHeader label="Activity" />
          {activity.error ? <Alert variant="destructive"><AlertDescription>{activity.error}</AlertDescription></Alert> : null}
          {activity.error && !activity.data ? null : (
            <RecordTouchTimeline
              groupBy="month"
              loading={activity.loading && !activity.data}
              empty={{ title: "Nothing logged yet", description: "Calls, messages and meetings with them show here." }}
              touches={touchItems(activity.data ?? [], {
                // The lead can have several people on it, so a row says who.
                named: lead.contacts.length > 1,
                detail: row => [row.author?.name ?? row.authorName, row.job?.title],
                onUndo: async row => {
                  const mine = logged.current.get(row.id);
                  await (mine ? takeBack(mine) : undoTouch(row.id));
                  logged.current.delete(row.id);
                  await changed();
                },
              })}
            />
          )}
        </div>
        <div>
          <SectionHeader label="Notes" />
          <Stack gap="md">
            <CandidateNoteComposer maxLength={5000} onSubmit={async note => { await addLeadNote(lead.id, note); await onChanged(); }} labels={{ type: "Add a note", placeholder: "What they said, what they need…", submit: "Save note", input: "Note" }} />
            {lead.summary ? <Text size="sm" whitespace="pre-wrap" className="break-words">{lead.summary}</Text> : <Text size="sm" tone="muted">No notes yet.</Text>}
          </Stack>
        </div>
      </Stack>
      {planning ? <NextStepDialog step={lead.nextStep} day={lead.nextStepDate} description="Leave it empty to go back to the step worked out from the activity." onSave={async (text, day) => { await updateLead(lead.id, { nextStep: text, nextStepDate: day }); await onChanged(); }} onClose={() => setPlanning(false)} /> : null}
      {replying && contact ? <LogDialog personId={contact.id} title="Log a reply" channel="LINKEDIN" direction="INCOMING" log={log} onLogged={changed} onClose={() => setReplying(false)} /> : null}
      {losing ? <LostDialog lead={lead} onSaved={onChanged} onClose={() => setLosing(false)} /> : null}
    </CandidateProfileDialog>
  );
}

/** Kith ATS wants a reason for a lost lead. */
export function LostDialog({ lead, onSaved, onClose }: { lead: Lead; onSaved: () => Promise<unknown>; onClose: () => void }) {
  const [reason, setReason] = useState(lead.lostReason ?? "");
  return (
    <FormDialog title={`Mark ${lead.company.name} as lost`} submitLabel="Mark as lost" canSubmit={!!reason.trim()} onSubmit={async () => { await moveLead(lead.id, "LOST", reason.trim()); await onSaved(); }} onClose={onClose}>
      <FormField label="Why" htmlFor="lost-reason"><Input id="lost-reason" required maxLength={300} autoFocus value={reason} onChange={event => setReason(event.target.value)} placeholder="Hired in house, no agencies…" /></FormField>
    </FormDialog>
  );
}
