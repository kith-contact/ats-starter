// A client's Jobs tab: the jobs you are filling for them, open or not, as the
// same card the jobs screen shows (src/pages/Jobs.tsx). A card opens the job.
import { useState } from "react";
import { useNavigate } from "react-router";
import { Briefcase } from "lucide-react";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { JobCard } from "../Jobs";
import type { ClientTabProps } from "./Client";
import type { ClientJob } from "./data";

const CHIPS = [{ id: "all", label: "All", filters: {} }, { id: "open", label: "Open", filters: { status: "OPEN" } }];
const words = (status: string) => status[0] + status.slice(1).toLowerCase();

export function JobsTab({ client, reload, onCreateJob }: ClientTabProps & { /** Left out for an archived company. */ onCreateJob?: () => void }) {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Record<string, any>>({});
  const statuses = [...new Set(client.jobs.map(job => job.status))];
  return (
    <ResourceList<ClientJob>
      title="Jobs"
      showTitle={false}
      variant="flush"
      data={client.jobs}
      loading={false}
      error={null}
      refetch={() => void reload()}
      showFilters
      filterSchema={[{ id: "status", field: "status", label: "Status", type: "enum", options: statuses.map(status => ({ value: status, label: words(status) })) }]}
      filters={filters}
      onFiltersChange={setFilters}
      quickFilters={CHIPS}
      quickFiltersAppearance="underline"
      showViewToggle={false}
      hideControlsWhenEmpty
      searchPlaceholder="Search jobs…"
      searchFields={["title", "location"]}
      renderItem={job => <JobCard key={job.id} job={job} onOpen={() => navigate(`/jobs/${job.id}`)} />}
      renderEmpty={() => client.jobs.length
        ? <EmptyState variant="search" size="md" icon={Briefcase} title="No jobs match this view" description="Try another filter or search." />
        : <EmptyState variant="empty" size="md" icon={Briefcase} title="No jobs yet" description="Create a job when you begin working on a role together." action={onCreateJob ? { label: "Create job", onClick: onCreateJob } : undefined} />}
    />
  );
}
