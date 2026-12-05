// A job's pipeline: Kith ATS's eleven stages in their real order (the schema
// lists them alphabetically), and this app's words for each.
import { config } from "./config";

// ─── WHO IS THIS FOR? ───────────────────────────────────────────────────────
// "agency": you fill jobs for client companies. "in-house": you hire for your
// own company. It is `mode` in kith.config.json, and picks the column of words
// below. (Whether a job has a client also needs the "clients" module: see
// NewJobDialog in pages/Jobs.tsx.)
export const KIND = config.mode;

// ─── THE WORDS ──────────────────────────────────────────────────────────────
// To change one word, give it in `stages` in kith.config.json, by the stage's
// id: { "SHORTLISTED": "Put forward" }. It wins over the word here. Leave the
// ids and the order alone: a workspace cannot add, hide or rename a stage in
// Kith ATS itself, so an id that is not in this list is ignored.
const PIPELINE = [
  { id: "SOURCED", tone: "info", agency: "New", "in-house": "Applied" }, // newly added, waiting for a first look
  { id: "LONGLIST", tone: "default", agency: "Longlist", "in-house": "Reviewing" }, // looked at and worth pursuing
  { id: "CONTACTED", tone: "default", agency: "Contacted", "in-house": "Contacted" }, // reached out to, no reply yet
  { id: "REPLIED", tone: "default", agency: "Replied", "in-house": "Replied" }, // has answered
  { id: "SCREENED", tone: "default", agency: "Screened", "in-house": "Screened" }, // has had a screening conversation
  { id: "SHORTLISTED", tone: "default", agency: "Sent to client", "in-house": "Shortlisted" }, // put forward to whoever decides
  { id: "INTERVIEWING", tone: "warning", agency: "Interviewing", "in-house": "Interviewing" },
  { id: "OFFERED", tone: "warning", agency: "Offer", "in-house": "Offer" },
  { id: "HIRED", tone: "success", agency: "Placed", "in-house": "Hired" }, // accepted the offer
  { id: "REJECTED", tone: "destructive", agency: "Ruled out", "in-house": "Not going ahead" }, // your decision, or the client's
  { id: "DECLINED", tone: "destructive", agency: "Withdrew", "in-house": "Withdrew" }, // their decision
] as const;

export type Stage = (typeof PIPELINE)[number]["id"];

export const STAGES = PIPELINE.map(stage => ({ id: stage.id, tone: stage.tone, label: config.stages[stage.id] ?? stage[KIND] }));

export const stageLabel = (stage: string) => STAGES.find(s => s.id === stage)?.label ?? stage;

/** The stages as a select or a move menu takes them. */
export const STAGE_OPTIONS = STAGES.map(stage => ({ value: stage.id, label: stage.label }));

// ─── WORKING SOMEONE FORWARD ────────────────────────────────────────────────
// The Screen list's main button on a card is the step after the stage the
// person is at, in these words. `logs` marks a step that records something
// that has already happened (a message sent, a reply, a call), drawn quieter
// than a step that is a decision to take them further.
const STEPS: { from: Stage; to: Stage; label: string; logs?: boolean }[] = [
  { from: "LONGLIST", to: "CONTACTED", label: "I've reached out", logs: true },
  { from: "CONTACTED", to: "REPLIED", label: "They've replied", logs: true },
  { from: "REPLIED", to: "SCREENED", label: "Done screening", logs: true },
  { from: "SCREENED", to: "SHORTLISTED", label: "Move to shortlist" },
  { from: "SHORTLISTED", to: "INTERVIEWING", label: "Move to interview" },
  { from: "INTERVIEWING", to: "OFFERED", label: "Make offer" },
];

/** The stages the Screen list works through, in order. */
export const SCREEN_STAGES: Stage[] = [...STEPS.map(step => step.from), "OFFERED"];

/** For someone at `stage`: the next step, and the stages after it to jump straight to. Neither for a stage the Screen list does not work. */
export function nextSteps(stage: Stage) {
  const at = STEPS.findIndex(step => step.from === stage);
  if (at < 0) return { next: undefined, later: [] };
  return { next: STEPS[at], later: STEPS.slice(at + 1).map(step => ({ value: step.to, label: stageLabel(step.to) })) };
}
