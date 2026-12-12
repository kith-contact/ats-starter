// Clients: every company you work for (a client) or hope to (a lead), each a
// card with its contacts, open jobs, pitch pages and when something last
// happened. The chips and the funnel narrow the list; "Add company" adds one.
// A card opens the company (Client.tsx).
//
// The screen is for an agency with the "clients" module (kith.config.json):
// src/App.tsx leaves it out of the menu otherwise.
import { useState } from "react";
import { useNavigate } from "react-router";
import { Building2, Plus } from "lucide-react";
import { JobSummaryCard } from "@recruiteros/recruit-ui/recruit/job-summary-card";
import type { FilterDefinition } from "@epicbagel/saas-kit/lib/filter-types";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { useLoad } from "../../api";
import { CompanyLogo } from "../../CompanyLogo";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { When } from "../../When";
import { CompanyFieldset, NEW_COMPANY } from "./CompanyForm";
import { addCompany, clientBadge, lastActivity, loadClients, PITCH_STATES, PURSUITS, RELATIONSHIPS, sectorAndPlace, type Client } from "./data";

type Filters = Record<string, any>;
const options = (words: Record<string, string>) => Object.entries(words).map(([value, label]) => ({ value, label }));

// ─── THE CHIPS AND THE FILTERS ──────────────────────────────────────────────
const CHIPS = [
  { id: "all", label: "All", filters: {} },
  { id: "clients", label: "Clients", filters: { relationship: "CLIENT" } },
  { id: "leads", label: "Leads", filters: { relationship: "LEAD" } },
  { id: "archived", label: "Archived", filters: { archived: "yes" } },
];
const filterSchema = (hasPitches: boolean): FilterDefinition[] => [
  { id: "relationship", field: "relationship", label: "Relationship", type: "enum", options: options(RELATIONSHIPS) },
  { id: "archived", field: "archived", label: "Archived", type: "enum", options: [{ value: "yes", label: "Archived" }, { value: "no", label: "Active" }] },
  ...(hasPitches ? [{ id: "pitch", field: "pitch", label: "Pitch", type: "enum" as const, options: options(PITCH_STATES) }] : []),
  { id: "pursuit", field: "pursuit", label: "Pursuit", type: "enum", options: options(PURSUITS) },
];
const kept = (client: Client, filters: Filters) =>
  (!filters.relationship || client.relationship === filters.relationship)
  && (!filters.pitch || client.pitches.some(pitch => pitch.status === filters.pitch))
  && (!filters.pursuit || client.pursuits.edges.some(edge => edge.node.decision === filters.pursuit));
const found = (client: Client, query: string) =>
  [client.name, client.website, client.sector, client.location, ...client.contacts.flatMap(contact => [contact.name, contact.email])].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase());

export function ClientsPage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(loadClients, []);
  const [filters, setFilters] = useState<Filters>({});
  const [adding, setAdding] = useState(false);
  const hasPitches = data?.hasPitches ?? false;

  return (
    <PageShell width="wide" padding="relaxed">
      <PageHeader title="Clients">
        <Button size="sm" onClick={() => setAdding(true)}><Plus />Add company</Button>
      </PageHeader>
      <ResourceList<Client>
        title="Clients"
        showTitle={false}
        variant="flush"
        // Archived companies show only under "Archived".
        data={data?.clients.filter(client => client.isArchived === (filters.archived === "yes"))}
        loading={loading && !data}
        error={error ? new Error(error) : null}
        refetch={reload}
        showSearch
        searchPlaceholder="Search companies, contacts or sectors…"
        searchPredicate={found}
        showFilters
        filterSchema={filterSchema(hasPitches)}
        filters={filters}
        onFiltersChange={setFilters}
        filterPredicate={kept}
        quickFilters={CHIPS}
        quickFiltersAppearance="underline"
        showViewToggle={false}
        renderItem={client => <ClientCard key={client.id} client={client} hasPitches={hasPitches} onOpen={() => navigate(`/clients/${client.id}`)} />}
        renderEmpty={() => data?.clients.length
          ? <EmptyState variant="search" size="md" icon={Building2} title="No companies in this view" description="Try another filter or search." />
          : <EmptyState variant="empty" size="md" icon={Building2} title="Keep your client relationships together" description={hasPitches ? "Add a client or lead to manage their contacts, jobs and pitch pages." : "Add a client or lead to manage their contacts and jobs."} action={{ label: "Add company", onClick: () => setAdding(true) }} />}
      />
      {adding ? <AddCompanyDialog onClose={() => setAdding(false)} onAdded={id => navigate(`/clients/${id}`)} /> : null}
    </PageShell>
  );
}

/** One company at a glance. Every card has the same rows, so a page of them lines up. */
function ClientCard({ client, hasPitches, onOpen }: { client: Client; hasPitches: boolean; onOpen: () => void }) {
  const names = client.contacts.slice(0, 2).map(contact => contact.name).join(" · ");
  return (
    <JobSummaryCard
      title={client.name}
      subtitle={sectorAndPlace(client)}
      logo={<CompanyLogo company={client} />}
      badge={<Badge variant="outline">{clientBadge(client)}</Badge>}
      facts={[
        { id: "contacts", label: "Contacts", value: names ? `${names}${client.contacts.length > 2 ? ` +${client.contacts.length - 2}` : ""}` : "—" },
        { id: "jobs", label: "Open jobs", value: client.jobs.filter(job => job.status === "OPEN").length },
        ...(hasPitches ? [{ id: "pitches", label: "Pitches", value: client.pitches.length }] : []),
        { id: "activity", label: "Last activity", value: <When value={lastActivity(client)} tone="muted" /> },
      ]}
      onSelect={onOpen}
    />
  );
}

function AddCompanyDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (companyId: string) => void }) {
  const [fields, setFields] = useState(NEW_COMPANY);
  return (
    <FormDialog title="Add company" description="Keep the company, its contacts and its work together." submitLabel="Add company" canSubmit={!!fields.name.trim()} onSubmit={async () => onAdded(await addCompany(fields))} onClose={onClose}>
      <CompanyFieldset fields={fields} onChange={setFields} autoFocus />
    </FormDialog>
  );
}
