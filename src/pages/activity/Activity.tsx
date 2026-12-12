// Activity (`/activity`): every call, message and meeting logged with anyone,
// by day, with the counts over it. Narrow it to a stretch of time, a teammate
// or a channel. It shows what is recorded in Kith ATS: an email sent from an
// inbox and never logged or brought in by a connection is not here. Something
// logged by hand in this app has an Undo under it.
import { useEffect, useState } from "react";
import { CalendarDays, Mail, MessageSquare, Phone, Plus } from "lucide-react";
import { CandidateActivityTimeline } from "@recruiteros/recruit-ui/recruit/candidate-activity-timeline";
import { CandidateFilterChips } from "@recruiteros/recruit-ui/recruit/candidate-filter-chips";
import { RecordActivityUndo } from "@recruiteros/recruit-ui/recruit/record-activity-actions";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { StatsStrip } from "@epicbagel/saas-kit/primitives/stats-strip";
import { useLoad } from "../../api";
import { BY_HAND, CHANNELS, dayOf, loadActivity, undoTouch, type Channel, type Logged } from "./data";
import { LogDialog } from "./LogDialog";

const PERIODS = [{ value: "1", label: "Today" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }];
const ICON: Record<Channel, typeof Mail> = { CALL: Phone, EMAIL: Mail, LINKEDIN: MessageSquare, MEETING: CalendarDays, TEXT: MessageSquare, WHATSAPP: MessageSquare };
const NOBODY = "nobody";
const PAGE = 100;

/** What happened and with whom, as a row's title. */
const titleOf = (row: Logged) => `${CHANNELS[row.channel] ?? "Message"} ${row.channel === "MEETING" ? "with" : row.direction === "INCOMING" ? "from" : "to"} ${row.person.name}`;
/** Who logged it, as the filter names them. A message a connection brought in often has nobody's name on it. */
const whoOf = (row: Logged) => (row.author ? { value: row.author.id, label: row.author.name } : row.authorName ? { value: `name:${row.authorName}`, label: row.authorName } : { value: NOBODY, label: "No name recorded" });

export function ActivityPage() {
  const [days, setDays] = useState("7");
  const [who, setWho] = useState("");
  const [channel, setChannel] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [logging, setLogging] = useState(false);
  const { data, error, loading, reload } = useLoad(() => loadActivity(Number(days)), [days]);
  useEffect(() => setLimit(PAGE), [days, who, channel]);

  const team = [...new Map((data?.rows ?? []).map(row => { const one = whoOf(row); return [one.value, one]; })).values()].sort((a, b) => a.label.localeCompare(b.label));
  const theirs = (data?.rows ?? []).filter(row => !who || whoOf(row).value === who);
  const shown = theirs.filter(row => !channel || row.channel === channel);
  const sent = (...channels: Channel[]) => theirs.filter(row => row.direction === "OUTGOING" && channels.includes(row.channel)).length;
  const page = shown.slice(0, limit);
  const dates = [...new Set(page.map(row => dayOf(row.occurredAt)))];
  const label = (date: string) => (date === dayOf(new Date()) ? "Today" : new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));

  return (
    <PageShell width="wide" padding="relaxed">
      <PageHeader title="Activity" description="Calls, messages and meetings logged in Kith ATS."><Button size="sm" onClick={() => setLogging(true)}><Plus />Log activity</Button></PageHeader>
      <Stack gap="md">
        <Stack direction="horizontal" gap="sm" wrap>
          <NativeSelect aria-label="When" value={days} onChange={event => setDays(event.target.value)} options={PERIODS} />
          <NativeSelect aria-label="Who" value={who} onChange={event => setWho(event.target.value)} options={[{ value: "", label: "Everyone" }, ...team, ...(who && !team.some(one => one.value === who) ? [{ value: who, label: "Nothing from them" }] : [])]} />
        </Stack>
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
        {data?.isPartial ? <Alert><AlertDescription>There is too much to read it all, so these counts are low. Choose a shorter time.</AlertDescription></Alert> : null}
        {data ? (
          <StatsStrip columns={5} items={[
            { label: "Calls made", value: sent("CALL") }, { label: "Emails sent", value: sent("EMAIL") }, { label: "Messages sent", value: sent("LINKEDIN", "TEXT", "WHATSAPP") },
            { label: "Meetings", value: theirs.filter(row => row.channel === "MEETING").length }, { label: "From them", value: theirs.filter(row => row.direction === "INCOMING" && row.channel !== "MEETING").length, tone: "success" },
          ]} />
        ) : null}
        <CandidateFilterChips value={channel} onChange={setChannel} allLabel="All" options={Object.entries(CHANNELS).map(([value, text]) => ({ value, label: text.replace(" message", "") }))} />
        {error && !data ? null : (
          <CandidateActivityTimeline
            loading={loading && !data}
            empty={{ title: "Nothing logged", description: "Try a longer time, or log a call or message." }}
            groups={dates.map(date => ({
              id: date, label: label(date), count: shown.filter(row => dayOf(row.occurredAt) === date).length,
              items: page.filter(row => dayOf(row.occurredAt) === date).map(row => ({
                id: row.id, icon: ICON[row.channel] ?? MessageSquare, iconTone: row.direction === "INCOMING" ? "success" as const : "muted" as const,
                title: titleOf(row),
                subtitle: [row.company?.name, row.job?.title, row.author?.name ?? row.authorName].filter(Boolean).join(" · ") || undefined,
                timestamp: new Date(row.occurredAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
                body: row.body ?? undefined,
                // Only what was logged by hand in this app can be taken back here.
                actions: row.externalSource === BY_HAND ? <RecordActivityUndo subject={titleOf(row)} onUndo={async () => { await undoTouch(row.id); await reload(); }} /> : undefined,
              })),
            }))}
          />
        )}
        {shown.length > limit ? <Button variant="outline" onClick={() => setLimit(limit + PAGE)}>Show more</Button> : null}
      </Stack>
      {logging ? <LogDialog onLogged={reload} onClose={() => setLogging(false)} /> : null}
    </PageShell>
  );
}
