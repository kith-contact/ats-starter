// "New contact", two ways: a few typed words about someone, or their CV. Kith
// ATS reads either and fills in the record (name, title, company, where they
// are; from a CV their career too, and the file is kept). Someone the
// workspace already holds is matched, not added twice.
//
// Kith ATS's own app also takes a dictated note here, which is refused to an
// app like this one.
import { useState } from "react";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { ChipTabs } from "@epicbagel/saas-kit/primitives/chip-tabs";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { FileDropzone } from "@epicbagel/saas-kit/primitives/file-dropzone";
import { Textarea } from "@epicbagel/saas-kit/primitives/textarea";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { DOCUMENT_TYPES, uploadFile } from "../../upload";
import { addContact, addContactFromCv } from "./data";

export function AddContactDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (candidateId: string) => void }) {
  const [way, setWay] = useState("words");
  const [description, setDescription] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  /** A dropped CV is sent at once: there is nothing else to fill in. */
  async function fromCv(file: File) {
    setProblem(null);
    try { onAdded((await addContactFromCv(await uploadFile(file, "CV"))).candidate.id); onClose(); }
    catch (caught) { setProblem(caught instanceof Error && caught.message ? caught.message : "The CV could not be read. Try again."); }
  }

  return (
    <FormDialog
      title="Add contact"
      description="Type a quick note or drop a CV. Kith ATS structures the rest."
      submitLabel="Add contact"
      canSubmit={way === "words" && !!description.trim()}
      onSubmit={async () => onAdded((await addContact(description.trim())).candidate.id)}
      onClose={onClose}
    >
      <ChipTabs label="How to add them" marginBottom="none" items={[{ id: "words", label: "Describe" }, { id: "cv", label: "Upload CV" }]} value={way} onChange={setWay} />
      {way === "words" ? (
        <FormField label="About them" htmlFor="contact-description" description="Who they are, where they work, how you know them, what they are looking for.">
          <Textarea id="contact-description" rows={6} autoFocus value={description} onChange={event => setDescription(event.target.value)} placeholder="Maya Chen, VP Sales at Northwind in London. Met at SaaStr, open to a CRO role next year…" />
        </FormField>
      ) : (
        <FileDropzone accept={DOCUMENT_TYPES} onFile={fromCv} label="Drop a CV here, or choose a file" description="PDF, Word, Markdown, text or HTML. 15 MB at most." busyLabel="Reading the CV…" />
      )}
      {problem ? <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert> : null}
    </FormDialog>
  );
}
