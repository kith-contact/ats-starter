// Calls: the inbox of call transcripts Kith ATS could not match to a person,
// each to attach to someone (one of its guesses, a search, or someone new) or
// dismiss; and, under "Matched", the calls already attached, to find again,
// add another person to, or check against the open jobs.
//
// Calls arrive from a call-notes service connected in Kith ATS. This app
// cannot connect one: the first-run screen sends the recruiter there.
import { useEffect, useMemo, useState } from "react";
import { PhoneCall } from "lucide-react";
import { CallReconcileCard } from "@recruiteros/recruit-ui/recruit/call-reconcile-card";
import { CandidateGradeBadge } from "@recruiteros/recruit-ui/recruit/candidate-grade";
import { CandidateRoleMatchSummary } from "@recruiteros/recruit-ui/recruit/candidate-role-matches";
import { MatchedCallCard } from "@recruiteros/recruit-ui/recruit/matched-call-card";
import type { FilterDefinition } from "@epicbagel/saas-kit/lib/filter-types";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { ChipTabs } from "@epicbagel/saas-kit/primitives/chip-tabs";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { FeatureEmptyState } from "@epicbagel/saas-kit/primitives/feature-empty-state";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { useNavigate } from "react-router";
import { useLoad } from "../../api";
import { gradeBadge } from "../../grades";
import { loadCall, startRoleCheck, type Person } from "../../people/data";
import { PersonDialog } from "../../people/PersonDialog";
import { When } from "../../When";
import { loadKithAts } from "../clients/data";
import { attachCall, attachCallToNew, dismissCall, linkCall, loadMatched, loadUnmatched, loadUnmatchedTranscript, searchPeople, type CallPerson, type CallsFilter, type MatchedCall, type UnmatchedCall } from "./data";

type View = "inbox" | "matched";
const SOURCES = [["granola", "Granola"], ["fathom", "Fathom"], ["fireflies", "Fireflies"], ["otter", "Otter"], ["zoom", "Zoom"], ["generic", "Other / custom"]];
const sourceName = (source: string | null) => SOURCES.find(([value]) => value === source)?.[1] ?? source ?? undefined;
const people = (list: { name: string | null; email: string | null }[]) => list.map(person => ({ name: person.name ?? person.email ?? "Unknown", email: person.email ?? undefined }));
/** A person from a call, as the person view takes them while it reads the rest. */
const asPerson = (person: CallPerson): Person => ({ ...person, email: null, phone: null, bannerUrl: null, isEmailVerified: false, favouritedAt: null, employments: { edges: [] } });

const schema = (view: View): FilterDefinition[] => [
  { id: "sources", field: "sources", label: "Source", type: "multiselect", options: SOURCES.map(([value, label]) => ({ value, label })) },
  ...(view === "inbox" ? [{ id: "match", field: "match", label: "Suggested person", type: "boolean" as const, booleanMode: "tri-state" as const, trueLabel: "Possible match", falseLabel: "No match" }] : []),
];

function useSettled<T>(value: T, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return settled;
}

