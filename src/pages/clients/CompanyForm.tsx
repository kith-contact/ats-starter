// A company's details as fields: the "Add company" dialog and a client's
// Overview tab both draw them from here, so the two never drift apart.
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { Textarea } from "@epicbagel/saas-kit/primitives/textarea";
import { RELATIONSHIPS, type Client, type CompanyFields } from "./data";

export const NEW_COMPANY: CompanyFields = { name: "", relationship: "LEAD", website: "", sector: "", location: "", notes: "" };
export const fieldsOf = (client: Client): CompanyFields => ({ name: client.name, relationship: client.relationship ?? "LEAD", website: client.website ?? "", sector: client.sector ?? "", location: client.location ?? "", notes: client.notes ?? "" });

export function CompanyFieldset({ fields, onChange, autoFocus = false }: { fields: CompanyFields; onChange: (fields: CompanyFields) => void; autoFocus?: boolean }) {
  const set = (name: keyof CompanyFields) => (event: { target: { value: string } }) => onChange({ ...fields, [name]: event.target.value });
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Company name" htmlFor="company-name"><Input id="company-name" required maxLength={300} autoFocus={autoFocus} value={fields.name} onChange={set("name")} /></FormField>
        <FormField label="Relationship" htmlFor="company-relationship">
          <NativeSelect id="company-relationship" value={fields.relationship} onChange={set("relationship")} options={Object.entries(RELATIONSHIPS).map(([value, label]) => ({ value, label }))} />
        </FormField>
      </div>
      <FormField label="Website" htmlFor="company-website"><Input id="company-website" type="url" placeholder="https://company.com" value={fields.website} onChange={set("website")} /></FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Sector" htmlFor="company-sector"><Input id="company-sector" value={fields.sector} onChange={set("sector")} /></FormField>
        <FormField label="Location" htmlFor="company-location"><Input id="company-location" value={fields.location} onChange={set("location")} /></FormField>
      </div>
      <FormField label="Notes" htmlFor="company-notes"><Textarea id="company-notes" rows={4} maxLength={10000} placeholder="Add context about this relationship…" value={fields.notes} onChange={set("notes")} /></FormField>
    </>
  );
}
