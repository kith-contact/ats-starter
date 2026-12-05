// The Rolodex: everyone the workspace knows, on a job or not, as cards.
//
//   the list      Recruit UI's CandidateCardList: search, the filters behind the funnel, one or two cards a row
//   the chips     people with a signal about them (a job move, a promotion, …)        signals.ts
//   a card        RolodexCard.tsx
//   New contact   AddContactDialog.tsx
//   a person      the same view a job opens (src/people/PersonDialog.tsx)
//
// Kith ATS does the searching and filtering (filters.ts says what is asked);
// data.ts holds every read and change. `/candidates?candidate=<id>` opens one person.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Plus, Radar, Users } from "lucide-react";
import { CandidateCardList } from "@recruiteros/recruit-ui/recruit/candidate-card-list";
import { CandidateFilterChips } from "@recruiteros/recruit-ui/recruit/candidate-filter-chips";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { FeatureEmptyState } from "@epicbagel/saas-kit/primitives/feature-empty-state";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { useLoad } from "../../api";
import { KithSourcing } from "../../KithSourcing";
import { PersonDialog } from "../../people/PersonDialog";
import { AddContactDialog } from "./AddContactDialog";
import { loadRolodex, loadRolodexPerson, loadTeam, type RolodexPerson } from "./data";
import { filterSchema, isNarrowed, rolodexFilter, type Filters } from "./filters";
import { RolodexCard } from "./RolodexCard";
import { loadSignals, SIGNAL_GROUPS, signalsByPerson, updateSignal, type Signal, type SignalStep } from "./signals";

const CHIPS = SIGNAL_GROUPS.map(group => ({ value: group.value, label: group.label, icon: group.value === "all" ? Radar : undefined }));

/** `value`, once it has stopped changing for a moment: a search is sent when the typing pauses. */
function useSettled<T>(value: T, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return settled;
}

export function RolodexPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>({});
  const [open, setOpen] = useState<RolodexPerson | null>(null);
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [signalBusy, setSignalBusy] = useState(false);
  // The chip is in the address (?signal=job-moves), so a narrowed Rolodex can be linked to.
  const signalGroup = SIGNAL_GROUPS.some(group => group.value === params.get("signal")) ? params.get("signal") : null;
  const setParam = (name: string, value: string | null) => setParams(old => { const next = new URLSearchParams(old); if (value) next.set(name, value); else next.delete(name); return next; }, { replace: true });

  const sought = useSettled(search);
  // What is asked of Kith ATS. The answer is kept with its question, so the list never shows another search's people.
  const asked = useMemo(() => JSON.stringify(rolodexFilter(filters, sought, signalGroup)), [filters, sought, signalGroup]);
  const read = useLoad(async () => ({ asked, people: await loadRolodex(JSON.parse(asked)) }), [asked]);
  const people = read.data?.asked === asked ? read.data.people : undefined;
  const team = useLoad(loadTeam, []);
  const signals = useLoad(() => loadSignals(signalGroup), [signalGroup]);
  const bySignal = useMemo(() => signalsByPerson(signals.data ?? [], people ?? []), [signals.data, people]);
  // People with a signal come first.
  const ordered = useMemo(() => people && [...people].sort((a, b) => Number(!!bySignal.get(b.id)?.length) - Number(!!bySignal.get(a.id)?.length)), [people, bySignal]);
  const refresh = () => Promise.all([read.reload(), signals.reload()]);

  /** Opens one person by id: from a link, or once they have been added. */
  async function openById(id: string) {
    try {
      const person = await loadRolodexPerson(id);
      if (person) setOpen(person); else setProblem("That person is no longer in your Rolodex.");
    } catch { setProblem("That person could not be opened."); }
  }
  const linked = params.get("candidate");
  useEffect(() => { if (linked) { setParam("candidate", null); void openById(linked); } }, [linked]);

  async function onSignal(signal: Signal, step: SignalStep) {
    setSignalBusy(true);
    setProblem(null);
    try { await updateSignal(signal, step); await refresh(); }
    catch (caught) { setProblem(`The signal was not updated. ${caught instanceof Error ? caught.message : ""}`); }
    finally { setSignalBusy(false); }
  }

  const narrowed = isNarrowed(filters, search, signalGroup);
  const firstRun = people?.length === 0 && !narrowed && !sought.trim();
  return (
    <PageShell width="wide" padding="relaxed">
      {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
      {firstRun ? (
        <>
          <FeatureEmptyState
            eyebrow="Your candidate network"
            title="Build a rolodex that remembers more than names"
            description="Save good people as you find them, with the context your team needs to use the relationship later."
            actions={<Button onClick={() => setAdding(true)}><Plus />Add your first person</Button>}
          />
          {/* Nobody yet: Kith Sourcing is one way to find people. Yours to delete (see src/KithSourcing.tsx). */}
          <KithSourcing blank compact />
        </>
      ) : (
        <>
          <CandidateFilterChips value={signalGroup} onChange={value => setParam("signal", value)} allLabel="Everyone" options={CHIPS} />
          <CandidateCardList<RolodexPerson>
            title="Rolodex"
            columnsViewId="rolodex"
            getItemKey={person => person.id}
            data={ordered}
            loading={!people && !read.error}
            error={read.error ? new Error(read.error) : null}
            refetch={() => void read.reload()}
            enableServerSearch
            searchTerm={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search name, title, company…"
            showFilters
            filterSchema={filterSchema(team.data ?? [])}
            filters={filters}
            onFiltersChange={setFilters}
            actions={<Button size="sm" onClick={() => setAdding(true)}><Plus />New contact</Button>}
            renderItem={person => (
              <RolodexCard person={person} signals={bySignal.get(person.id) ?? []} signalBusy={signalBusy} onSignal={(signal, step) => void onSignal(signal, step)} selected={open?.id === person.id} onOpen={() => setOpen(person)} onChanged={() => void read.reload()} />
            )}
            renderEmpty={() => <EmptyState variant="search" size="md" icon={Users} title="No people match this view" description={signalGroup ? "Try another signal type or choose Everyone." : "Clear the search or filters to see everyone in your rolodex."} />}
          />
        </>
      )}
      {adding ? <AddContactDialog onClose={() => setAdding(false)} onAdded={id => { void read.reload(); void openById(id); }} /> : null}
      {open ? <PersonDialog candidate={open} onChanged={() => void refresh()} onClose={() => setOpen(null)} /> : null}
    </PageShell>
  );
}
