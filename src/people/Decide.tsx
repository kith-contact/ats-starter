// Yes and No on a person for a job, and the "Why?" that follows. Used on a
// review card and at the foot of the person view, so the flow is the same in
// both. A reason is asked for and never demanded: it is what Kith Sourcing
// learns from.
import { useState } from "react";
import { CandidateDecisionButtons } from "@recruiteros/recruit-ui/recruit/candidate-decision-buttons";
import { CandidateDecisionOutcomeChoice, CandidateDecisionReasonSheet } from "@recruiteros/recruit-ui/recruit/candidate-decision-reason-sheet";
import type { Signal } from "./data";

// ─── THE ONE-TAP REASONS ────────────────────────────────────────────────────
// Offered under the question, after Kith's own reasons for or against the person. Change them to your desk's.
const REASONS = {
  yes: ["Strong overall fit", "Right tenure / level", "Direct competitor experience"],
  no: ["Too senior", "Too junior", "Wrong industry", "Outside salary band", "Job hopping pattern"],
  declined: ["Not looking right now", "Happy in current role", "Timing: revisit later", "Comp expectations too far", "Took another offer"],
};

/** What is being asked about: a Yes, a No, or (in the Screen list) that the person themselves withdrew. */
export type Asking = "yes" | "no" | "declined";

function reasonsFor(asking: Asking, signals: Signal[]) {
  const theirs = asking === "declined" ? [] : signals.filter(signal => signal.sentiment === (asking === "yes" ? "GREEN" : "RED")).map(signal => signal.text);
  return [...new Set([...theirs, ...REASONS[asking]])].slice(0, 5);
}

interface WhySheetProps {
  /** Null keeps the sheet closed. */
  asking: Asking | null;
  name: string;
  signals: Signal[];
  /** Saves. `alsoContacted` is true when a Yes was marked "Contacted on LinkedIn". Reject to keep the sheet open with the reason shown. */
  onConfirm: (reason: string | undefined, alsoContacted: boolean) => Promise<unknown>;
  onClose: () => void;
}

/** The sheet that asks why: pick a reason, several, type one, or skip. */
export function WhySheet({ asking, name, signals, onConfirm, onClose }: WhySheetProps) {
  const [alsoContacted, setAlsoContacted] = useState(false);
  if (!asking) return null;
  const outcome = asking === "declined" ? "mark withdrawn" : asking === "no" ? "rule out" : alsoContacted ? "mark contacted" : "longlist";
  return (
    <CandidateDecisionReasonSheet
      open
      onClose={onClose}
      decision={asking === "declined" ? undefined : asking}
      candidateName={name}
      title={asking === "declined" ? "Not looking?" : `Why ${asking}?`}
      subtitle={selection => (asking === "declined" ? `Note why ${name} isn't looking right now.` : `Pick ${selection === "multiple" ? "one or more reasons" : "a reason"} for ${name}, or type your own.`)}
      reasons={reasonsFor(asking, signals)}
      onConfirm={async reason => { await onConfirm(reason, asking === "yes" && alsoContacted); setAlsoContacted(false); onClose(); }}
      skipLabel={`Skip: just ${outcome} ${name}`}
      confirmLabel={`${outcome[0].toUpperCase()}${outcome.slice(1)} ${name}`}
      labels={{ failed: cause => (cause instanceof Error ? cause.message : "That did not save. Try again.") }}
      // A Yes on someone already being messaged can go straight to contacted.
      outcome={asking === "yes" ? (
        <CandidateDecisionOutcomeChoice
          label="Contact status"
          options={[{ value: "no", label: "Not contacted" }, { value: "yes", label: "Contacted on LinkedIn" }]}
          value={alsoContacted ? "yes" : "no"}
          onChange={value => setAlsoContacted(value === "yes")}
        />
      ) : undefined}
      // Typed, not spoken. Spoken reasons need a dictation service: wrap the app in the kit's DictationProvider
      // with one, or delete this line to use the browser's own speech recognition where it has one.
      voice={false}
    />
  );
}

interface DecisionButtonsProps {
  name: string;
  signals: Signal[];
  onDecide: (decision: "YES" | "NO", reason: string | undefined, alsoContacted: boolean) => Promise<unknown>;
  /** Share the width between the two buttons, as at the foot of the person view. */
  stretch?: boolean;
}

/** The two buttons. A press opens the sheet; nothing is saved until the sheet is answered or skipped. */
export function DecisionButtons({ name, signals, onDecide, stretch }: DecisionButtonsProps) {
  const [asking, setAsking] = useState<"yes" | "no" | null>(null);
  return (
    <CandidateDecisionButtons size={stretch ? "default" : "sm"} stretch={stretch} onChoose={setAsking}>
      <WhySheet asking={asking} name={name} signals={signals} onClose={() => setAsking(null)} onConfirm={(reason, alsoContacted) => onDecide(asking === "yes" ? "YES" : "NO", reason, alsoContacted)} />
    </CandidateDecisionButtons>
  );
}
