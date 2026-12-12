// One placement's terms: when they start, who owns it, the salary, the fee and
// a note. Saved with the version it was read at, so if a teammate changed it
// meanwhile the save is refused and says so.
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Textarea } from "@epicbagel/saas-kit/primitives/textarea";
import { ApiError } from "../../api";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import type { Teammate } from "../../people/data";
import { savePlacement, termsOf, type Placement, type Terms } from "./data";

export function PlacementDialog({ placement, team, onSaved, onClose }: { placement: Placement; team: Teammate[]; onSaved: () => Promise<void>; onClose: () => void }) {
  const [terms, setTerms] = useState(() => termsOf(placement));
  const set = (name: keyof Terms) => (event: { target: { value: string } }) => setTerms({ ...terms, [name]: event.target.value });

  async function save() {
    try { await savePlacement(placement, terms); }
    catch (caught) {
      void onSaved(); // read it again either way: it may be someone else's change that refused this one
      throw new Error(caught instanceof ApiError && caught.code === "STALE_VERSION" ? "This placement changed while you were editing. Close and refresh before trying again." : "Could not save placement details. Check the fields and try again.");
    }
    await onSaved();
  }

  return (
    <FormDialog title={placement.candidate.name} description={placement.job.title} submitLabel="Save placement" canSubmit={/^[A-Za-z]{3}$/.test(terms.currency.trim())} onSubmit={save} onClose={onClose}>
      <Stack direction="horizontal" gap="sm" wrap>
        <Button asChild size="sm" variant="outline"><Link to={`/candidates?candidate=${placement.candidate.id}`}>Candidate profile</Link></Button>
        <Button asChild size="sm" variant="outline"><Link to={`/jobs/${placement.job.id}/placements`} onClick={onClose}>Open job</Link></Button>
      </Stack>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Start date" htmlFor="placement-start"><Input id="placement-start" type="date" value={terms.startDate} onChange={set("startDate")} /></FormField>
        <FormField label="Owner" htmlFor="placement-owner">
          <NativeSelect id="placement-owner" value={terms.owner} onChange={set("owner")} options={[{ value: "none", label: "Unassigned" }, ...team.map(user => ({ value: user.id, label: user.name }))]} />
        </FormField>
        <FormField label="Annual salary" htmlFor="placement-salary"><Input id="placement-salary" type="number" min={0} step={0.01} value={terms.offerSalary} onChange={set("offerSalary")} /></FormField>
        <FormField label="Placement fee" htmlFor="placement-fee"><Input id="placement-fee" type="number" min={0} step={0.01} value={terms.placementFee} onChange={set("placementFee")} /></FormField>
      </div>
      <FormField label="Currency (ISO code)" htmlFor="placement-currency"><Input id="placement-currency" required maxLength={3} value={terms.currency} onChange={set("currency")} /></FormField>
      <FormField label="Notes" htmlFor="placement-notes"><Textarea id="placement-notes" rows={4} value={terms.notes} onChange={set("notes")} /></FormField>
    </FormDialog>
  );
}
