// Leads (`/leads`): the companies you are trying to win as clients, as a board
// with a column for each stage, from not contacted to done or lost. A card is
// one lead: the company, who is hiring, what to do next and the last contact.
// A press opens it (LeadDialog.tsx); `/leads?lead=<id>` opens one. For an
// agency with the "clients" module.
import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Plus } from "lucide-react";
import { CandidatePipelineBoard } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-board";
import { LeadCard, leadBoardLabels } from "@recruiteros/recruit-ui/recruit/lead-card";
import type { FilterDefinition } from "@epicbagel/saas-kit/lib/filter-types";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { lastContactLine } from "../activity/data";
import { addLead, byUrgency, DEAL_STAGES, loadLeads, moveLead, nextStep, roleOf, type DealStage, type Lead, type Made, type NewLead } from "./data";
import { LeadDialog, LostDialog } from "./LeadDialog";

const COLUMNS = DEAL_STAGES.map(stage => ({ id: stage.id, title: stage.title, tone: stage.tone }));
const SCHEMA: FilterDefinition[] = [
  { id: "next", field: "next", label: "Next step", type: "enum", options: [{ value: "now", label: "Do now" }, { value: "waiting", label: "Waiting on them" }] },
];
const found = (lead: Lead, query: string) => [lead.name, lead.company.name, ...lead.contacts.flatMap(contact => [contact.name, contact.title])].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase());
function kept(lead: Lead, filters: Record<string, any>) {
  if (!filters.next) return true;
  const { urgency } = nextStep(lead);
  return filters.next === "now" ? urgency === "now" || urgency === "overdue" : urgency === "waiting" || urgency === "due";
}
const shortDay = (when: string) => new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function LeadsPage() {
  const [params, setParams] = useSearchParams();
  const { data, error, loading, reload } = useLoad(loadLeads, []);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [adding, setAdding] = useState(false);
  const [losing, setLosing] = useState<Lead | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const leads = data?.leads;
  const items = useMemo(() => leads && byUrgency(leads.filter(lead => found(lead, search) && kept(lead, filters))), [leads, search, filters]);
  const open = leads?.find(lead => lead.id === params.get("lead"));
  const setOpen = (id: string | null) => setParams(id ? { lead: id } : {}, { replace: true });

  /** A move to Lost asks why first, so the card stays where it is until that is saved. */
  function move(lead: Lead, stage: DealStage) {
    if (stage === "LOST") { setLosing(lead); return; }
    setProblem(null);
    // The card shows in its new stage while the move saves, and goes back if this rejects.
    return moveLead(lead.id, stage).then(reload, caught => {
      setProblem(`${lead.company.name} was not moved. ${caught instanceof Error ? caught.message : ""}`);
      throw caught;
    });
  }

  return (
    <PageShell width="full" padding="relaxed">
      <PageHeader title="Leads" description="Companies you want to win, and what to do next with each."><Button size="sm" onClick={() => setAdding(true)}><Plus />New lead</Button></PageHeader>
      {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
      {data?.isPartial ? <Alert><AlertDescription>There are more open leads than this board reads, so some are missing. The rest are in Kith ATS.</AlertDescription></Alert> : null}
      <CandidatePipelineBoard<Lead>
        columns={COLUMNS}
        columnWidth="narrow"
        columnHeadingLevel={2}
        defaultStage={COLUMNS.find(column => leads?.some(lead => lead.stage === column.id))?.id}
        items={items}
        loading={loading && !data}
        error={error ?? undefined}
        getId={lead => lead.id}
        getStage={lead => lead.stage}
        getName={lead => lead.company.name}
        onMove={(lead, stage) => move(lead, stage as DealStage)}
        searchTerm={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search company, role or person…"
        filterSchema={SCHEMA}
        filters={filters}
        onFiltersChange={setFilters}
        narrowed={!!search.trim() || !!filters.next}
        labels={leadBoardLabels}
        empty={{ title: "No leads yet", description: "Add the first company you want to win as a client." }}
        renderCard={lead => {
          const [contact] = lead.contacts, step = nextStep(lead);
          return (
            <LeadCard
              company={lead.company.name}
              jobTitle={roleOf(lead) || undefined}
              contact={contact?.name}
              contactTitle={contact?.title ?? undefined}
              // A lead nobody may contact says so in its badge: there is no step to take.
              nextStep={lead.isRestricted ? undefined : { step: step.text, urgency: step.urgency }}
              lastActivity={lead.last ? lastContactLine(lead.last) : undefined}
              lastActivityAt={lead.last ? shortDay(lead.last.occurredAt) : undefined}
              restriction={lead.isRestricted ? "Do not contact" : undefined}
              onSelect={() => setOpen(lead.id)}
            />
          );
        }}
      />
      {data?.hasOlderFinished ? <Text size="sm" tone="muted">Done and Lost show the 50 that finished last. Older ones are in Kith ATS.</Text> : null}
      {open ? <LeadDialog lead={open} onChanged={reload} onClose={() => setOpen(null)} /> : null}
      {losing ? <LostDialog lead={losing} onSaved={reload} onClose={() => setLosing(null)} /> : null}
      {adding ? <NewLeadDialog onSaved={async id => { await reload(); setOpen(id); }} onClose={() => setAdding(false)} /> : null}
    </PageShell>
  );
}

function NewLeadDialog({ onSaved, onClose }: { onSaved: (leadId: string) => Promise<unknown>; onClose: () => void }) {
  const [fields, setFields] = useState<NewLead>({ company: "", role: "", name: "", title: "", email: "", phone: "", linkedinUrl: "" });
  // What a failed save had already made. The next try carries on from there, so nothing is made twice.
  const made = useRef<Made>({});
  const box = (key: keyof NewLead, label: string, more: { type?: string; required?: boolean; autoFocus?: boolean } = {}) => (
    // Once part of a lead has saved, what it was made from is fixed: a second try finishes the same one.
    <FormField label={label} htmlFor={`lead-${key}`}>
      <Input id={`lead-${key}`} maxLength={300} {...more} value={fields[key]} disabled={(key === "company" && !!made.current.companyId) || (key === "role" && !!made.current.leadId)} onChange={event => setFields({ ...fields, [key]: event.target.value })} />
    </FormField>
  );
  return (
    <FormDialog title="New lead" description="A company you want to win, and who is hiring there if you know." submitLabel="Add lead" canSubmit={!!fields.company.trim()} onSubmit={async () => { await onSaved(await addLead(fields, made.current)); }} onClose={onClose}>
      {box("company", "Company", { required: true, autoFocus: true })}
      {box("role", "Role they are hiring for")}
      {box("name", "Hiring manager")}
      {box("title", "Their title")}
      {box("email", "Email", { type: "email" })}
      {box("phone", "Phone", { type: "tel" })}
      {box("linkedinUrl", "LinkedIn profile")}
    </FormDialog>
  );
}
