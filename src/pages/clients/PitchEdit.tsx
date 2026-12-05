// Edits a pitch page: the role the prospective client is hiring for, the note
// above the shortlist, and the links on the page. Saving shows the page's
// address, to copy or open.
//
// A pitch page is MADE in Kith ATS, which finds its candidates ("Create pitch
// page in Kith ATS" on a client). An app like this is refused that part
// (`createPitchPage` with `sourceCandidates`), so this screen opens a page
// that already exists and never changes who is on it.
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { BackBar } from "@epicbagel/saas-kit/primitives/back-bar";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Card } from "@epicbagel/saas-kit/primitives/card";
import { ChipTabs } from "@epicbagel/saas-kit/primitives/chip-tabs";
import { CopyButton } from "@epicbagel/saas-kit/primitives/copy-button";
import { EditableList } from "@epicbagel/saas-kit/primitives/editable-list";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { FileDropzone } from "@epicbagel/saas-kit/primitives/file-dropzone";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { Section } from "@epicbagel/saas-kit/primitives/section";
import { Skeleton } from "@epicbagel/saas-kit/primitives/skeleton";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { SwitchField } from "@epicbagel/saas-kit/primitives/switch-field";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { Textarea } from "@epicbagel/saas-kit/primitives/textarea";
import { useLoad } from "../../api";
import { DOCUMENT_TYPES, uploadFile } from "../../upload";
import { draftPitchMessage, loadPitch, readRoleFromFile, readRoleFromLink, readRoleFromText, updatePitch, type PitchDraft, type Role } from "./data";

const CURRENCIES = [{ value: "USD", label: "USD $" }, { value: "GBP", label: "GBP £" }, { value: "EUR", label: "EUR €" }];
const reason = (caught: unknown, otherwise: string) => (caught instanceof Error && caught.message ? caught.message : otherwise);

