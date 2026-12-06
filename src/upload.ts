// Sends a file to Kith ATS's storage, through this app's own server
// (POST /api/upload: the page rules let a page talk to this app only). It
// resolves to the file's key, which the caller then names in the call the file
// is for: `attachCandidateDocument`, `addCandidateFromCv` or `addJobDocument`.
// server.mjs fixes what may be sent: these purposes, these kinds of file (documents, and for a
// dropped brief CSV and images too), 15 MB.
import { ApiError } from "./api";

export type UploadPurpose = "CANDIDATE_DOCUMENT" | "CV" | "JOB_DOCUMENT";
export interface Uploaded { key: string; filename: string; mimeType: string }

/** What a file picker offers: a PDF, a Word document, Markdown, plain text or HTML. */
export const DOCUMENT_TYPES = ".pdf,.docx,.md,.txt,.html,.htm,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain,text/html";

const BY_EXTENSION: Record<string, string> = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", md: "text/markdown", html: "text/html", htm: "text/html", csv: "text/csv", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
/** The file's type as the browser gave it, or guessed from its name. */
const typeOf = (file: File) => file.type || BY_EXTENSION[file.name.split(".").pop()?.toLowerCase() ?? ""] || "text/plain";

/** `ownerId` is what the file belongs to (a person's id, a job's): it only groups the file in storage. */
export async function uploadFile(file: File, purpose: UploadPurpose, ownerId?: string): Promise<Uploaded> {
  const asked = new URLSearchParams({ purpose, filename: file.name, ...(ownerId ? { ownerId } : {}) });
  let response: Response;
  try {
    response = await fetch(`/api/upload?${asked}`, { method: "POST", headers: { "content-type": typeOf(file) }, body: file });
  } catch {
    throw new ApiError("Could not reach the app. Check your connection and try again.");
  }
  const answer = await response.json().catch(() => null);
  const error = answer?.errors?.[0];
  if (error) {
    if (error.extensions?.code === "APP_SIGNED_OUT" || error.extensions?.code === "APP_NOT_A_MEMBER") window.dispatchEvent(new CustomEvent("app:session", { detail: error.extensions.code }));
    throw new ApiError(error.message || "The file was not uploaded.", error.extensions?.code);
  }
  if (!response.ok || !answer?.key) throw new ApiError("The file was not uploaded. Try again in a moment.");
  return answer as Uploaded;
}
