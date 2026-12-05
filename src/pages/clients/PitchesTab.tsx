// A client's Pitches tab: the pitch pages made for them. A pitch page is a
// role the company is hiring for and a shortlist for it, behind a link that
// Kith ATS serves. From here a page is edited (PitchEdit.tsx), previewed, its
// link copied, marked sent, revoked, or turned into a live job once it is won.
//
// A NEW page is made in Kith ATS, which finds its candidates: an app like this
// is refused that. The button is in the client's header (Client.tsx).
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Presentation } from "lucide-react";
import { formatDate } from "@epicbagel/saas-kit/lib/date-utils";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { CopyButton } from "@epicbagel/saas-kit/primitives/copy-button";
import { DefinitionItem, DefinitionList } from "@epicbagel/saas-kit/primitives/definition-list";
import { DeleteConfirmationDialog } from "@epicbagel/saas-kit/primitives/delete-confirmation-dialog";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { ResourceCard, ResourceCardBody, ResourceCardFooter, ResourceCardHeader } from "@epicbagel/saas-kit/primitives/resource-card";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { When } from "../../When";
import type { ClientTabProps } from "./Client";
import { convertPitch, markPitchSent, PITCH_STATES, revokePitch, type Pitch } from "./data";

const CHIPS = [
  { id: "all", label: "All", filters: {} },
  { id: "ready", label: "Ready to send", filters: { status: "READY" } },
  { id: "sent", label: "Sent", filters: { status: "SENT" } },
  { id: "opened", label: "Opened", filters: { status: "VIEWED" } },
];
const titleOf = (pitch: Pitch) => pitch.role?.title?.trim() || "Untitled pitch";
/** A page whose link works: not still being prepared, revoked or expired. */
const usable = (pitch: Pitch) => !["BUILDING", "REVOKED", "EXPIRED"].includes(pitch.status);

export function PitchesTab({ client, reload, say }: ClientTabProps) {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [confirming, setConfirming] = useState<{ pitch: Pitch; step: "convert" | "revoke" } | null>(null);
  const [busy, setBusy] = useState(false);

  /** Runs a change to a pitch page, then reads the directory again. */
  async function change(save: () => Promise<unknown>) {
    setBusy(true);
    say(null);
    try { const answer = await save(); await reload(); return answer; }
    catch (caught) { say(caught instanceof Error && caught.message ? caught.message : "Could not update pitch"); }
    finally { setBusy(false); setConfirming(null); }
  }

  return (
    <>
      <ResourceList<Pitch>
        title="Pitches"
        showTitle={false}
        variant="flush"
        data={client.pitches}
        loading={false}
        error={null}
        refetch={() => void reload()}
        showFilters
        filterSchema={[{ id: "status", field: "status", label: "Status", type: "enum", options: Object.entries(PITCH_STATES).map(([value, label]) => ({ value, label })) }]}
        filters={filters}
        onFiltersChange={setFilters}
        quickFilters={CHIPS}
        quickFiltersAppearance="underline"
        showViewToggle={false}
        hideControlsWhenEmpty
        searchPlaceholder="Search pitches…"
        searchPredicate={(pitch, query) => titleOf(pitch).toLowerCase().includes(query.trim().toLowerCase())}
        renderItem={pitch => (
          <ResourceCard key={pitch.id}>
            <ResourceCardHeader title={titleOf(pitch)} meta={<Badge variant="outline">{PITCH_STATES[pitch.status]}</Badge>} />
            <ResourceCardBody>
              <DefinitionList variant="divided">
                <DefinitionItem label="Candidates">{pitch.candidateCount}</DefinitionItem>
                <DefinitionItem label="Opens">{pitch.viewCount}</DefinitionItem>
                {pitch.sentAt ? <DefinitionItem label="Marked sent"><When value={pitch.sentAt} /></DefinitionItem> : null}
                {pitch.expiresAt ? <DefinitionItem label="Expires">{formatDate(pitch.expiresAt)}</DefinitionItem> : null}
              </DefinitionList>
            </ResourceCardBody>
            <ResourceCardFooter align="start" wrap>
              <Button asChild size="sm" variant="outline"><Link to={`/clients/pitches/${pitch.id}/edit`}>Edit</Link></Button>
              {usable(pitch) && pitch.url ? (
                <>
                  <Button asChild size="sm" variant="ghost"><Anchor href={pitch.url} target="_blank" rel="noreferrer">Preview</Anchor></Button>
                  <CopyButton size="sm" variant="outline" text={pitch.url} label="Copy link" copiedLabel="Copied" />
                </>
              ) : null}
              {usable(pitch) && !pitch.sentAt && !pitch.job ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void change(() => markPitchSent(pitch.id))}>Mark sent</Button> : null}
              {pitch.job ? <Button asChild size="sm" variant="outline"><Link to={`/jobs/${pitch.job.id}`}>Open job</Link></Button>
                : usable(pitch) && !client.isArchived ? <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirming({ pitch, step: "convert" })}>Mark won</Button> : null}
              {pitch.status === "REVOKED" || pitch.status === "EXPIRED" ? null : <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirming({ pitch, step: "revoke" })}>Revoke link</Button>}
            </ResourceCardFooter>
          </ResourceCard>
        )}
        renderEmpty={() => client.pitches.length
          ? <EmptyState variant="search" size="md" icon={Presentation} title="No pitches match this view" description="Try another filter or search." />
          : <EmptyState variant="empty" size="md" icon={Presentation} title="No pitches yet" description="Create a pitch page to introduce candidates for a new opportunity." />}
      />
      {confirming?.step === "convert" ? (
        <DeleteConfirmationDialog open onOpenChange={open => { if (!open) setConfirming(null); }} title="Turn this pitch into a live job?" description="The company becomes a client and the shortlist moves into a live job." descriptionSuffix={null}
          confirmText="Create job" confirmVariant="default" loadingText="Saving…" loading={busy} closeOnConfirm={false}
          onConfirm={() => void change(() => convertPitch(confirming.pitch.id)).then(jobId => { if (typeof jobId === "string") navigate(`/jobs/${jobId}`); })} />
      ) : confirming ? (
        <DeleteConfirmationDialog open onOpenChange={open => { if (!open) setConfirming(null); }} title="Revoke this pitch link?" description="Anyone with this link will lose access to the pitch page." descriptionSuffix={null}
          confirmText="Revoke link" loadingText="Saving…" loading={busy} closeOnConfirm={false} onConfirm={() => void change(() => revokePitch(confirming.pitch.id))} />
      ) : null}
    </>
  );
}
