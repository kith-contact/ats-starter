// Kith Sourcing: where the people come from. A search starts in Kith: the
// recruiter drops a brief (a spec, call notes, screenshots) at the top of the
// jobs screen, this app hands it to Kith through Kith ATS
// (`startKithSearchFromBrief`), and the browser goes to the search in Kith.
// Kith reads the brief, creates the job in Kith ATS by itself, and each
// shortlist lands on that job. The jobs are read again when you come back.
// If Kith ATS refuses the drop or Kith can't be reached, the zone says so and
// offers the plain link that opens Kith, where a brief can be written instead.
//
// Everything about it is in this file:
//   KithSourcing        what the jobs screen and a job show (src/pages/Jobs.tsx, src/pages/Job.tsx)
//   BriefDrop           the jobs screen's drop zone, once connected
//   StartSearchButton   the plain link to Kith, the drop zone's fallback (useStartSearchLink says when)
//   JobSearch           on a job: how its search stands; or, for a job made here by hand, "Start a search"
//   connectLink         the address "Connect Kith Sourcing" opens
//   useOnReturn         reads something again when the person comes back to the tab
//
// Until a workspace admin has connected Kith Sourcing, the same places show
// "Connect Kith Sourcing". Connecting is a link to Kith ATS, not a button that
// connects from here, and that is on purpose. Kith ATS refuses an app like
// this one the calls that start, finish, check or end the connection: the
// app's code is yours to change, and code that could connect could point a
// workspace at somebody else's Kith account. So an admin presses Connect once
// in Kith ATS, which then offers the way back here. Do not try to connect
// from this app.
//
// What this app may do: read how the connection stands (`kithIntegration`),
// hand Kith a brief file it uploaded (`startKithSearchFromBrief`, which Kith
// ATS limits to a few an hour for each person and for the workspace), send a
// job that already exists to Kith (`startKithSearch`) and read a job's search
// (`Job.kithSearch`). It never starts, changes or points the connection.
//
// Where Kith's app is comes from the server (GET /api/session, `kithSourcing`:
// the KITH_SOURCING_URL setting, Kith's own address unless set). The links
// hold nothing secret and no return address. "Not now" is remembered in this
// browser only (localStorage), and hides the connect prompt alone: once
// connected, the way to start a search cannot be hidden.
//
// It is yours to restyle or delete. To take it out, delete this file, the
// lines that import from it in src/pages/Jobs.tsx, src/pages/Job.tsx and
// src/pages/rolodex/Rolodex.tsx, and `kithSourcing` in tools/check.mjs.
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { DropZone, type DropZoneState } from "@epicbagel/saas-kit/primitives/drop-zone";
import { FeaturePanel } from "@epicbagel/saas-kit/primitives/feature-panel";
import { ThinkingScreen } from "@epicbagel/saas-kit/primitives/thinking-screen";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { ConnectPrompt } from "@epicbagel/saas-kit/primitives/connect-prompt";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { useCopyToClipboard } from "@epicbagel/saas-kit/hooks/use-copy-to-clipboard";
import { useDismissed } from "@epicbagel/saas-kit/hooks/use-dismissed";
import { ApiError, gql, useLoad } from "./api";
import { hasModule } from "./config";
import { uploadFile } from "./upload";

/** Where an admin connects: Kith ATS's own page, which names the workspace and offers the way back. `kithAts` is Kith ATS's address. */
export const connectLink = (kithAts: string) => `${kithAts}/integrations?connect=kith&from=app`;

/** Under this name the browser remembers "Not now". */
const DISMISSED = "ats-kith-sourcing";
/** A name for tools/check.mjs to find the prompt by. It styles nothing. */
const MARK = "kith-sourcing";

interface Connection {
  status: "CONNECTED" | "DISCONNECTED" | "ERROR";
  /** False when this Kith ATS has no Kith Sourcing to connect to. */
  isConfigured: boolean;
  /** True for a workspace admin, who is the one who can connect. */
  viewerCanManage: boolean;
  /** Why the last call to Kith failed, when `status` is ERROR. */
  error: string | null;
  workspaceName: string | null;
}
const CONNECTION = `query KithSourcing { kithIntegration { status isConfigured viewerCanManage error workspaceName } }`;

