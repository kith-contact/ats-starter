// "Set next step": what to do next with someone, and the day it is due. A
// lead and a person on a job each keep one in Kith ATS; the save is the
// caller's.
import { useState } from "react";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { Input } from "@epicbagel/saas-kit/primitives/input";

interface NextStepDialogProps {
  /** The step as it stands, and its day as YYYY-MM-DD. */
  step: string | null; day: string | null;
  description?: string;
  /** Saves. An empty step clears it, and its day with it. */
  onSave: (step: string | null, day: string | null) => Promise<unknown>;
  onClose: () => void;
}
export function NextStepDialog({ step, day, description, onSave, onClose }: NextStepDialogProps) {
  const [text, setText] = useState(step ?? "");
  const [date, setDate] = useState(day ?? "");
  return (
    <FormDialog title="Set next step" description={description} onSubmit={() => onSave(text.trim() || null, text.trim() && date ? date : null)} onClose={onClose}>
      <FormField label="Next step" htmlFor="next-step"><Input id="next-step" maxLength={300} autoFocus value={text} onChange={event => setText(event.target.value)} placeholder="Call about the offer…" /></FormField>
      <FormField label="Due" htmlFor="next-step-day"><Input id="next-step-day" type="date" value={date} onChange={event => setDate(event.target.value)} /></FormField>
    </FormDialog>
  );
}
