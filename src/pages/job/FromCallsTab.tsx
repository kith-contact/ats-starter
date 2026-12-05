// A job's "From calls" tab: people whose calls suggest they fit this job, each
// with why, the next step and what argues against it. "Add to role" puts them
// on the job, new there; "Dismiss" sets the suggestion aside (the Dismissed
// chip shows those, to restore).
import { useState } from "react";
import { ArrowRight, PhoneCall } from "lucide-react";
import { CandidateCardList } from "@recruiteros/recruit-ui/recruit/candidate-card-list";
import { CandidateHeaderActions } from "@recruiteros/recruit-ui/recruit/candidate-header-actions";
import { CandidateReviewActionRow } from "@recruiteros/recruit-ui/recruit/candidate-review-action-row";
import { CandidateReviewCard, type CandidateReviewFact } from "@recruiteros/recruit-ui/recruit/candidate-review-card";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { PersonAvatar } from "@epicbagel/saas-kit/primitives/person-avatar";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { GRADES, gradeWords } from "../../grades";
import { addToJob, type Person } from "../../people/data";
import { Favourite } from "../../people/Favourite";
import { LinkedIn } from "../../people/LinkedIn";
import { When } from "../../When";
import { loadSuggestions, setSuggestionDismissed, type CallSuggestion } from "../calls/data";

const CHIPS = [{ id: "open", label: "Suggested", filters: {} }, { id: "dismissed", label: "Dismissed", filters: { dismissed: true } }];

export function FromCallsTab({ jobId, onOpenPerson, onChanged }: { jobId: string; onOpenPerson: (person: Person) => void; onChanged: () => void }) {
  const suggestions = useLoad(() => loadSuggestions(jobId), [jobId]);
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const dismissed = filters.dismissed === true;
  const shown = suggestions.data?.filter(suggestion => (suggestion.status === "DISMISSED") === dismissed);

  async function change(what: string, save: () => Promise<unknown>) {
    setProblem(null);
    try { await save(); } catch (caught) { setProblem(`${what} ${caught instanceof Error ? caught.message : ""}`); }
    await suggestions.reload();
    onChanged();
  }

  return (
    <Stack gap="sm">
      {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
      <CandidateCardList<CallSuggestion>
        title="From calls"
        columnsViewId="job-people"
        getItemKey={suggestion => `${suggestion.candidate.id}-${suggestion.call?.id}`}
        data={shown}
        loading={suggestions.loading && !suggestions.data}
        error={suggestions.error ? new Error(suggestions.error) : null}
        refetch={() => void suggestions.reload()}
        searchPlaceholder={dismissed ? "Search dismissed suggestions…" : "Search people or call notes…"}
        searchPredicate={(suggestion, query) => [suggestion.candidate.name, suggestion.candidate.currentTitle, suggestion.candidate.currentCompany, suggestion.reason].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase())}
        showFilters={false}
        filterSchema={[]}
        filters={filters}
        onFiltersChange={setFilters}
        filterPredicate={() => true}
        quickFilters={CHIPS}
        quickFiltersShowLabel={false}
        renderItem={suggestion => {
          const person = suggestion.candidate;
          const facts: CandidateReviewFact[] = [
            ...(person.currentCompany ? [{ label: "Company", value: person.currentCompany }] : []),
            ...(person.location ? [{ label: "Location", value: person.location }] : []),
            ...(suggestion.call?.heldAt ? [{ label: "From call", value: <When value={suggestion.call.heldAt} size="sm" /> }] : []),
            { label: "Fit", value: <Text as="span" variant="inherit" weight="medium" tone={GRADES[suggestion.grade].text}>{gradeWords(suggestion.grade)}</Text> },
            ...(suggestion.suggestedAction ? [{ label: "Suggested next step", value: suggestion.suggestedAction }] : []),
            ...(suggestion.blockers.length ? [{ label: "Check", value: suggestion.blockers.join(" · ") }] : []),
            ...(suggestion.dismissedAt ? [{ label: "Dismissed", value: <When value={suggestion.dismissedAt} size="sm" /> }] : []),
          ];
          return (
            <CandidateReviewCard
              name={person.name}
              avatar={<PersonAvatar name={person.name} photoUrl={person.photoUrl} size={48} />}
              coverSize="compact"
              headline={person.currentTitle ?? undefined}
              headerActions={<CandidateHeaderActions><Favourite candidateId={person.id} favouritedAt={person.favouritedAt} /><LinkedIn name={person.name} url={person.linkedinUrl} size="lg" /></CandidateHeaderActions>}
              facts={facts}
              insight={{ label: "Why this role", value: <Text as="span" variant="inherit" size="sm">{suggestion.reason ?? "Review this person against the role."}</Text> }}
              subdued={dismissed}
              actions={
                <CandidateReviewActionRow isolateClicks trailing={<Button variant="quiet" size="sm" onClick={() => onOpenPerson({ ...person, phone: null, bannerUrl: null, isEmailVerified: false, employments: { edges: [] } })}>Review profile</Button>}>
                  {dismissed
                    ? <Button size="sm" variant="outline" onClick={() => void change(`${person.name} was not restored.`, () => setSuggestionDismissed(jobId, suggestion, true))}>Restore</Button>
                    : <>
                        <Button size="sm" onClick={() => void change(`${person.name} was not added.`, () => addToJob(person.id, jobId, "SOURCED"))}>Add to role<ArrowRight /></Button>
                        <Button size="sm" variant="outline" onClick={() => void change(`${person.name} was not dismissed.`, () => setSuggestionDismissed(jobId, suggestion))}>Dismiss</Button>
                      </>}
                </CandidateReviewActionRow>
              }
            />
          );
        }}
        renderEmpty={() => dismissed
          ? <EmptyState variant="empty" size="md" icon={PhoneCall} title="No dismissed suggestions" description="Suggestions you dismiss will stay recoverable here." />
          : suggestions.data?.some(suggestion => suggestion.status === "OPEN")
            ? <EmptyState variant="search" size="md" icon={PhoneCall} title="No matching suggestions" description="Clear the search to see every call recommendation." />
            : <EmptyState variant="empty" size="md" icon={PhoneCall} title="No people suggested from calls yet" description="Check a call against open jobs, on the Calls screen or a person's Calls tab, to surface people who may fit this role." />}
      />
    </Stack>
  );
}