async function loadConnection() {
  // The server says where Kith ATS is (GET /api/session, `kithAts`): the address of the API it calls, without the path.
  const [{ kithIntegration }, session] = await Promise.all([
    gql<{ kithIntegration: Connection }>(CONNECTION),
    fetch("/api/session").then(response => response.json() as Promise<{ kithAts?: string; kithSourcing?: string }>),
  ]);
  // `startLink` is Kith's own app, where a search is started. Anything that is not an https address is left out.
  return { ...kithIntegration, link: session.kithAts ? connectLink(session.kithAts) : null, integrations: session.kithAts ? `${session.kithAts}/integrations` : undefined, startLink: session.kithSourcing?.startsWith("https://") ? session.kithSourcing : null };
}

/** Runs `read` whenever the person comes back to this tab: from Kith, where they started a search, or from Kith ATS, where they connected. */
export function useOnReturn(read: () => unknown) {
  useEffect(() => {
    const returned = () => { if (document.visibilityState === "visible") void read(); };
    const events = ["focus", "pageshow", "visibilitychange"];
    events.forEach(event => window.addEventListener(event, returned));
    return () => events.forEach(event => window.removeEventListener(event, returned));
  }, [read]);
}

/** How the connection stands. Read on load, and again whenever the person comes back to this page (from Kith ATS, say). */
function useConnection() {
  const { data, reload } = useLoad(loadConnection, []);
  useOnReturn(reload);
  return data;
}

interface Props {
  /** True on a blank slate: no jobs yet, or nobody on this job. The prompt shows there for everyone. */
  blank: boolean;
  /** On a job's screen, the job: once connected, its search is started and shown here. */
  jobId?: string;
}

/** What happens when a search is started in Kith, in one line. */
const START_LINE = "Tell Kith who you need. The job appears here and each shortlist lands on it.";

/** Kith's address for starting a search, once Kith Sourcing is connected. Null until then, and while it is being read. */
/** Kith Sourcing is connected here: the drop zone is how a job starts, so "New job" can step aside. */
export function useKithConnected() {
  const connection = useConnection();
  return connection?.status === "CONNECTED" && connection.isConfigured === true;
}

export function useStartSearchLink() {
  const connection = useConnection();
  return connection?.status === "CONNECTED" && connection.isConfigured ? connection.startLink : null;
}

/** The jobs screen's header button: it opens Kith, where the brief is written. `link` is `useStartSearchLink()`'s. */
export function StartSearchButton({ link }: { link: string }) {
  return <Button asChild size="sm" title={START_LINE}><Anchor href={link} target="_blank" rel="noreferrer" data-start-search><ExternalLink />Start a search with Kith Sourcing</Anchor></Button>;
}

export function KithSourcing({ blank, jobId }: Props) {
  const connection = useConnection();
  const [dismissed, dismiss] = useDismissed(DISMISSED);
  const { copied, copy } = useCopyToClipboard();
  // Nothing while it loads, if it could not be read, or where Kith ATS has no Kith Sourcing to offer.
  if (!connection?.isConfigured) return null;
  const { status, link, viewerCanManage: admin } = connection;

  // Connected. On a job: its search. On the jobs screen: the drop zone, which "Not now" does not hide.
  if (status === "CONNECTED") {
    if (jobId) return <JobSearch jobId={jobId} />;
    return <BriefDrop startLink={connection.startLink} />;
  }
  if (!link) return null;

  if (status === "ERROR") {
    // Only an admin can mend it, and it stays up until they do: "Not now" does not hide it.
    if (!admin) return null;
    return (
      <ConnectPrompt
        className={MARK}
        size="inline"
        tone="warning"
        eyebrow="Sourcing"
        title="Kith Sourcing needs reconnecting"
        description="Searches and shortlists are on hold until it's connected again."
        note={connection.error ?? undefined}
        action={{ label: "Reconnect", href: link }}
      />
    );
  }

  // Not connected. On a blank slate it is for everyone; elsewhere only when the app was made to source ("sourcing" in kith.config.json).
  if (dismissed || !(blank || hasModule("sourcing"))) return null;
  return (
    <Stack gap="sm" className={MARK}>
      <ConnectPrompt
        size="inline"
        tone="accent"
        eyebrow="Sourcing · not connected"
        title="Need people for a role?"
        description="Connect Kith, then drop a brief here. A ranked shortlist lands on the job."
        note={admin ? undefined : "A workspace admin connects it once. Send them the link."}
        action={admin ? { label: "Connect Kith and start searching", href: link } : { label: copied ? "Link copied" : "Copy link for your admin", onClick: () => void copy(link) }}
        onDismiss={dismiss}
        dismissLabel="Not now"
      />
      <Stack direction="horizontal" justify="between" align="center" gap="sm">
        <Anchor variant="muted" size="xs" underline href={connection.integrations}>Use another sourcing partner</Anchor>
        <Anchor variant="foreground" size="xs" weight="medium" underline href={HOW_IT_WORKS} target="_blank" rel="noreferrer">How it works</Anchor>
      </Stack>
    </Stack>
  );
}

