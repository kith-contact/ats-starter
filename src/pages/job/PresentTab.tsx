// A job's Present tab: what has been shown to the client. Two ways to show
// someone: one person's profile behind a link of its own (with a note, and the
// client's answer comes back here), or the "live shortlist", one link to
// everyone at the later stages, kept up to date. Kith ATS serves both pages;
// this app makes and manages the links. For an agency with the "clients" module.
import { useState } from "react";
import { Presentation } from "lucide-react";
import { CandidateQuote } from "@recruiteros/recruit-ui/recruit/candidate-quote";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Card } from "@epicbagel/saas-kit/primitives/card";
import { CopyButton } from "@epicbagel/saas-kit/primitives/copy-button";
import { DefinitionItem, DefinitionList } from "@epicbagel/saas-kit/primitives/definition-list";
import { DeleteConfirmationDialog } from "@epicbagel/saas-kit/primitives/delete-confirmation-dialog";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { ResourceCard, ResourceCardBody, ResourceCardFooter, ResourceCardHeader } from "@epicbagel/saas-kit/primitives/resource-card";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { Section } from "@epicbagel/saas-kit/primitives/section";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { SwitchField } from "@epicbagel/saas-kit/primitives/switch-field";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { allPages, gql, useLoad, type Connection } from "../../api";
import { loadPlaces, type Place } from "../../people/data";
import { ShareDialog } from "../../people/ShareDialog";
import { When } from "../../When";

interface Share {
  id: string; url: string | null; status: "ACTIVE" | "PAUSED" | "ARCHIVED" | "EXPIRED"; isAnonymised: boolean; clientNote: string | null; viewCount: number; lastViewedAt: string | null; createdAt: string;
  clientResponse: { response: string | null; question: string | null; respondedAt: string | null } | null;
  candidate: { id: string; name: string; currentTitle: string | null; currentCompany: string | null } | null;
}
/** The job's live shortlist. Null until someone makes it. */
interface Portal { id: string; url: string; version: string; isEnabled: boolean; isAnonymised: boolean; candidateCount: number | null }

const SHARES = `query JobShares($jobId: ID!, $after: String) {
  profileShares(filter: { jobId: $jobId }, first: 200, after: $after) {
    pageInfo { hasNextPage endCursor }
    edges { node { id url status isAnonymised clientNote viewCount lastViewedAt createdAt clientResponse { response question respondedAt } candidate { id name currentTitle currentCompany } } }
  }
}`;
const PORTAL_FIELDS = `id url version isEnabled isAnonymised candidateCount`;
const PORTAL = `query JobPortal($id: ID!) { job(id: $id) { id portal { ${PORTAL_FIELDS} } } }`;
const CONFIGURE = `mutation ConfigurePortal($input: ConfigureJobPortalInput!) { configureJobPortal(input: $input) { portal { ${PORTAL_FIELDS} } } }`;
const REPLACE = `mutation ReplacePortalLink($input: ReplaceJobPortalLinkInput!) { replaceJobPortalLink(input: $input) { portal { ${PORTAL_FIELDS} } } }`;
const SHARE_STEPS = {
  pause: `mutation PauseShare($input: PauseProfileShareInput!) { pauseProfileShare(input: $input) { profileShare { id status } } }`,
  resume: `mutation ResumeShare($input: ResumeProfileShareInput!) { resumeProfileShare(input: $input) { profileShare { id status } } }`,
  archive: `mutation ArchiveShare($input: ArchiveProfileShareInput!) { archiveProfileShare(input: $input) { profileShare { id status } } }`,
};
const setShare = (step: keyof typeof SHARE_STEPS, profileShareId: string) => gql(SHARE_STEPS[step], { input: { profileShareId } });

/** The stages whose people can be shown to a client. */
const SHAREABLE = ["SCREENED", "SHORTLISTED", "INTERVIEWING", "OFFERED", "HIRED"];
const statusOf = (share: Share) => (share.status === "ARCHIVED" ? "Archived" : share.status === "PAUSED" ? "Paused" : share.status === "EXPIRED" ? "Expired" : share.clientResponse?.respondedAt ? "Feedback received" : share.viewCount ? "Viewed" : "Shared");

