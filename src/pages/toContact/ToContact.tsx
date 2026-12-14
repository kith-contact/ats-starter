// To contact (`/to-contact`): who to write to or call today, and why, the
// closest to a placement or a deal first. Candidates, and (for an agency with
// the "clients" module) the people on your leads. Who is on a list is in
// rule.ts and data.ts.
//
// A press logs what you just did, and the card then says so with an Undo; it
// leaves the list when the screen is next read. "Set next step" plans a later
// day, which takes someone off until then.
//
// "Draft a follow-up" asks Kith ATS to write the next message to someone and
// keep it; the card shows the draft waiting for its person, about the job or
// lead it drafts for, over a Copy. For someone a client has asked to meet the
// button is "Draft an introduction" and the draft is that. A draft Kith ATS's
// agent wrote by itself, which it does only in a workspace that switched that
// on in Kith ATS, is titled "Draft by your agent". Logging a message on the draft's own
// channel ("LinkedIn sent" with a LinkedIn draft) marks it sent, and the Undo
// puts it back. "Copy draft prompt" is for Claude or ChatGPT. This app writes
// no message itself, and nothing here sends one.
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { CalendarClock, ListTodo, PenLine, X } from "lucide-react";
import { RecordActivityUndo } from "@recruiteros/recruit-ui/recruit/record-activity-actions";
import { RecordFollowUpCard } from "@recruiteros/recruit-ui/recruit/record-follow-up";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { CopyButton } from "@epicbagel/saas-kit/primitives/copy-button";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { PageTabs } from "@epicbagel/saas-kit/primitives/page-tabs";
import { Skeleton } from "@epicbagel/saas-kit/primitives/skeleton";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { NextStepDialog } from "../../NextStepDialog";
import { PersonDialog } from "../../people/PersonDialog";
import { When } from "../../When";
import { CHANNELS, lastContactLine, type Channel, type Said } from "../activity/data";
import { LogDialog } from "../activity/LogDialog";
import { QuickLog } from "../activity/touches";
import { HAS_CLIENTS } from "../Jobs";
import { channelsOf } from "../leads/LeadDialog";
import { draftFollowUp, draftKey, draftPrompt, loadToContact, settleDraft, type FollowUpDraft, type ToContact } from "./data";

type List = "candidates" | "clients";
/** What was logged from a card, until the list is read again: what to say, and how to take it back. */
interface Done { text: string; undo: () => Promise<unknown> }

export function ToContactPage() {
  const { tab } = useParams();
  const navigate = useNavigate();
  const list: List = HAS_CLIENTS && tab === "clients" ? "clients" : "candidates";
  return (
    <PageShell width="wide" padding="relaxed">
      <PageHeader title="To contact" description="Who to write to or call today, and why. Nothing is sent from here." spacing={HAS_CLIENTS ? "none" : undefined} />
      {HAS_CLIENTS ? (
        <PageTabs<List> ariaLabel="Who to contact" layout="scroll" value={list} onValueChange={next => navigate(next === "clients" ? "/to-contact/clients" : "/to-contact")} items={[{ value: "candidates", label: "Candidates" }, { value: "clients", label: "Clients" }]} />
      ) : null}
      {/* Each list is its own read, started when its tab is first opened. */}
      <People key={list} list={list} />
    </PageShell>
  );
}

