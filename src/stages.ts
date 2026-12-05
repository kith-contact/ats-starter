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
