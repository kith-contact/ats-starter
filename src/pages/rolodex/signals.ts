// Relationship signals: things Kith ATS has noticed about a person or the
// company they work at (a job move, a promotion, a tenure milestone, a company
// hiring). The Rolodex shows the newest on a card, and its chips narrow the
// list to the people with one kind.
import { gql } from "../../api";
import type { RolodexPerson } from "./data";

export interface Signal {
  id: string; kind: string;
  /** What acting on it is called, such as "Open person". Null for a plain "Mark acted". */
  actionLabel: string | null;
  /** A path in Kith ATS's own app that acting on it opens there. This app has other addresses, so it is not followed. */
  actionPath: string | null;
  candidate: { id: string; name: string } | null;
  company: { id: string; name: string } | null;
  evidence: { tenureMonths: number | null; currentTitle: string | null; currentCompany: string | null; roleTitles: string[] };
}

// ─── THE CHIPS ──────────────────────────────────────────────────────────────
// `kinds` are Kith ATS's `RelationshipSignalKind`s. "Has signals" is every kind.
const GROUPS = [
  { value: "job-moves", label: "Job moves", kinds: ["CANDIDATE_CHANGED_JOBS", "PREVIOUS_PLACEMENT_CHANGED_COMPANY", "HIRING_MANAGER_CHANGED_COMPANY"] },
  { value: "promotions", label: "Promotions", kinds: ["CANDIDATE_PROMOTED"] },
  { value: "tenure", label: "Tenure", kinds: ["CANDIDATE_TENURE_THRESHOLD"] },
  { value: "move-window", label: "Likely movers", kinds: ["CANDIDATE_MOVE_WINDOW"] },
  { value: "hiring", label: "Hiring companies", kinds: ["TARGET_COMPANY_NEW_ROLE", "COMPANY_GTM_HIRING"] },
];
export const SIGNAL_GROUPS = [{ value: "all", label: "Has signals", kinds: GROUPS.flatMap(group => group.kinds) }, ...GROUPS];

/** The kinds a chip stands for, or undefined for "Everyone". */
export const kindsFor = (group: string | null) => SIGNAL_GROUPS.find(g => g.value === group)?.kinds;

const KIND_LABELS: Record<string, string> = {
  CANDIDATE_CHANGED_JOBS: "Changed jobs", CANDIDATE_PROMOTED: "Promotion", CANDIDATE_TENURE_THRESHOLD: "Tenure milestone", CANDIDATE_MOVE_WINDOW: "Move window",
  TARGET_COMPANY_NEW_ROLE: "New target role", COMPANY_GTM_HIRING: "Hiring momentum", PREVIOUS_PLACEMENT_CHANGED_COMPANY: "Placement moved", HIRING_MANAGER_CHANGED_COMPANY: "Hiring manager moved",
};

/** A signal in one line: "Promotion · Head of Sales". */
export function signalSummary(signal: Signal) {
  const label = KIND_LABELS[signal.kind] ?? "Signal";
  const { tenureMonths, currentTitle, currentCompany, roleTitles } = signal.evidence;
  if ((signal.kind === "CANDIDATE_TENURE_THRESHOLD" || signal.kind === "CANDIDATE_MOVE_WINDOW") && tenureMonths) return `${label} · ${tenureMonths} months`;
  if ((signal.kind === "CANDIDATE_PROMOTED" || signal.kind.includes("CHANGED_COMPANY")) && currentTitle) return `${label} · ${currentTitle}`;
  if (signal.kind === "CANDIDATE_CHANGED_JOBS" && currentCompany) return `${label} · ${currentCompany}`;
  if (signal.kind === "COMPANY_GTM_HIRING" && roleTitles.length) return `${label} · ${roleTitles.length} roles`;
  return label;
}

const SIGNALS = `query RolodexSignals($kinds: [RelationshipSignalKind!], $first: Int!) {
  relationshipSignals(filter: { kinds: $kinds }, first: $first) {
    edges { node { id kind actionLabel actionPath candidate { id name } company { id name } evidence { tenureMonths currentTitle currentCompany roleTitles } } }
  }
}`;

/** The signals that need attention now, most urgent first: every kind, or a chip's kinds. */
export async function loadSignals(group: string | null) {
  return (await gql<{ relationshipSignals: { edges: { node: Signal }[] } }>(SIGNALS, { kinds: kindsFor(group), first: group ? 200 : 100 })).relationshipSignals.edges.map(edge => edge.node);
}

/** The signals about each person: their own first, then those about the company they work at today. */
export function signalsByPerson(signals: Signal[], people: RolodexPerson[]) {
  return new Map(people.map(person => [person.id, [
    ...signals.filter(signal => signal.candidate?.id === person.id),
    ...signals.filter(signal => !signal.candidate && !!signal.company && signal.company.id === person.currentEmployer?.id),
  ]]));
}

// ─── WHAT CAN BE DONE WITH ONE ──────────────────────────────────────────────
export type SignalStep = "acted" | "snoozed" | "dismissed";

/** A signal's menu. "Open person" is left out: the card it sits on opens the person already. */
export const signalSteps = (signal: Signal): { id: SignalStep; label: string }[] => [
  ...(signal.actionLabel !== "Open person" ? [{ id: "acted" as const, label: signal.actionLabel ?? "Mark acted" }] : []),
  { id: "snoozed", label: "Snooze 7 days" },
  { id: "dismissed", label: "Dismiss" },
];

const WEEK = 7 * 86_400_000;

/** Marks a signal acted on, snoozes it for a week, or dismisses it. */
export async function updateSignal(signal: Signal, step: SignalStep) {
  const relationshipSignalId = signal.id;
  if (step === "snoozed") await gql(`mutation SnoozeSignal($input: SnoozeRelationshipSignalInput!) { snoozeRelationshipSignal(input: $input) { relationshipSignal { id status } } }`, { input: { relationshipSignalId, until: new Date(Date.now() + WEEK).toISOString() } });
  else if (step === "dismissed") await gql(`mutation DismissSignal($input: DismissRelationshipSignalInput!) { dismissRelationshipSignal(input: $input) { relationshipSignal { id status } } }`, { input: { relationshipSignalId } });
  else await gql(`mutation ActOnSignal($input: MarkRelationshipSignalActedOnInput!) { markRelationshipSignalActedOn(input: $input) { relationshipSignal { id status } } }`, { input: { relationshipSignalId } });
}

// ─── ONE PERSON'S SIGNALS (the person view's Signals tab) ───────────────────
export interface PersonSignal extends Signal { status: "OPEN" | "SNOOZED" | "ACTED" | "DISMISSED"; whatChanged: string; whyItMatters: string | null; recommendedAction: string | null; detectedAt: string }
export const signalKind = (kind: string) => KIND_LABELS[kind] ?? kind.toLowerCase().replace(/_/g, " ");

/** Every signal about a person, whatever was done with it, most urgent first. */
export async function loadPersonSignals(candidateId: string) {
  return (await gql<{ relationshipSignals: { edges: { node: PersonSignal }[] } }>(`query PersonSignals($id: ID!) {
    relationshipSignals(filter: { candidateId: $id, statuses: [OPEN, SNOOZED, ACTED, DISMISSED] }, first: 200) {
      edges { node { id kind status whatChanged whyItMatters recommendedAction actionLabel actionPath detectedAt candidate { id name } company { id name } evidence { tenureMonths currentTitle currentCompany roleTitles } } }
    }
  }`, { id: candidateId })).relationshipSignals.edges.map(edge => edge.node);
}