export function PitchEditPage() {
  const { pitchId = "" } = useParams();
  const navigate = useNavigate();
  const page = useLoad(() => loadPitch(pitchId), [pitchId]);
  const [edited, setEdited] = useState<PitchDraft | null>(null);
  const [extendDays, setExtendDays] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<"saving" | "drafting" | null>(null);
  const [undo, setUndo] = useState<string | null>(null); // the note as it was before "Draft for me"
  const [saved, setSaved] = useState<{ url: string | null } | null>(null);

  if (page.loading && !page.data) return <PageShell width="wide" padding="relaxed"><Skeleton preset="panel" radius="xl" /></PageShell>;
  const pitch = page.data;
  if (!pitch) return <PageShell width="wide" padding="relaxed"><EmptyState variant={page.error ? "error" : "empty"} size="md" title={page.error ? "Failed to load" : "This pitch no longer exists."} description={page.error ?? undefined} action={{ label: "View clients", onClick: () => navigate("/clients") }} /></PageShell>;

  const back = pitch.company ? `/clients/${pitch.company.id}/pitches` : "/clients";
  const draft = edited ?? pitch.draft;
  const set = (changes: Partial<PitchDraft>) => setEdited({ ...draft, ...changes });
  const setRole = (changes: Partial<Role>) => set({ role: { ...draft.role, ...changes } });
  const text = (name: "title" | "description" | "location" | "salaryMin" | "salaryMax") => (event: { target: { value: string } }) => setRole({ [name]: event.target.value });

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy("saving");
    setProblem(null);
    try { setSaved({ url: await updatePitch(pitch!.id, draft, extendDays) }); }
    catch (caught) { setProblem(reason(caught, "Failed to save")); }
    finally { setBusy(null); }
  }
  async function draftMessage() {
    setBusy("drafting");
    setProblem(null);
    try { const message = await draftPitchMessage(draft.role, pitch!.candidateCount, draft.isAnonymised); setUndo(draft.message); set({ message }); }
    catch (caught) { setProblem(reason(caught, "Couldn't draft a message")); }
    finally { setBusy(null); }
  }

  if (saved) return (
    <PageShell width="narrow" padding="relaxed">
      <PageHeader title="Pitch page updated" description="Send this to the prospective client so they can review the role, shortlist and next step." />
      <Card padding="lg">
        <Section title="Share the page">
          <Stack gap="sm">
            {saved.url ? <Input readOnly aria-label="The pitch page's link" value={saved.url} /> : <Text size="sm" tone="muted">This page has no link yet.</Text>}
            <Stack direction="horizontal" gap="sm" wrap>
              {saved.url ? <CopyButton size="sm" text={saved.url} label="Copy link" copiedLabel="Copied" /> : null}
              {saved.url ? <Button asChild size="sm" variant="outline"><Anchor href={saved.url} target="_blank" rel="noreferrer">Preview</Anchor></Button> : null}
              <Button asChild size="sm" variant="ghost"><Link to={back}>Back to pitches</Link></Button>
            </Stack>
          </Stack>
        </Section>
      </Card>
    </PageShell>
  );

  return (
    <PageShell width="wide" padding="relaxed">
      <BackBar label="Clients" href={back} renderLink={({ href, className, children }) => <Link to={href} className={className}>{children}</Link>} />
      <PageHeader eyebrow="Client development" title={`Edit pitch for ${pitch.company?.name ?? "a client"}`} description="Use the role they are already hiring for to start a useful, specific conversation." />
      <form onSubmit={save}>
        <Stack gap="lg">
          <Card padding="lg">
            <Section title="1. Their open role" description="The role the prospective client is trying to fill. Read it again from the listing, or change the details by hand.">
              <Stack gap="md">
                <ReadRole onRead={role => setRole({ ...role, currency: draft.role.currency })} say={setProblem} />
                <FormField label="Role title" htmlFor="role-title"><Input id="role-title" required placeholder="Senior Account Executive" value={draft.role.title} onChange={text("title")} /></FormField>
                <FormField label="What they need" htmlFor="role-description"><Textarea id="role-description" rows={4} placeholder="The role, team and problem they need this person to solve…" value={draft.role.description} onChange={text("description")} /></FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Location" htmlFor="role-location"><Input id="role-location" placeholder="London · hybrid" value={draft.role.location} onChange={text("location")} /></FormField>
                  <FormField label="Currency" htmlFor="role-currency"><NativeSelect id="role-currency" value={draft.role.currency} onChange={event => setRole({ currency: event.target.value as Role["currency"] })} options={CURRENCIES} /></FormField>
                  <FormField label="Salary minimum" htmlFor="role-salary-min"><Input id="role-salary-min" type="number" min={0} value={draft.role.salaryMin} onChange={text("salaryMin")} /></FormField>
                  <FormField label="Salary maximum" htmlFor="role-salary-max"><Input id="role-salary-max" type="number" min={0} value={draft.role.salaryMax} onChange={text("salaryMax")} /></FormField>
                </div>
                <EditableList label="Must-haves" sentiment="positive" items={draft.role.mustHaves} onChange={mustHaves => setRole({ mustHaves })} />
                <EditableList label="Nice-to-haves" sentiment="warning" items={draft.role.niceToHaves} onChange={niceToHaves => setRole({ niceToHaves })} />
                <EditableList label="Red flags" sentiment="negative" items={draft.role.redFlags} onChange={redFlags => setRole({ redFlags })} />
              </Stack>
            </Section>
          </Card>
          <Card padding="lg">
            <Section title="2. Make the page yours" description="Add the short message and next step your prospective client will see. You can preview everything before sharing it.">
              <Stack gap="md">
                <SwitchField id="pitch-blind" label="Blind the profiles" description="Hide names and mask employers on the shared page. The full profiles remain visible to you." checked={draft.isAnonymised} onCheckedChange={isAnonymised => set({ isAnonymised })} />
                <FormField label="Your message" htmlFor="pitch-message" description="This sits above the shortlist. Keep it personal and give them a simple reason to respond.">
                  <Textarea id="pitch-message" rows={6} placeholder="Hi — I put together ten people worth considering for your open role…" value={draft.message} onChange={event => { set({ message: event.target.value }); setUndo(null); }} />
                </FormField>
                <Stack direction="horizontal" gap="sm" align="center" wrap>
                  <Button type="button" size="sm" variant="outline" disabled={!draft.role.title.trim() || busy !== null} title={draft.role.title.trim() ? undefined : "Add the role title first"} onClick={() => void draftMessage()}>{busy === "drafting" ? "Drafting…" : "Draft for me"}</Button>
                  <Button type="button" size="sm" variant="ghost" disabled={!draft.message} onClick={() => set({ message: "" })}>Clear</Button>
                  {undo !== null ? <><Text as="span" size="sm" tone="muted">Drafted from the role. Make it sound like you before sending.</Text><Button type="button" size="sm" variant="ghost" onClick={() => { set({ message: undo }); setUndo(null); }}>Undo</Button></> : null}
                </Stack>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Your title" htmlFor="pitch-sender-title"><Input id="pitch-sender-title" value={draft.senderTitle} onChange={event => set({ senderTitle: event.target.value })} /></FormField>
                  <FormField label="Booking link" htmlFor="pitch-booking"><Input id="pitch-booking" type="url" placeholder="https://cal.com/you/15min" value={draft.bookingUrl} onChange={event => set({ bookingUrl: event.target.value })} /></FormField>
                  <FormField label="Personal Loom (optional)" htmlFor="pitch-loom"><Input id="pitch-loom" type="url" placeholder="https://loom.com/share/…" value={draft.loomUrl} onChange={event => set({ loomUrl: event.target.value })} /></FormField>
                  <FormField label="Extend expiry by (days)" htmlFor="pitch-expiry"><Input id="pitch-expiry" type="number" min={1} value={extendDays} onChange={event => setExtendDays(event.target.value)} /></FormField>
                </div>
              </Stack>
            </Section>
          </Card>
          {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
          <Stack direction="horizontal" gap="sm" justify="end">
            <Button asChild type="button" variant="ghost"><Link to={back}>Cancel</Link></Button>
            <Button type="submit" disabled={!draft.role.title.trim() || busy !== null}>{busy === "saving" ? "Saving…" : "Save changes"}</Button>
          </Stack>
        </Stack>
      </form>
    </PageShell>
  );
}

