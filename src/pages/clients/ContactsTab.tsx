// A client's Contacts tab: the people you work with there, searchable, each
// with how to reach them. "Add contact" and a card's "Edit" open the same form.
import { useState } from "react";
import { ContactRound, Plus } from "lucide-react";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Card } from "@epicbagel/saas-kit/primitives/card";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { ResourceList } from "@epicbagel/saas-kit/primitives/resource-list";
import { Section } from "@epicbagel/saas-kit/primitives/section";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import type { ClientTabProps } from "./Client";
import { saveContact, type Contact, type ContactFields } from "./data";

const found = (contact: Contact, query: string) => [contact.name, contact.role, contact.email, contact.phone].filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase());

export function ContactsTab({ client, reload }: ClientTabProps) {
  /** The contact being edited, "new" for the add form, or null. */
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  return (
    <>
      <ResourceList<Contact>
        title="Contacts"
        showTitle={false}
        variant="flush"
        data={client.contacts}
        loading={false}
        error={null}
        refetch={() => void reload()}
        filterSchema={[]}
        filters={{}}
        onFiltersChange={() => {}}
        showFilters={false}
        showViewToggle={false}
        hideControlsWhenEmpty
        searchPlaceholder="Search contacts…"
        searchPredicate={found}
        actions={<Button size="sm" variant="outline" onClick={() => setEditing("new")}><Plus />Add contact</Button>}
        renderItem={contact => (
          <Card key={contact.id} padding="lg">
            <Section title={contact.name} action={<Button size="sm" variant="ghost" aria-label={`Edit ${contact.name}`} onClick={() => setEditing(contact)}>Edit</Button>}>
              <Stack gap="xs" minWidth="zero">
                {contact.role ? <Text size="sm" tone="muted">{contact.role}</Text> : null}
                {contact.email ? <Anchor variant="text" href={`mailto:${contact.email}`} className="break-all">{contact.email}</Anchor> : null}
                {contact.phone ? <Text size="sm">{contact.phone}</Text> : null}
                {contact.linkedinUrl ? <Anchor variant="text" href={contact.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</Anchor> : null}
              </Stack>
            </Section>
          </Card>
        )}
        renderEmpty={() => client.contacts.length
          ? <EmptyState variant="search" size="md" icon={ContactRound} title="No contacts match this view" description="Try another filter or search." />
          : <EmptyState variant="empty" size="md" icon={ContactRound} title="No contacts yet" description="Add the people you work with at this company." action={{ label: "Add contact", onClick: () => setEditing("new") }} />}
      />
      {editing ? <ContactDialog companyId={client.id} contact={editing === "new" ? undefined : editing} onSaved={reload} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function ContactDialog({ companyId, contact, onSaved, onClose }: { companyId: string; contact?: Contact; onSaved: () => Promise<void>; onClose: () => void }) {
  const [fields, setFields] = useState<ContactFields>({ name: contact?.name ?? "", role: contact?.role ?? "", email: contact?.email ?? "", phone: contact?.phone ?? "", linkedinUrl: contact?.linkedinUrl ?? "" });
  const field = (name: keyof ContactFields, label: string, type = "text") => (
    <FormField label={label} htmlFor={`contact-${name}`}>
      <Input id={`contact-${name}`} type={type} required={name === "name"} autoFocus={name === "name"} value={fields[name]} onChange={event => setFields({ ...fields, [name]: event.target.value })} />
    </FormField>
  );
  return (
    <FormDialog title={contact ? "Edit contact" : "Add contact"} description="A person you work with at this company." submitLabel="Save contact" canSubmit={!!fields.name.trim()} onSubmit={async () => { await saveContact(companyId, fields, contact?.id); await onSaved(); }} onClose={onClose}>
      {field("name", "Name")}
      {field("role", "Role")}
      {field("email", "Email", "email")}
      {field("phone", "Phone")}
      {field("linkedinUrl", "LinkedIn URL", "url")}
    </FormDialog>
  );
}
