// Activity (`/activity`): every call, message and meeting logged with anyone,
// by day, with the counts over it. It is a list like Jobs and Clients: the
// kit's `ResourceList` draws the channel tabs, the search and the Filters
// button (a stretch of time, a teammate), and Recruit UI's timeline draws what
// is left. It opens on the last 7 days and reads 30 at most. It shows what is
// recorded in Kith ATS: an email sent from an inbox and never logged or
// brought in by a connection is not here. Something logged by hand in this
// app has an Undo under it.
import { useEffect, useState } from "react";
import { History, Plus } from "lucide-react";
import { RecordTouchTimeline } from "@recruiteros/recruit-ui/recruit/record-touch-timeline";
import type { FilterDefinition } from "@epicbagel/saas-kit/lib/filter-types";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { LoadMoreButton } from "@epicbagel/saas-kit/primitives/load-more-button";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import type { QuickFilter } from "@epicbagel/saas-kit/primitives/quick-filters";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { StatsStrip } from "@epicbagel/saas-kit/primitives/stats-strip";
import { useLoad } from "../../api";
import { CHANNELS, loadActivity, undoTouch, type Channel, type Logged } from "./data";
import { LogDialog } from "./LogDialog";
import { touchItems } from "./touches";

type Filters = Record<string, any>;
const NOBODY = "nobody";
const PAGE = 100;
/** The longest stretch of time the screen reads. */
const MOST_DAYS = 30;

// ─── THE CHIPS AND THE FILTERS ──────────────────────────────────────────────
// The channel tabs are one group: one is chosen at a time, "All" clears it, and the other filters stay as they are.
const CHIPS: QuickFilter[] = [
  { id: "all", label: "All", group: "channel", filters: {} },
  ...Object.entries(CHANNELS).map(([channel, text]) => ({ id: channel.toLowerCase(), label: text.replace(" message", ""), group: "channel", filters: { channel } })),
];
/** Who logged it, as the filter names them. A message a connection brought in often has nobody's name on it. */
const whoOf = (row: Logged) => (row.author ? { value: row.author.id, label: row.author.name } : row.authorName ? { value: `name:${row.authorName}`, label: row.authorName } : { value: NOBODY, label: "No name recorded" });
/** From this teammate and on this channel. The stretch of time is the read's own. */
const kept = (row: Logged, filters: Filters) => (!filters.who || whoOf(row).value === filters.who) && (!filters.channel || row.channel === filters.channel);
/** Holds every word typed: in who it was with, their company, the job, who logged it or what was said. */
const found = (row: Logged, query: string) => {
  const held = [row.person.name, row.company?.name, row.job?.title, row.author?.name ?? row.authorName, row.body].filter(Boolean).join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => held.includes(word));
};

export function ActivityPage() {
  const [filters, setFilters] = useState<Filters>({ days: "7" });
  const [limit, setLimit] = useState(PAGE);
  const [logging, setLogging] = useState(false);
  const days = Number(filters.days) || MOST_DAYS;
  const { data, error, loading, reload } = useLoad(() => loadActivity(days), [days]);
  useEffect(() => setLimit(PAGE), [filters]);

  const rows = data?.rows ?? [];
  const team = [...new Map(rows.map(row => { const one = whoOf(row); return [one.value, one]; })).values()].sort((a, b) => a.label.localeCompare(b.label));
  const who: string = filters.who ?? "";
  const schema: FilterDefinition[] = [
    { id: "days", field: "days", label: "Time", type: "enum", options: [{ value: "1", label: "Today" }, { value: "7", label: "Last 7 days" }, { value: String(MOST_DAYS), label: `Last ${MOST_DAYS} days` }] },
    // Someone chosen who logged nothing in this stretch of time stays in the list, so the filter still says who.
    { id: "who", field: "who", label: "Teammates", type: "enum", options: [...team, ...(who && !team.some(one => one.value === who) ? [{ value: who, label: "Nothing from them" }] : [])] },
  ];
  // The counts are of everything in this stretch of time from this teammate, whichever channel's tab is open.
  const theirs = rows.filter(row => kept(row, { who }));
  const sent = (...channels: Channel[]) => theirs.filter(row => row.direction === "OUTGOING" && channels.includes(row.channel)).length;
  return (
    <PageShell width="wide" padding="relaxed">
      <PageHeader title="Activity" description="Calls, messages and meetings logged in Kith ATS."><Button size="sm" onClick={() => setLogging(true)}><Plus />Log activity</Button></PageHeader>
      <Stack gap="md">
        {error && data ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
        {data?.isPartial ? <Alert><AlertDescription>There is too much to read it all, so these counts are low. Choose a shorter time.</AlertDescription></Alert> : null}
        {data ? (
          <StatsStrip columns={5} items={[
            { label: "Calls made", value: sent("CALL") }, { label: "Emails sent", value: sent("EMAIL") }, { label: "Messages sent", value: sent("LINKEDIN", "TEXT", "WHATSAPP") },
            { label: "Meetings", value: theirs.filter(row => row.channel === "MEETING").length }, { label: "From them", value: theirs.filter(row => row.direction === "INCOMING" && row.channel !== "MEETING").length, tone: "success" },
          ]} />
        ) : null}
        <ResourceList<Logged>
          title="Activity"
          showTitle={false}
          variant="flush"
          data={data?.rows}
          loading={loading && !data}
          error={error && !data ? new Error(error) : null}
          refetch={reload}
          showSearch
          searchPlaceholder="Search people, companies or what was said…"
          searchPredicate={found}
          showFilters
          filterSchema={schema}
          filters={filters}
          // A stretch of time is always chosen: with none, the read would have no end. Clearing it shows the longest.
          onFiltersChange={next => setFilters({ ...next, days: next.days ?? String(MOST_DAYS) })}
          filterPredicate={kept}
          quickFilters={CHIPS}
          quickFiltersAppearance="underline"
          quickFiltersShowLabel={false}
          showViewToggle={false}
          // The list hands over everything the tabs, the search and the filters leave, and the timeline draws it by day.
          viewMode="table"
          renderItem={() => null}
          renderTable={shown => <>
            <RecordTouchTimeline
              // Only what was logged by hand in this app can be taken back here.
              touches={touchItems(shown.slice(0, limit), { named: true, detail: row => [row.company?.name, row.job?.title, row.author?.name ?? row.authorName], onUndo: async row => { await undoTouch(row.id); await reload(); } })}
            />
            {shown.length > PAGE ? <LoadMoreButton label="Show more" hasMore={shown.length > limit} totalLoaded={Math.min(limit, shown.length)} totalCount={shown.length} onClick={() => setLimit(limit + PAGE)} /> : null}
          </>}
          renderEmpty={() => rows.length
            ? <EmptyState variant="search" size="md" icon={History} title="Nothing logged" description="Try another tab, search or filter." />
            : <EmptyState variant="empty" size="md" icon={History} title="Nothing logged" description="Try a longer time, or log a call or message." />}
        />
      </Stack>
      {logging ? <LogDialog onLogged={reload} onClose={() => setLogging(false)} /> : null}
    </PageShell>
  );
}
