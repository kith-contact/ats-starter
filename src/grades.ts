// How well a person fits a job. Kith ATS grades each person A, B, C or REJECT
// against the job's brief; these are this app's letters, words and colours for
// each. Every screen that shows a grade reads them from here.
export type Grade = "A" | "B" | "C" | "REJECT";

// ─── THE WORDS ──────────────────────────────────────────────────────────────
// `tone` colours the badge; `text` colours the grade where it is plain words (a card's Grade line).
export const GRADES = {
  A: { grade: "A", label: "Strong fit", tone: "success", text: "success" },
  B: { grade: "B", label: "Good fit", tone: "info", text: "primary" },
  C: { grade: "C", label: "Worth a screen", tone: "warning", text: "warning" },
  REJECT: { grade: "D", label: "Poor fit", tone: "error", text: "destructive" },
} as const;

/** "A — Strong fit", or a dash for someone nobody has graded yet. */
export const gradeWords = (grade: Grade | null) => (grade ? `${GRADES[grade].grade} — ${GRADES[grade].label}` : "—");

/** What `CandidateGradeBadge` takes for a grade: spread it, then say how large. */
export const gradeBadge = (grade: Grade) => ({ grade: GRADES[grade].grade, label: GRADES[grade].label, tone: GRADES[grade].tone });

/** The grade chips over a list or the board. Each sets `grade` in the filters. */
export const GRADE_CHIPS = [{ id: "all", label: "All", filters: {} }, ...Object.entries(GRADES).map(([id, { grade }]) => ({ id, label: grade, filters: { grade: id } }))];
