// The list of placements: every one in the workspace (the Placements screen),
// or one job's (the job's Placements tab, with `jobId`). A card opens the
// placement's terms (PlacementDialog.tsx).
import { useState } from "react";
import { Handshake } from "lucide-react";
import type { FilterDefinition } from "@epicbagel/saas-kit/lib/filter-types";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { InteractiveCard } from "@epicbagel/saas-kit/primitives/interactive-card";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useLoad } from "../../api";
import { stageLabel } from "../../stages";
import { loadPlacements, type Placement } from "./data";
import { PlacementDialog } from "./PlacementDialog";

/** "£18,000": whole units of the placement's currency. Null for no amount, or a currency code the browser does not know. */
function money(value: string | null, currency: string) {
  if (value == null) return null;
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value)); } catch { return `${Math.round(Number(value))} ${currency}`; }
}
/** "12 Jan 2027", from a date with no time. */
const day = (value: string) => new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
const found = (placement: Placement, query: string) =>
  [placement.candidate.name, placement.candidate.currentTitle, placement.job.title, placement.job.companyName].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase());

export function PlacementsList({ jobId }: { jobId?: string }) {
  const { data, error, loading, reload } = useLoad(() => loadPlacements(jobId), [jobId]);
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [open, setOpen] = useState<Placement | null>(null);
  const team = data?.team ?? [];
  const ownerName = (placement: Placement) => team.find(user => user.id === placement.owner?.id)?.name ?? "Unassigned";
  const jobs = [...new Map((data?.placements ?? []).map(placement => [placement.job.id, placement.job.title])).entries()];

  // ─── THE FILTERS ──────────────────────────────────────────────────────────
  const schema: FilterDefinition[] = [
    ...(jobId ? [] : [{ id: "job", field: "job", label: "Job", type: "enum" as const, options: jobs.map(([value, label]) => ({ value, label })) }]),
    { id: "owner", field: "owner", label: "Owner", type: "enum", options: [{ value: "unassigned", label: "Unassigned" }, ...team.map(user => ({ value: user.id, label: user.name }))] },
    { id: "startDate", field: "startDate", label: "Start date recorded", type: "boolean", booleanMode: "tri-state", trueLabel: "Recorded", falseLabel: "Not recorded" },
  ];
  const kept = (placement: Placement, ticked: Record<string, any>) =>
    (!ticked.job || placement.job.id === ticked.job)
    && (!ticked.owner || (ticked.owner === "unassigned" ? !placement.owner : placement.owner?.id === ticked.owner))
    && (ticked.startDate !== true || !!placement.startDate) && (ticked.startDate !== false || !placement.startDate);

  return (
    <>
      <ResourceList<Placement>
        title="Placements"
        showTitle={false}
        variant="flush"
        data={data?.placements}
        loading={loading && !data}
        error={error ? new Error("Could not load placements. Please try refreshing.") : null}
        refetch={reload}
        showFilters
        filterSchema={schema}
        filters={filters}
        onFiltersChange={setFilters}
        filterPredicate={kept}
        showViewToggle={false}
        hideControlsWhenEmpty
        searchPlaceholder={jobId ? "Search placements…" : "Search candidate, job or client…"}
        searchPredicate={found}
        renderItem={placement => {
          const fee = money(placement.placementFee, placement.currency);
          return (
            <InteractiveCard key={placement.id} padding="comfortable" radius="lg" aria-label={`${placement.candidate.name}'s placement`} onClick={() => setOpen(placement)}>
              <Stack gap="md">
                <Stack gap="xs">
                  <Text weight="semibold">{placement.candidate.name}</Text>
                  {placement.candidate.currentTitle ? <Text size="sm" tone="muted">{placement.candidate.currentTitle}</Text> : null}
                </Stack>
                {jobId ? null : (
                  <Stack gap="xs">
                    <Text size="sm" weight="medium">{placement.job.title}</Text>
                    {placement.job.companyName ? <Text size="xs" tone="muted">{placement.job.companyName}</Text> : null}
                  </Stack>
                )}
                <Stack direction="horizontal" gap="lg" wrap>
                  <Text size="sm">{placement.startDate ? `Starts ${day(placement.startDate)}` : "Start date not recorded"}</Text>
                  {fee ? <Text size="sm">{fee} fee</Text> : null}
                  <Text size="sm" tone="muted">{ownerName(placement)}</Text>
                </Stack>
              </Stack>
            </InteractiveCard>
          );
        }}
        renderEmpty={() => data?.placements.length
          ? <EmptyState variant="search" size="md" icon={Handshake} title="No placements match this view" description="Try another filter or search." />
          : <EmptyState variant="empty" size="md" icon={Handshake} title="No placements yet" description={jobId ? `Move someone to ${stageLabel("HIRED")} in Board and their placement will appear here.` : `When someone is moved to ${stageLabel("HIRED")} on a job, they'll appear here.`} />}
      />
      {open ? <PlacementDialog placement={open} team={team} onSaved={reload} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
