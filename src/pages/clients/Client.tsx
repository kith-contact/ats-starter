// One company: its header and what can be done with it (create a job, create a
// pitch page, archive or restore), and a tab for each side of the relationship.
//
//   Overview   the company's details, to change      OverviewTab.tsx
//   Contacts   the people you work with there        ContactsTab.tsx
//   Jobs       the jobs you are filling for them     JobsTab.tsx
//   Pitches    pitch pages made for them             PitchesTab.tsx  (the "gtm" module, where Kith ATS has it on)
//
// Each tab has its own address (/clients/:companyId/contacts), so a tab can be
// linked to and Back works.
import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { Archive, ArchiveRestore, ExternalLink, Plus } from "lucide-react";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { ArchiveConfirmationDialog } from "@epicbagel/saas-kit/primitives/archive-confirmation-dialog";
import { BackBar } from "@epicbagel/saas-kit/primitives/back-bar";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { CountBadge } from "@epicbagel/saas-kit/primitives/count-badge";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageHeaderActions } from "@epicbagel/saas-kit/primitives/page-header-actions";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { PageTabs } from "@epicbagel/saas-kit/primitives/page-tabs";
import { Skeleton } from "@epicbagel/saas-kit/primitives/skeleton";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { useLoad } from "../../api";
import { CompanyLogo } from "../../CompanyLogo";
import { NewJobDialog } from "../Jobs";
import { ContactsTab } from "./ContactsTab";
import { clientBadge, loadClients, loadKithAts, sectorAndPlace, setCompanyArchived, type Client } from "./data";
import { JobsTab } from "./JobsTab";
import { OverviewTab } from "./OverviewTab";
import { PitchesTab } from "./PitchesTab";

type Tab = "overview" | "contacts" | "jobs" | "pitches";
const count = (value: number) => (value ? <CountBadge value={value} variant="secondary" /> : undefined);

/** What each tab is given. */
export interface ClientTabProps {
  client: Client;
  /** Reads the directory again after a change. */
  reload: () => Promise<void>;
  say: (problem: string | null) => void;
}

export function ClientPage() {
  const { companyId = "", tab } = useParams();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(loadClients, []);
  const kithAts = useLoad(loadKithAts, []);
  const [problem, setProblem] = useState<string | null>(null);
  const [creatingJob, setCreatingJob] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const client = data?.clients.find(company => company.id === companyId);
  const hasPitches = data?.hasPitches ?? false;
  const tabs: Tab[] = ["overview", "contacts", "jobs", ...(hasPitches ? ["pitches" as const] : [])];

  if (loading && !data) return <PageShell width="wide" padding="relaxed"><Skeleton preset="panel" radius="xl" /></PageShell>;
  if (error && !data) return <PageShell width="wide" padding="relaxed"><EmptyState variant="error" size="md" title="Could not load company" description={error} action={{ label: "Try again", onClick: () => void reload() }} /></PageShell>;
  if (!client) return <PageShell width="wide" padding="relaxed"><EmptyState variant="empty" size="md" title="Company not found" description="It may have been removed from this workspace." action={{ label: "Back to clients", onClick: () => navigate("/clients") }} /></PageShell>;
  if (!tab || !tabs.includes(tab as Tab)) return <Navigate to={`/clients/${client.id}/overview`} replace />;

  async function archive(archived: boolean) {
    setBusy(true);
    setProblem(null);
    try { await setCompanyArchived(companyId, archived); await reload(); }
    catch (caught) { setProblem(caught instanceof Error && caught.message ? caught.message : "Could not update company"); }
    finally { setBusy(false); setConfirming(false); }
  }
  const pitchLink = !client.isArchived && hasPitches && kithAts.data ? `${kithAts.data}/clients/pitches/new?company=${encodeURIComponent(client.id)}` : null;
  const tabProps: ClientTabProps = { client, reload, say: setProblem };

  return (
    <PageShell width="wide" padding="relaxed">
      <BackBar visibility="mobile" label="Clients" href="/clients" renderLink={({ href, className, children }) => <Link to={href} className={className}>{children}</Link>} />
      <PageHeader
        title={
          <Stack as="span" direction="horizontal" gap="sm" align="center" minWidth="zero" wrap>
            <CompanyLogo company={client} size="md" />
            {client.name}
            <Badge variant="outline">{clientBadge(client)}</Badge>
          </Stack>
        }
        description={sectorAndPlace(client)}
        spacing="none"
      >
        <PageHeaderActions actions={[
          ...(client.isArchived ? [] : [{ id: "job", label: "Create job", icon: <Plus />, variant: "default" as const, onSelect: () => setCreatingJob(true) }]),
          // A new pitch page is made in Kith ATS, which finds its candidates: an app like this is refused that (see PARITY.md).
          ...(pitchLink ? [{ id: "pitch", label: "Create pitch page in Kith ATS", icon: <ExternalLink />, variant: "outline" as const, onSelect: () => void window.open(pitchLink, "_blank", "noopener,noreferrer") }] : []),
          client.isArchived
            ? { id: "restore", label: busy ? "Restoring…" : "Restore", icon: <ArchiveRestore />, variant: "ghost" as const, disabled: busy, separatorBefore: true, onSelect: () => void archive(false) }
            : { id: "archive", label: busy ? "Archiving…" : "Archive", icon: <Archive />, variant: "ghost" as const, tone: "destructive" as const, disabled: busy, separatorBefore: true, onSelect: () => setConfirming(true) },
        ]} />
      </PageHeader>
      {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
      <PageTabs<Tab>
        ariaLabel="Client sections"
        layout="scroll"
        value={tab as Tab}
        onValueChange={next => navigate(`/clients/${client.id}/${next}`)}
        items={[
          { value: "overview", label: "Overview" },
          { value: "contacts", label: "Contacts", badge: count(client.contacts.length) },
          { value: "jobs", label: "Jobs", badge: count(client.jobs.length) },
          ...(hasPitches ? [{ value: "pitches" as const, label: "Pitches", badge: count(client.pitches.length) }] : []),
        ]}
      />
      {tab === "overview" ? <OverviewTab {...tabProps} />
        : tab === "contacts" ? <ContactsTab {...tabProps} />
        : tab === "jobs" ? <JobsTab {...tabProps} onCreateJob={client.isArchived ? undefined : () => setCreatingJob(true)} />
        : <PitchesTab {...tabProps} />}
      {creatingJob ? <NewJobDialog client={client} onClose={() => setCreatingJob(false)} onCreated={id => navigate(`/jobs/${id}`)} /> : null}
      <ArchiveConfirmationDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Archive company"
        itemName={client.name}
        descriptionSuffix={`? It will be hidden from your active clients and leads. Contacts, jobs${hasPitches ? " and pitch pages" : ""} will be kept. You can restore it from the Archived filter.`}
        loading={busy}
        onConfirm={() => void archive(true)}
      />
    </PageShell>
  );
}