export function PresentTab({ jobId }: { jobId: string }) {
  const shares = useLoad(() => allPages<Share>(async after => (await gql<{ profileShares: Connection<Share> }>(SHARES, { jobId, after })).profileShares), [jobId]);
  const people = useLoad(() => loadPlaces(jobId, { filter: { stages: SHAREABLE }, orderBy: "HIGHEST_SCORE" }), [jobId]);
  const [picked, setPicked] = useState("");
  const [sharing, setSharing] = useState<Place | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function change(what: string, save: () => Promise<unknown>) {
    setProblem(null);
    try { await save(); } catch (caught) { setProblem(`${what} ${caught instanceof Error ? caught.message : ""}`); }
    await shares.reload();
  }

  return (
    <Stack gap="md">
      {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Card padding="lg">
          <Section title="Candidate profile" description="Share one candidate's profile with your client and collect their feedback.">
            <Stack direction="horizontal" gap="sm" wrap>
              <NativeSelect aria-label="Choose a candidate" value={picked} onChange={event => setPicked(event.target.value)} options={[{ value: "", label: people.loading ? "Loading…" : "Choose a candidate" }, ...(people.data ?? []).map(place => ({ value: place.id, label: place.candidate.name }))]} />
              <Button size="sm" disabled={!picked} onClick={() => setSharing(people.data?.find(place => place.id === picked) ?? null)}>Share candidate</Button>
            </Stack>
          </Section>
        </Card>
        <LiveShortlist jobId={jobId} ready={people.data?.length ?? 0} say={setProblem} />
      </div>
      <ResourceList<Share>
        title="Present"
        showTitle={false}
        variant="flush"
        data={shares.data}
        loading={shares.loading && !shares.data}
        error={shares.error ? new Error(shares.error) : null}
        refetch={() => void shares.reload()}
        filterSchema={[]}
        filters={{}}
        onFiltersChange={() => {}}
        showFilters={false}
        showViewToggle={false}
        hideControlsWhenEmpty
        searchPlaceholder="Search shared candidates…"
        searchPredicate={(share, query) => [share.candidate?.name, share.candidate?.currentTitle, share.candidate?.currentCompany].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase())}
        renderItem={share => (
          <ResourceCard key={share.id} tone={share.status === "ARCHIVED" ? "muted" : "default"}>
            <ResourceCardHeader title={share.candidate?.name ?? "A candidate"} subtitle={[share.candidate?.currentTitle, share.candidate?.currentCompany].filter(Boolean).join(" · ") || undefined} meta={<Badge variant="outline">{statusOf(share)}</Badge>} />
            <ResourceCardBody>
              <Stack gap="sm">
                {share.clientNote ? <CandidateQuote attribution="client note">{share.clientNote}</CandidateQuote> : null}
                <DefinitionList variant="divided">
                  <DefinitionItem label="Profile">{share.isAnonymised ? "Blind" : "Named"}</DefinitionItem>
                  <DefinitionItem label="Created"><When value={share.createdAt} /></DefinitionItem>
                  <DefinitionItem label="Viewed">{share.lastViewedAt ? <><When value={share.lastViewedAt} /> · {share.viewCount} {share.viewCount === 1 ? "view" : "views"}</> : "Not yet"}</DefinitionItem>
                  {share.clientResponse?.respondedAt ? <DefinitionItem label="Client response">{[share.clientResponse.response?.toLowerCase().replace(/_/g, " "), share.clientResponse.question].filter(Boolean).join(": ") || "Answered"}</DefinitionItem> : null}
                </DefinitionList>
              </Stack>
            </ResourceCardBody>
            <ResourceCardFooter align="start" wrap>
              {share.status === "ACTIVE" && share.url ? <><Button asChild size="sm" variant="outline"><Anchor href={share.url} target="_blank" rel="noreferrer">Open</Anchor></Button><CopyButton size="sm" variant="outline" text={share.url} label="Copy link" copiedLabel="Link copied" /></> : null}
              {share.status === "ACTIVE" ? <Button size="sm" variant="ghost" onClick={() => void change("Could not pause this share.", () => setShare("pause", share.id))}>Pause</Button> : null}
              {share.status === "PAUSED" ? <Button size="sm" variant="ghost" onClick={() => void change("Could not resume this share.", () => setShare("resume", share.id))}>Resume</Button> : null}
              {share.status === "ARCHIVED" ? null : <Button size="sm" variant="ghost" onClick={() => void change("Could not archive this share.", () => setShare("archive", share.id))}>Archive</Button>}
            </ResourceCardFooter>
          </ResourceCard>
        )}
        renderEmpty={() => shares.data?.length
          ? <EmptyState variant="search" size="md" icon={Presentation} title="No presented candidates match this view" description="Clear the search to see every candidate you've presented." />
          : <EmptyState variant="empty" size="md" icon={Presentation} title="No candidates presented yet" description="Choose a candidate above, or use Share profile on a person." />}
      />
      {sharing ? <ShareDialog person={sharing.candidate} jobId={jobId} reason={sharing.decision === "YES" ? sharing.decisionReason ?? undefined : undefined} onShared={() => void shares.reload()} onClose={() => { setSharing(null); void shares.reload(); }} /> : null}
    </Stack>
  );
}