export function CallsPage() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>("inbox");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState<Person | null>(null);
  const sought = useSettled(search);
  const asked = useMemo(() => JSON.stringify({ view, filter: { search: sought.trim() || undefined, sources: filters.sources?.length ? filters.sources : undefined, hasSuggestedCandidates: view === "inbox" && typeof filters.match === "boolean" ? filters.match : undefined } satisfies CallsFilter }), [view, sought, filters]);
  const read = useLoad(async () => {
    const { view: which, filter } = JSON.parse(asked) as { view: View; filter: CallsFilter };
    return which === "inbox" ? { asked, ...(await loadUnmatched(filter)), matched: [] as MatchedCall[] } : { asked, calls: [] as UnmatchedCall[], arrived: true, matched: await loadMatched(filter) };
  }, [asked]);
  const kithAts = useLoad(loadKithAts, []);
  const data = read.data?.asked === asked ? read.data : undefined;
  const narrowed = !!search.trim() || !!filters.sources?.length || typeof filters.match === "boolean";

  /** Runs a change to a call, then reads the list again. */
  async function change(what: string, save: () => Promise<unknown>) {
    setProblem(null);
    try { await save(); } catch (caught) { setProblem(`${what} ${caught instanceof Error ? caught.message : ""}`); }
    await read.reload();
  }

  const list = {
    showTitle: false, variant: "flush" as const, loading: !data && !read.error, error: read.error ? new Error(read.error) : null, refetch: () => void read.reload(),
    enableServerSearch: true, searchTerm: search, onSearchChange: setSearch, showFilters: true, filterSchema: schema(view), filters, onFiltersChange: setFilters, showViewToggle: false,
  };
  // Nothing has ever arrived: say how calls get here. Connecting is done in Kith ATS.
  if (view === "inbox" && data && !data.arrived && !narrowed) return (
    <PageShell width="wide" padding="relaxed">
      <FeatureEmptyState
        eyebrow="Bring conversations into the database"
        title="Let every useful call update the right person"
        description="Connect your call-notes tool. Kith ATS suggests who each transcript belongs to; you confirm before it joins the shared record."
        actions={kithAts.data ? <Button asChild><Anchor href={`${kithAts.data}/integrations?category=call-notes`} target="_blank" rel="noreferrer">Connect call notes in Kith ATS</Anchor></Button> : undefined}
        note="Each recruiter connects their own Granola or Fathom account in Kith ATS. Calls show up here within the hour."
      />
    </PageShell>
  );

  return (
    <PageShell width="wide" padding="relaxed">
      <PageHeader title="Calls" description="Synced call transcripts. Attach the ones we couldn't confidently match to the right person, or switch to Matched to find where you've already attached one." />
      <ChipTabs label="Which calls" items={[{ id: "inbox", label: "To match" }, { id: "matched", label: "Matched" }]} value={view} onChange={next => { setView(next as View); setFilters({}); }} />
      {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
      {view === "inbox" ? (
        <ResourceList<UnmatchedCall>
          {...list}
          title="Calls to match"
          data={data?.calls}
          searchPlaceholder="Search calls by title or participant"
          renderItem={call => (
            <CallReconcileCard<CallPerson>
              key={call.id}
              className="call-card" // tools/check.mjs waits for it
              title={call.title ?? undefined}
              source={sourceName(call.source)}
              summary={call.summary ?? call.preview ?? undefined}
              timestamp={call.heldAt ? <When value={call.heldAt} /> : undefined}
              participants={people(call.participants)}
              loadTranscript={() => loadUnmatchedTranscript(call.id)}
              owner={{ label: call.isOwnedByViewer ? "You" : call.owner?.name ?? "A teammate", isViewer: call.isOwnedByViewer }}
              guesses={call.suggestedCandidates}
              suggestedPerson={call.suggestedPerson}
              searchPeople={query => searchPeople(query)}
              onAttach={person => void change("The call was not attached.", () => attachCall(call.id, person.id))}
              onCreateAttach={person => void change("The call was not attached.", () => attachCallToNew(call.id, person.name, person.email))}
              onDismiss={() => void change("The call was not dismissed.", () => dismissCall(call.id))}
              renderPreview={(person, close) => <PersonDialog candidate={asPerson(person)} onChanged={() => {}} onClose={close} />}
              labels={{ heading: "Attach this call to someone in your rolodex", searchPlaceholder: name => (name ? `Already in your rolodex? Search for ${name}` : "Already in your rolodex? Search by name") }}
            />
          )}
          renderEmpty={() => narrowed
            ? <EmptyState variant="search" size="md" icon={PhoneCall} title="No matching calls" description="Try clearing the filters or search." />
            : <EmptyState variant="success" size="md" icon={PhoneCall} title="Nothing to reconcile" description="Transcripts we can't confidently match to a person will show up here for a quick decision." />}
        />
      ) : (
        <ResourceList<MatchedCall>
          {...list}
          title="Matched calls"
          data={data?.matched}
          searchPlaceholder="Search matched calls by title or content"
          renderItem={call => <Matched key={call.id} call={call} onOpenPerson={person => setOpen(asPerson({ ...person, currentTitle: null, currentCompany: null, location: null, photoUrl: null, linkedinUrl: null }))} onLink={person => change("The person was not added to the call.", () => linkCall(call.id, person.id))} onOpenJob={jobId => navigate(`/jobs/${jobId}/calls`)} />}
          renderEmpty={() => narrowed
            ? <EmptyState variant="search" size="md" icon={PhoneCall} title="No matching calls" description="Try clearing the filters or search." />
            : <EmptyState variant="empty" size="md" icon={PhoneCall} title="No matched calls yet" description="Once you attach a call to a person, it shows up here so you can find it again." />}
        />
      )}
      {open ? <PersonDialog candidate={open} onChanged={() => void read.reload()} onClose={() => setOpen(null)} /> : null}
    </PageShell>
  );
}

/** A call already attached to someone: who, what was said, and a check of it against the open jobs. */
function Matched({ call, onOpenPerson, onLink, onOpenJob }: { call: MatchedCall; onOpenPerson: (person: { id: string; name: string }) => void; onLink: (person: CallPerson) => Promise<void>; onOpenJob: (jobId: string) => void }) {
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof loadCall>>>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const check = detail?.roleCheck;
  // A check takes a little while: read the call again until it has an answer.
  useEffect(() => {
    if (check?.status !== "PENDING") return;
    const timer = setInterval(() => void loadCall(call.id).then(setDetail, () => null), 3000);
    return () => clearInterval(timer);
  }, [check?.status, call.id]);
  async function transcript() {
    const read = await loadCall(call.id);
    setDetail(read);
    return read ? { content: read.transcript ?? "", segments: read.segments?.map(segment => ({ speaker: segment.speaker ?? "Speaker", text: segment.text })) ?? null } : null;
  }
  async function generate(force: boolean) {
    setBusy(true);
    setFailed(null);
    try { await startRoleCheck(call.id, force); setDetail(await loadCall(call.id)); }
    catch { setFailed("Could not generate insights"); }
    finally { setBusy(false); }
  }
  return (
    <MatchedCallCard<CallPerson | { id: string; name: string }>
      className="call-card"
      title={call.title ?? undefined}
      people={call.links.edges.map(edge => edge.node.candidate)}
      onOpenPerson={onOpenPerson}
      source={sourceName(call.source)}
      timestamp={call.heldAt ? <When value={call.heldAt} /> : undefined}
      summary={call.summary ?? call.preview ?? undefined}
      loadTranscript={transcript}
      linkPerson={{ searchPeople: query => searchPeople(query), onLink: person => onLink(person as CallPerson) }}
      insights={{ status: check?.status === "COMPLETED" ? "ready" : check?.status === "FAILED" ? "failed" : "idle", generating: busy || check?.status === "PENDING", error: failed ?? (check?.status === "FAILED" ? "Insights did not finish generating" : null), onGenerate: force => void generate(force) }}
      roleMatches={check?.status === "COMPLETED" && check.matches.length ? (
        <CandidateRoleMatchSummary matches={check.matches.map(match => ({ id: match.job.id, title: match.job.title, grade: <CandidateGradeBadge {...gradeBadge(match.grade)} showLabel={false} size="micro-compact" /> }))} onOpen={onOpenJob} />
      ) : undefined}
      labels={{ searchPlaceholder: "Search the rolodex…" }}
    />
  );
}
