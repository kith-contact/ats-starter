// The shell for a small form: a dialog on a desktop and a sheet from the
// bottom on a phone, with the fields, the reason a save failed, and Cancel and
// Save. NewJobDialog in pages/Jobs.tsx shows how to use it.
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import {
  ResponsiveDialog, ResponsiveDialogBody, ResponsiveDialogContent, ResponsiveDialogDescription,
  ResponsiveDialogFooter, ResponsiveDialogHeader, ResponsiveDialogTitle,
} from "@epicbagel/saas-kit/primitives/responsive-dialog";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";

interface FormDialogProps {
  title: string;
  description?: ReactNode;
  /** The save button's words, such as "Open job". */
  submitLabel?: string;
  /** False keeps the save button off until the form can be sent. */
  canSubmit?: boolean;
  /** Saves. Resolve to close the dialog; throw to keep it open with the reason shown. */
  onSubmit: () => Promise<unknown>;
  onClose: () => void;
  /** The fields: a kit `FormField` round an `Input`, a `NativeSelect` or a `Textarea`. */
  children: ReactNode;
}

export function FormDialog({ title, description, submitLabel = "Save", canSubmit = true, onSubmit, onClose, children }: FormDialogProps) {
  const form = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That did not save. Try again.");
      setBusy(false);
    }
  }

  return (
    <ResponsiveDialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader align="start">
          <ResponsiveDialogTitle>{title}</ResponsiveDialogTitle>
          {description ? <ResponsiveDialogDescription>{description}</ResponsiveDialogDescription> : null}
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <form id={form} onSubmit={submit}>
            <Stack gap="md">
              {children}
              {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
            </Stack>
          </form>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" size="sm" form={form} disabled={busy || !canSubmit}>{busy ? "Saving…" : submitLabel}</Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
