// "New contact": a few words about someone, typed, and Kith ATS reads them and
// fills in the record (name, title, company, where they are, what was said).
// Someone the workspace already holds is matched, not added twice.
//
// Kith ATS's own app also takes a CV here and a dictated note. A CV needs a
// route in server.mjs that passes the file on (see PARITY.md); dictation is
// refused to an app like this one.
import { useState } from "react";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Textarea } from "@epicbagel/saas-kit/primitives/textarea";
import { FormDialog } from "../../FormDialog";
import { addContact } from "./data";

export function AddContactDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (candidateId: string) => void }) {
  const [description, setDescription] = useState("");
  return (
    <FormDialog
      title="Add contact"
      description="Type a quick note about them. Kith ATS structures the rest."
      submitLabel="Add contact"
      canSubmit={!!description.trim()}
      onSubmit={async () => onAdded((await addContact(description.trim())).candidate.id)}
      onClose={onClose}
    >
      <FormField label="About them" htmlFor="contact-description" description="Who they are, where they work, how you know them, what they are looking for.">
        <Textarea id="contact-description" rows={6} autoFocus required value={description} onChange={event => setDescription(event.target.value)} placeholder="Maya Chen, VP Sales at Northwind in London. Met at SaaStr, open to a CRO role next year…" />
      </FormField>
    </FormDialog>
  );
}
