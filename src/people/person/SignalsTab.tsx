// The person view's Signals tab: what Kith ATS has noticed about them or the
// company they work at, whatever was done with it, and each signal's menu
// (act on it, snooze it for a week, dismiss it). The Rolodex shows the newest
// of these on a card (src/pages/rolodex/signals.ts holds the reads and changes).
import { CandidateSignalList } from "@recruiteros/recruit-ui/recruit/candidate-signal-list";
import { CandidateSignalMenu } from "@recruiteros/recruit-ui/recruit/candidate-signal-menu";
import { useLoad } from "../../api";
import { loadPersonSignals, signalKind, signalSteps, updateSignal } from "../../pages/rolodex/signals";
import { When } from "../../When";
import type { PersonTabProps } from "../PersonDialog";

const STATUS = { OPEN: undefined, SNOOZED: "Snoozed", ACTED: "Acted on", DISMISSED: "Dismissed" };

export function SignalsTab({ person, change }: PersonTabProps) {
  const signals = useLoad(() => loadPersonSignals(person.id), [person.id]);
  return (
    <CandidateSignalList
      title="Signals"
      loading={signals.loading}
      error={signals.error ? "Couldn't load signals" : undefined}
      empty={{ title: "No signals yet", description: "Changes connected to this person or their current company will appear here." }}
      items={(signals.data ?? []).map(signal => ({
        id: signal.id,
        kind: signalKind(signal.kind),
        status: STATUS[signal.status],
        detectedAt: <When value={signal.detectedAt} />,
        summary: signal.whatChanged,
        details: [
          ...(signal.whyItMatters ? [{ label: "Why it matters", value: signal.whyItMatters }] : []),
          ...(signal.recommendedAction ? [{ label: "Suggested action", value: signal.recommendedAction }] : []),
        ],
        actions: signal.status === "OPEN" || signal.status === "SNOOZED"
          ? <CandidateSignalMenu items={signalSteps(signal)} onSelect={step => void change("Couldn't update signal.", () => updateSignal(signal, step)).then(() => signals.reload(), () => null)} />
          : undefined,
      }))}
    />
  );
}
