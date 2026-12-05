// Placements: the confirmed hires across every job, each with its terms.
// The same list is a job's Placements tab (src/pages/Job.tsx).
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { PlacementsList } from "./PlacementsList";

export function PlacementsPage() {
  return (
    <PageShell width="wide" padding="relaxed">
      <PageHeader title="Placements" description="Confirmed hires across your jobs." />
      <PlacementsList />
    </PageShell>
  );
}
