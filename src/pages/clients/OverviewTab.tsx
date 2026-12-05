// A client's Overview tab: the company's details, changed in place, with when
// something last happened and when the company was added.
import { useState, type FormEvent } from "react";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Card } from "@epicbagel/saas-kit/primitives/card";
import { Section } from "@epicbagel/saas-kit/primitives/section";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { When } from "../../When";
import type { ClientTabProps } from "./Client";
import { CompanyFieldset, fieldsOf } from "./CompanyForm";
import { lastActivity, updateCompany } from "./data";

export function OverviewTab({ client, reload, say }: ClientTabProps) {
  const [fields, setFields] = useState(() => fieldsOf(client));
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const changed = JSON.stringify(fields) !== JSON.stringify(fieldsOf(client));

  async function save(event: FormEvent) {
    event.preventDefault();
    setState("saving");
    say(null);
    try { await updateCompany(client, fields); await reload(); setState("saved"); }
    catch (caught) { say(caught instanceof Error && caught.message ? caught.message : "Could not save. Please try again."); setState("idle"); }
  }

  return (
    <Card padding="lg">
      <Section title="Company details">
        <form onSubmit={save}>
          <Stack gap="md">
            <CompanyFieldset fields={fields} onChange={next => { setFields(next); setState("idle"); }} />
            <Text size="xs" tone="muted">Last activity: <When value={lastActivity(client)} /> · Added: <When value={client.createdAt} /></Text>
            <Stack direction="horizontal" gap="sm" align="center">
              <Button type="submit" size="sm" disabled={!changed || !fields.name.trim() || state === "saving"}>{state === "saving" ? "Saving…" : "Save changes"}</Button>
              {state === "saved" && !changed ? <Text as="span" size="sm" tone="muted" role="status">Changes saved.</Text> : null}
            </Stack>
          </Stack>
        </form>
      </Section>
    </Card>
  );
}