function People({ list }: { list: List }) {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => loadToContact(list), [list]);
  const [done, setDone] = useState<Record<string, Done>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [planning, setPlanning] = useState<ToContact | null>(null);
  const [replying, setReplying] = useState<ToContact | null>(null);
  const [open, setOpen] = useState<ToContact | null>(null);
  /** The drafts written or settled since the list was read, by card: null once one is sent or dismissed. */
  const [redrafted, setRedrafted] = useState<Record<string, FollowUpDraft | null>>({});
  /** The cards a draft is being written for: several can be asked for at once. */
  const [drafting, setDrafting] = useState<ReadonlySet<string>>(new Set());
  const draftOf = (row: ToContact): FollowUpDraft | null =>
    row.id in redrafted ? redrafted[row.id] : ((row.draftFor && data?.drafts.get(draftKey(row.draftFor))) || null);

  /**
   * Logs it and marks the card. The list is not read again, so the card and its Undo stay where they are.
   * `draft` is the one showing when the press was made: a message sent on the draft's own channel is the draft sent, and the Undo puts it back.
   */
  async function log(row: ToContact, said: Said, text: string, draft: FollowUpDraft | null = null) {
    const undo = await row.log(said);
    const sentDraft = draft && said.direction === "OUTGOING" && draft.channel === said.channel && (await settle(row, draft, "SENT")) ? draft : null;
    setDone(held => ({ ...held, [row.id]: { text, undo: async () => { await undo(); setDone(({ [row.id]: _, ...rest }) => rest); if (sentDraft) await putBack(row, sentDraft); } } }));
  }
  /** One press: it happened just now, from you to them. */
  async function logNow(row: ToContact, channel: Channel) {
    setProblem(null);
    // Read before the request: the card may be drawn again, with another draft, while it is away.
    const showing = draftOf(row);
    try { await log(row, { channel, direction: "OUTGOING", once: crypto.randomUUID() }, `Logged: ${CHANNELS[channel].toLowerCase()} to ${row.name}`, showing); }
    catch (caught) { setProblem(`That may not have been logged for ${row.name}: look at their activity before you press again. ${caught instanceof Error ? caught.message : ""}`); }
  }
  /** Asks Kith ATS for the next message to them. It takes the place of the draft that was waiting. */
  async function draftFor(row: ToContact) {
    setProblem(null);
    setDrafting(held => new Set(held).add(row.id));
    try {
      const draft = await draftFollowUp(row);
      setRedrafted(held => ({ ...held, [row.id]: draft }));
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : `Could not draft a follow-up for ${row.name}.`);
    } finally {
      setDrafting(held => { const next = new Set(held); next.delete(row.id); return next; });
    }
  }
  /** Marks the card's draft sent, or dismisses it: either way it stops showing. Answers whether it was done. */
  async function settle(row: ToContact, draft: FollowUpDraft, status: "SENT" | "DISMISSED"): Promise<boolean> {
    try {
      await settleDraft(draft, status);
      setRedrafted(held => ({ ...held, [row.id]: null }));
      return true;
    } catch {
      setProblem(status === "SENT" ? `The draft for ${row.name} could not be marked as sent.` : `The draft for ${row.name} could not be dismissed. Try again.`);
      return false;
    }
  }
  /** The message was not sent after all: its draft waits again, unless a newer one has taken its place. */
  async function putBack(row: ToContact, draft: FollowUpDraft) {
    try {
      await settleDraft(draft, "DRAFT");
      setRedrafted(held => ({ ...held, [row.id]: draft }));
    } catch {
      setProblem(`The draft for ${row.name} stays marked as sent: it could not be put back.`);
    }
  }
  /** Read again once nothing on screen is waiting on an Undo. */
  const refresh = async () => { setDone({}); setRedrafted({}); await reload(); };

  if (loading && !data) return <Skeleton preset="panel" radius="xl" />;
  if (error && !data) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>;
  const rows = data?.rows ?? [];
  return (
    <Stack gap="md" className="max-w-3xl">
      {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      {data?.isMissingDrafts ? <Alert variant="destructive"><AlertDescription>Could not load the drafts waiting for these people. Refresh to see them.</AlertDescription></Alert> : null}
      {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
      {data?.isPartial ? <Alert><AlertDescription>There are more people than this list reads, so some are missing. Work through these and it fills up again.</AlertDescription></Alert> : null}
      {rows.length === 0 ? (
        <EmptyState variant="empty" size="md" icon={ListTodo} title="Nobody to contact today" description={list === "clients" ? "Nobody on an open lead is waiting on you. A lead nobody has contacted yet is on the Leads board." : "Nobody on an open job is waiting on you, has a step due or has gone quiet."} />
      ) : (
        <Text size="sm" tone="muted" data-to-contact-count>{rows.length === 1 ? "1 person" : `${rows.length} people`}, the furthest along first.</Text>
      )}
      {rows.map(row => {
        const said = row.last?.touch?.body?.trim();
        const logged = done[row.id];
        const draft = draftOf(row);
        const isDrafting = drafting.has(row.id);
        return (
          <RecordFollowUpCard
            key={row.id}
            name={row.name}
            photoUrl={row.photoUrl}
            headline={[row.title, row.company].filter(Boolean).join(" at ") || undefined}
            about={row.about.length ? `${row.about[0].title} · ${row.about[0].stage}${row.about.length > 1 ? `, and ${row.about.length - 1} more` : ""}` : undefined}
            reason={{ step: row.reason.text, urgency: row.reason.urgency }}
            // The last contact's own words when it has them; a line saying what it was when it has none.
            messages={row.last && said ? [{ id: row.last.touch!.id, label: lastContactLine(row.last), when: <When value={row.last.occurredAt} size="xs" tone="muted" />, body: said }] : undefined}
            lastContact={row.last && !said ? <>{lastContactLine(row.last)}, <When value={row.last.occurredAt} size="sm" tone="muted" /></> : undefined}
            channels={channelsOf(row)}
            // The follow-up waiting for them, whole over its Copy. An email's subject sits with its email version.
            // One the agent wrote by itself says so: nobody on this page asked for it.
            draft={draft ? {
              title: draft.isAutomatic ? "Draft by your agent" : "Draft",
              when: <When value={draft.generatedAt} size="xs" tone="muted" />,
              message: draft.body,
              ...(draft.channel === "EMAIL" && draft.subject ? { subject: draft.subject } : {}),
            } : undefined}
            // The row saying what they are on is named for what it is: a candidate's job, or the lead a client's contact is on.
            labels={{ about: list === "clients" ? "Lead" : "Job" }}
            actions={<>
              {/* Someone a client asked to meet whose card is not about a place on a job has nothing to plan a step on. */}
              {row.saveStep ? <Button size="sm" variant="quiet" onClick={() => setPlanning(row)}><CalendarClock />Set next step</Button> : null}
              {row.draftFor ? (
                <Button size="sm" variant="quiet" disabled={isDrafting} aria-busy={isDrafting} onClick={() => void draftFor(row)}><PenLine />{isDrafting ? "Drafting…" : row.draftFor.presentationId ? "Draft an introduction" : "Draft a follow-up"}</Button>
              ) : null}
              {draft ? <Button size="sm" variant="quiet" disabled={isDrafting} onClick={() => void settle(row, draft, "DISMISSED")}><X />Dismiss draft</Button> : null}
              <CopyButton size="sm" variant="quiet" text={draftPrompt(row, list)} label="Copy draft prompt" copiedLabel="Copied" resetAfter={4000} />
            </>}
            log={<QuickLog onLog={channel => logNow(row, channel)} onReply={() => setReplying(row)} />}
            notice={logged ? <><Text as="span" size="sm">{logged.text}</Text><RecordActivityUndo subject={logged.text} onUndo={logged.undo} /></> : undefined}
            onOpen={row.opens ? () => (row.opens && "leadId" in row.opens ? navigate(`/leads?lead=${row.opens.leadId}`) : setOpen(row)) : undefined}
          />
        );
      })}
      {Object.keys(done).length ? <div><Button variant="outline" size="sm" onClick={() => void refresh()}>Clear the ones I have done</Button></div> : null}
      {planning ? (
        <NextStepDialog step={planning.step?.text ?? null} day={planning.step?.day ?? null} description="A step due on a later day takes them off this list until then."
          onSave={async (text, day) => { await planning.saveStep?.(text, day); await refresh(); }} onClose={() => setPlanning(null)} />
      ) : null}
      {replying ? (
        <LogDialog personId={replying.id} title={`Log a reply from ${replying.name}`} channel="LINKEDIN" direction="INCOMING"
          log={said => log(replying, said, `Logged: ${CHANNELS[said.channel].toLowerCase()} ${said.direction === "INCOMING" ? "from" : "to"} ${replying.name}`)} onLogged={() => undefined} onClose={() => setReplying(null)} />
      ) : null}
      {open?.opens && "candidate" in open.opens ? <PersonDialog candidate={open.opens.candidate} job={open.opens.job} onChanged={() => undefined} onClose={() => setOpen(null)} /> : null}
    </Stack>
  );
}