/** Kith's own page on how sourcing works. */
const HOW_IT_WORKS = "https://www.kith.contact/help";

// ─── THE DROP ZONE ──────────────────────────────────────────────────────────
// A brief goes to Kith ATS's storage through this app's server (`uploadFile`),
// then Kith ATS hands it to Kith, which answers at once with the search. The
// job comes later, when Kith has read the brief: the jobs list shows it then.

/** The brief files Kith reads. */
const BRIEF_TYPES = ".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp";
const BRIEF_MAX_BYTES = 10 * 1024 * 1024;
const START_FROM_BRIEF = `mutation StartFromBrief($input: StartKithSearchFromBriefInput!) { startKithSearchFromBrief(input: $input) { searchId searchUrl } }`;

/** Why Kith can't take this file, or null when it can. */
function refusal(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!BRIEF_TYPES.split(",").includes(`.${extension}`)) return `Kith can't read ${file.name}. Use a PDF, Word, text or image file.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > BRIEF_MAX_BYTES) return `${file.name} is over 10 MB. Send a smaller file.`;
  return null;
}

/** What went wrong, in the recruiter's words. */
function failure(caught: unknown) {
  const code = caught instanceof ApiError ? caught.code : undefined;
  if (code === "RATE_LIMITED") return "That's a lot of searches for one hour. Try again a little later.";
  if (code === "KITH_NOT_CONNECTED") return "Kith isn't connected any more. Ask a workspace admin to connect it again.";
  if (code === "INVALID_INPUT" && caught instanceof Error) return caught.message;
  return "Kith couldn't start the search from here.";
}

/** Kith's name as its wordmark sets it: capitals, heavy, spaced. */
function KithMark() {
  return <strong className="font-black uppercase tracking-[0.2em]">Kith</strong>;
}

export function BriefDrop({ startLink }: { startLink: string | null }) {
  const [state, setState] = useState<DropZoneState>("idle");
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [searchUrl, setSearchUrl] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  // "Brief sent to Kith" for a moment, then a loading screen, then the search in Kith.
  useEffect(() => {
    if (!searchUrl) return;
    const show = window.setTimeout(() => setOpening(true), 900);
    const leave = window.setTimeout(() => window.location.assign(searchUrl), 1_600);
    return () => { window.clearTimeout(show); window.clearTimeout(leave); };
  }, [searchUrl]);

  async function send(files: File[]) {
    const file = files[0];
    if (!file) return;
    const refused = refusal(file);
    setProblem(refused);
    if (refused) return;
    setName(file.name);
    setState("busy");
    try {
      const uploaded = await uploadFile(file, "JOB_DOCUMENT", "sourcing-brief");
      const { startKithSearchFromBrief: search } = await gql<{ startKithSearchFromBrief: { searchId: string; searchUrl: string } }>(START_FROM_BRIEF, {
        input: { uploadKey: uploaded.key, filename: uploaded.filename, mimeType: uploaded.mimeType },
      });
      setState("done");
      // Only an https address opens: Kith ATS gives Kith's own.
      if (search.searchUrl.startsWith("https://")) setSearchUrl(search.searchUrl);
    } catch (caught) {
      setState("idle");
      setProblem(`${failure(caught)}${startLink ? " You can start it in Kith instead." : ""}`);
    }
  }

  return (
    <Stack gap="sm" className={MARK} data-brief-drop={state}>
      <DropZone
        variant="feature"
        onFiles={send}
        accept={BRIEF_TYPES}
        state={state}
        label="Drop a brief to start a search"
        description="Spec, call notes or screenshots"
        dragLabel="Let go to send it to Kith"
        busyLabel="Kith is reading your brief"
        busyDescription={name}
        doneLabel="Brief sent to Kith"
        doneDescription="Opening the search in Kith"
        error={problem}
        footer={<>Sourcing powered by <KithMark /></>}
        footerHref={startLink ?? undefined}
      />
      {/* The fallback: Kith's own app, where a brief is written in a conversation. Shown when the drop failed. */}
      {problem && startLink ? <div><StartSearchButton link={startLink} /></div> : null}
      <ThinkingScreen open={opening} messages={["Opening Kith…"]} />
    </Stack>
  );
}

/** A job's search in Kith Sourcing. A job has one at most. */
interface Search {
  status: keyof typeof STANDS | null;
  /** Opens the search in Kith Sourcing. Null until Kith has sent it. */
  searchUrl: string | null;
  /** The same, with the message box ready. */
  replyUrl: string | null;
  /** What Kith is waiting to be told, if anything. */
  question: { text: string } | null;
}
interface JobSourcing {
  kithSearch: Search | null;
  tranches: { edges: unknown[] };
  /** People on the job by stage: the sourced ones are waiting for a Yes or No. */
  pipelineSummary: { stages: Array<{ stage: string; count: number }> } | null;
}

/** How far a search has got, in this app's words. */
const STANDS = {
  DRAFT: "Kith needs more of the brief before it starts.",
  SOURCING: "Kith is sourcing.",
  REVIEW: "People are waiting for your Yes or No.",
  PAUSED: "The search is paused.",
  COMPLETE: "The search is finished.",
};
const SEARCH = `status searchUrl replyUrl question { text }`;
// A tranche is one shortlist delivered to the job.
const JOB_SEARCH = `query JobSearch($id: ID!) { job(id: $id) { kithSearch { ${SEARCH} } tranches(first: 50) { edges { node { id } } } pipelineSummary { stages { stage count } } } }`;
const START = `mutation StartSearch($input: StartKithSearchInput!) { startKithSearch(input: $input) { outcome error kithSearch { ${SEARCH} } } }`;

function JobSearch({ jobId }: { jobId: string }) {
  const { data, reload } = useLoad(async () => (await gql<{ job: JobSourcing | null }>(JOB_SEARCH, { id: jobId })).job, [jobId]);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setProblem(null);
    try {
      const { startKithSearch: started } = await gql<{ startKithSearch: { outcome: "STARTED" | "FAILED" | "ALREADY_LINKED"; error: string | null } }>(START, { input: { jobId } });
      if (started.outcome === "FAILED") setProblem(started.error || "Kith could not start the search. Try again in a moment.");
    } catch (caught) {
      // KITH_SEARCH_EXISTS: someone started it a moment ago. Reading the job again shows theirs.
      if (!(caught instanceof ApiError && caught.code === "KITH_SEARCH_EXISTS")) setProblem(caught instanceof Error ? caught.message : "Kith could not start the search.");
    }
    await reload();
    setStarting(false);
  }

  if (!data) return null;
  const search = data.kithSearch;
  if (!search) return (
    <ConnectPrompt
      className={MARK}
      size="inline"
      tone={problem ? "warning" : "default"}
      eyebrow="Sourcing"
      // A job made here by hand. (A search started in Kith makes its own job: see the jobs screen.)
      title="Already have this job? Send it to Kith Sourcing."
      description="Kith reads the brief and delivers a shortlist here."
      note={problem ?? undefined}
      action={{ label: problem ? "Try again" : "Start a search", onClick: () => void start(), pending: starting }}
    />
  );

  const shortlists = data.tranches.edges.length;
  const toReview = (data.pipelineSummary?.stages ?? []).reduce((sum, entry) => sum + (entry.stage === "SOURCED" ? entry.count : 0), 0);
  // "17 to review · 1 question for you · 2 shortlists", each part left out when it is zero.
  const counts = [
    toReview ? `${toReview} to review` : null,
    search.question ? "1 question for you" : null,
    shortlists ? `${shortlists} ${shortlists === 1 ? "shortlist" : "shortlists"}` : null,
  ].filter(Boolean).join(" · ");
  // The search's own page in Kith Sourcing, where Kith ATS's "View in Kith Sourcing" goes (an https link, else none).
  const url = search.searchUrl?.startsWith("https://") ? search.searchUrl : undefined;
  return (
    // Kith's question as the message, or where the search stands; the whole block is one link into the search, in this tab.
    <FeaturePanel
      className={MARK}
      role="region"
      aria-label="Kith Sourcing search"
      data-kith-search={search.status ?? "NEW"}
      eyebrow={counts || undefined}
      footer={search.question ? <>Answer and review in <KithMark /></> : <>Review in <KithMark /></>}
      href={url}
      target="_self"
    >
      {search.question ? search.question.text : search.status ? STANDS[search.status] : "Kith is reading the brief."}
    </FeaturePanel>
  );
}
