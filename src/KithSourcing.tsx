// "Connect Kith Sourcing": the prompt for a workspace that has jobs and nobody
// finding people for them, and, once connected, the one sourcing control on a
// job. Kith Sourcing reads a job's brief, finds people and delivers them to
// the job in shortlists.
//
// Everything about it is in this file:
//   KithSourcing    what the two screens show (src/pages/Jobs.tsx and src/pages/Job.tsx)
//   JobSearch       on a job, once connected: "Start a search", then how the search stands
//   connectLink     the address "Connect Kith Sourcing" opens
//
// Connecting is a link to Kith ATS, not a button that connects from here, and
// that is on purpose. Kith ATS refuses an app like this one the calls that
// start, finish, check or end the connection: the app's code is yours to
// change, and code that could connect could point a workspace at somebody
// else's Kith account. So a workspace admin presses Connect once in Kith ATS,
// which then offers the way back here. Do not try to connect from this app.
//
// What this app may do: read how the connection stands (`kithIntegration`),
// start a job's search (`startKithSearch`) and read it (`Job.kithSearch`).
//
// It is yours to restyle or delete. To take it out, delete this file, the
// lines that import from it in src/pages/Jobs.tsx and src/pages/Job.tsx, and
// `kithSourcing` in tools/check.mjs. "Not now" is remembered in this browser
// only (localStorage). The link holds nothing secret and no return address.
import { useEffect, useState } from "react";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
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
    fetch("/api/session").then(response => response.json() as Promise<{ kithAts?: string }>),
  ]);
  return { ...kithIntegration, link: session.kithAts ? connectLink(session.kithAts) : null };
}

/** How the connection stands. Read on load, and again whenever the person comes back to this page (from Kith ATS, say). */
function useConnection() {
  const { data, reload } = useLoad(loadConnection, []);
  useEffect(() => {
    const read = () => { if (document.visibilityState === "visible") void reload(); };
    const events = ["focus", "pageshow", "visibilitychange"];
    events.forEach(event => window.addEventListener(event, read));
    return () => events.forEach(event => window.removeEventListener(event, read));
  }, [reload]);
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

export function KithSourcing({ blank, compact = false, jobId }: Props) {
  const connection = useConnection();
  const [dismissed, dismiss] = useDismissed(DISMISSED);
  const { copied, copy } = useCopyToClipboard();
  // Nothing while it loads, if it could not be read, or where Kith ATS has no Kith Sourcing to offer.
  if (!connection?.isConfigured) return null;
  const { status, link, viewerCanManage: admin } = connection;

  if (status === "CONNECTED") return jobId ? <JobSearch jobId={jobId} /> : null;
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
      title="Your jobs are here. Kith Sourcing finds the people."
      description={admin
        ? "Connect once with your Kith account. Then start a search from any job, and each shortlist lands on it."
        : "Kith reads a job's brief and delivers a shortlist onto it. Once it's connected, anyone can start a search from a job."}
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
      title="Source this job with Kith Sourcing"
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
