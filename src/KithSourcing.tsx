// Kith Sourcing: where the people come from. A search starts in Kith: you tell
// Kith who you need (a brief, written in a conversation with it), Kith creates
// the job in Kith ATS by itself, and each shortlist lands on that job. So the
// jobs screen leads with "Start a search with Kith Sourcing", which opens Kith
// in a new tab, and reads the jobs again when you come back.
//
// Everything about it is in this file:
//   KithSourcing        what the jobs screen and a job show (src/pages/Jobs.tsx, src/pages/Job.tsx)
//   StartSearchButton   the jobs screen's header button, once connected (useStartSearchLink says when)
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
// send a job that already exists to Kith (`startKithSearch`) and read a job's
// search (`Job.kithSearch`). It cannot write a brief in Kith for you: that is
// the conversation in Kith's own app.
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
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { ConnectPrompt } from "@epicbagel/saas-kit/primitives/connect-prompt";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useCopyToClipboard } from "@epicbagel/saas-kit/hooks/use-copy-to-clipboard";
import { useDismissed } from "@epicbagel/saas-kit/hooks/use-dismissed";
import { ApiError, gql, useLoad } from "./api";
import { hasModule } from "./config";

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
  return { ...kithIntegration, link: session.kithAts ? connectLink(session.kithAts) : null, startLink: session.kithSourcing?.startsWith("https://") ? session.kithSourcing : null };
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
  /** Keeps the prompt small on a blank slate that already has a large call-out above it. */
  compact?: boolean;
  /** On a job's screen, the job: once connected, its search is started and shown here. */
  jobId?: string;
}

/** What happens when a search is started in Kith, in one line. */
const START_LINE = "Tell Kith who you need. The job appears here and each shortlist lands on it.";

/** Kith's address for starting a search, once Kith Sourcing is connected. Null until then, and while it is being read. */
export function useStartSearchLink() {
  const connection = useConnection();
  return connection?.status === "CONNECTED" && connection.isConfigured ? connection.startLink : null;
}

/** The jobs screen's header button: it opens Kith, where the brief is written. `link` is `useStartSearchLink()`'s. */
export function StartSearchButton({ link }: { link: string }) {
  return <Button asChild size="sm" title={START_LINE}><Anchor href={link} target="_blank" rel="noreferrer" data-start-search><ExternalLink />Start a search with Kith Sourcing</Anchor></Button>;
}

export function KithSourcing({ blank, compact = false, jobId }: Props) {
  const connection = useConnection();
  const [dismissed, dismiss] = useDismissed(DISMISSED);
  const { copied, copy } = useCopyToClipboard();
  // Nothing while it loads, if it could not be read, or where Kith ATS has no Kith Sourcing to offer.
  if (!connection?.isConfigured) return null;
  const { status, link, viewerCanManage: admin } = connection;

  // Connected. On a job: its search. On the jobs screen: the way to start one in Kith, which "Not now" does not hide.
  if (status === "CONNECTED") {
    if (jobId) return <JobSearch jobId={jobId} />;
    if (!connection.startLink) return null;
    return (
      <ConnectPrompt
        className={MARK}
        size={blank && !compact ? "feature" : "inline"}
        eyebrow="Sourcing"
        title="Start a search with Kith Sourcing"
        description={START_LINE}
        note="It opens Kith in a new tab. Come back here when you have written the brief."
        action={{ label: "Start a search in Kith", href: connection.startLink, target: "_blank" }}
      />
    );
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
    <ConnectPrompt
      className={MARK}
      size={blank && !compact ? "feature" : "inline"}
      eyebrow="Sourcing"
      title="Connect Kith Sourcing, then start your searches in Kith."
      description={admin
        ? "Connect once with your Kith account. Then tell Kith who you need: the job appears here and each shortlist lands on it."
        : "Once it's connected, anyone can start a search in Kith: the job appears here and each shortlist lands on it."}
      note={admin ? "It opens Kith ATS. Press Connect there and it brings you back." : "A workspace admin connects it once. Send them the link."}
      action={admin ? { label: "Connect Kith Sourcing", href: link } : undefined}
      // An admin's second button is "Not now". A member's is the link to pass on, so theirs is the close button.
      secondaryAction={admin ? { label: "Not now", onClick: dismiss } : { label: copied ? "Link copied" : "Copy link for your admin", onClick: () => void copy(link) }}
      onDismiss={admin ? undefined : dismiss}
      dismissLabel="Not now"
    />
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
interface JobSourcing { kithSearch: Search | null; tranches: { edges: unknown[] } }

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
const JOB_SEARCH = `query JobSearch($id: ID!) { job(id: $id) { kithSearch { ${SEARCH} } tranches(first: 50) { edges { node { id } } } } }`;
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
  const stands = search.question ? `Kith asks: ${search.question.text}` : search.status ? STANDS[search.status] : "Kith is reading the brief.";
  const url = (search.question && search.replyUrl) || search.searchUrl;
  return (
    <Stack direction="horizontal" gap="sm" align="center" wrap data-kith-search={search.status ?? "NEW"}>
      <Badge variant="outline" size="compact" shrink={false}>Kith Sourcing</Badge>
      <Text size="sm" tone="muted">{stands}{shortlists ? ` ${shortlists} ${shortlists === 1 ? "shortlist" : "shortlists"} delivered.` : ""}</Text>
      {/* Kith's own address for the search. Anything that is not an https link is left out. */}
      {url?.startsWith("https://") ? <Anchor variant="text" underline href={url} target="_blank" rel="noreferrer">{search.question ? "Answer in Kith Sourcing" : "View in Kith Sourcing"}</Anchor> : null}
    </Stack>
  );
}