/** One link to everyone at the later stages of the job: made once, then paused, resumed, set blind, or replaced by a new link. */
function LiveShortlist({ jobId, ready, say }: { jobId: string; ready: number; say: (problem: string | null) => void }) {
  const read = useLoad(async () => (await gql<{ job: { portal: Portal | null } | null }>(PORTAL, { id: jobId })).job?.portal ?? null, [jobId]);
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const portal = read.data;

  async function save(query: string, input: Record<string, unknown>) {
    setBusy(true);
    say(null);
    try { const answer = await gql<Record<string, { portal: Portal }>>(query, { input: { jobId, ...input } }); read.setData(Object.values(answer)[0].portal); }
    catch { say("Could not save the shortlist."); void read.reload(); }
    finally { setBusy(false); setReplacing(false); }
  }
  const configure = (changes: Record<string, unknown>) => save(CONFIGURE, { ...(portal ? { expectedVersion: portal.version } : {}), ...changes });

  return (
    <Card padding="lg">
      <Section title="Live shortlist" description="Give your client one link to your screened candidates, kept up to date. Anyone with the link can view it.">
        {read.error ? <Stack gap="sm"><Text size="sm" tone="destructive">Live shortlist could not be loaded.</Text><Button size="sm" variant="outline" onClick={() => void read.reload()}>Retry loading</Button></Stack>
          : !portal ? (
            <Stack direction="horizontal" gap="sm" align="center" wrap>
              <Button size="sm" disabled={busy || read.loading} onClick={() => void configure({})}>{busy ? "Preparing…" : "Share shortlist"}</Button>
              <Text size="sm" tone="muted">{ready} {ready === 1 ? "candidate" : "candidates"} ready to share</Text>
            </Stack>
          ) : (
            <Stack gap="sm">
              <Input readOnly aria-label="Live shortlist link" value={portal.url} />
              <Text size="sm" tone="muted">{portal.isEnabled ? `${portal.candidateCount ?? 0} ${portal.candidateCount === 1 ? "candidate" : "candidates"} shared · Live` : "Paused — clients cannot open this shortlist"}</Text>
              <SwitchField id="portal-blind" variant="inline" label="Blind profiles" description="Hide names, photos and employers." checked={portal.isAnonymised} disabled={busy} onCheckedChange={isAnonymised => void configure({ isAnonymised })} />
              <Stack direction="horizontal" gap="sm" wrap>
                <CopyButton size="sm" text={portal.url} label="Copy link" copiedLabel="Copied" />
                <Button asChild size="sm" variant="outline"><Anchor href={portal.url} target="_blank" rel="noreferrer">Preview</Anchor></Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void configure({ isEnabled: !portal.isEnabled })}>{portal.isEnabled ? "Pause" : "Resume"}</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setReplacing(true)}>Replace link</Button>
              </Stack>
            </Stack>
          )}
      </Section>
      <DeleteConfirmationDialog open={replacing} onOpenChange={setReplacing} title="Replace the shortlist link?" description="The old link will stop working. Send the new link to anyone who needs access." descriptionSuffix={null}
        confirmText="Replace link" loadingText="Replacing…" loading={busy} closeOnConfirm={false} onConfirm={() => void save(REPLACE, {})} />
    </Card>
  );
}