/** Reads the role again from a pasted job description or the listing's address, and replaces the fields below with what it found. */
function ReadRole({ onRead, say }: { onRead: (role: Role) => void; say: (problem: string | null) => void }) {
  const [from, setFrom] = useState("text");
  const [source, setSource] = useState({ text: "", link: "" });
  const [reading, setReading] = useState(false);
  const value = from === "text" ? source.text : source.link;
  const ready = from === "text" ? value.trim().length >= 40 : /^https?:\/\/\S+$/.test(value.trim());

  async function read() {
    setReading(true);
    say(null);
    try { onRead(from === "text" ? await readRoleFromText(value.trim()) : await readRoleFromLink(value.trim())); }
    catch (caught) { say(reason(caught, from === "text" ? "Couldn't read that text" : "Couldn't read that page")); }
    finally { setReading(false); }
  }

  return (
    <Stack gap="sm">
      <ChipTabs label="Where to read the role from" marginBottom="none" items={[{ id: "file", label: "Upload" }, { id: "text", label: "Paste text" }, { id: "link", label: "Link" }]} value={from} onChange={setFrom} />
      {from === "file"
        ? <FileDropzone accept={DOCUMENT_TYPES} label="Drop the job brief here, or choose a file" description="PDF, Word, Markdown, text or HTML." busyLabel="Reading the role…" onFile={async file => { say(null); try { onRead(await readRoleFromFile(await uploadFile(file, "JOB_DOCUMENT"))); } catch (caught) { say(reason(caught, "Couldn't read that file")); } }} />
        : from === "text"
        ? <FormField label="Paste the job description" htmlFor="role-text"><Textarea id="role-text" rows={4} placeholder="Paste the full job listing here…" value={source.text} onChange={event => setSource({ ...source, text: event.target.value })} /></FormField>
        : <FormField label="The job listing's address" htmlFor="role-link" description="Works with careers pages and hosted PDFs. If the site blocks access, paste the listing instead."><Input id="role-link" type="url" placeholder="Paste the job-listing URL…" value={source.link} onChange={event => setSource({ ...source, link: event.target.value })} /></FormField>}
      {from === "file" ? null : <Stack direction="horizontal" gap="sm">
        <Button type="button" size="sm" variant="outline" disabled={!ready || reading} onClick={() => void read()}>{reading ? "Reading the role…" : "Read the role"}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={!value} onClick={() => setSource({ ...source, [from]: "" })}>Clear</Button>
      </Stack>}
    </Stack>
  );
}
