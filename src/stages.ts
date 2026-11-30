// A job's pipeline: Kith ATS's eleven stages in their real order (the schema
// lists them alphabetically), and this app's words for each.

// ─── WHO IS THIS FOR? ───────────────────────────────────────────────────────
// "agency": you fill jobs for client companies. "in-house": you hire for your
// own company. This one line picks the column of words below, and whether a
// job has a client (see NewJobDialog in pages/Jobs.tsx).
export const KIND = "agency" as "agency" | "in-house";

// ─── THE WORDS ──────────────────────────────────────────────────────────────
// Change the words freely. Leave the ids and the order alone: a workspace
// cannot add, hide or rename a stage in Kith ATS itself.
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

export const STAGES = PIPELINE.map(stage => ({ id: stage.id, tone: stage.tone, label: stage[KIND] }));

export const stageLabel = (stage: string) => STAGES.find(s => s.id === stage)?.label ?? stage;
