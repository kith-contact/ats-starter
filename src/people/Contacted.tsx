// "Contacted via": the record of which channels a person was reached on for a
// job, and when. Picking a channel records a contact now (picking it again
// means "chased"), and a first contact moves someone new or longlisted on to
// contacted: Kith ATS does that.
import { CandidateContactChannelsMenu } from "@recruiteros/recruit-ui/recruit/candidate-contact-channels-menu";
import { When } from "../When";
import type { Channel, Contact } from "./data";

export const CHANNELS: { id: Channel; label: string }[] = [
  { id: "LINKEDIN", label: "LinkedIn" },
  { id: "EMAIL", label: "Email" },
  { id: "PHONE", label: "Phone" },
  { id: "WHATSAPP", label: "WhatsApp" },
];
export const channelLabel = (channel: string) => CHANNELS.find(option => option.id === channel)?.label ?? channel;
/** Newest first. */
export const byLatest = (contacts: Contact[]) => [...contacts].sort((a, b) => b.lastContactedAt.localeCompare(a.lastContactedAt));

interface ContactedMenuProps {
  contacts: Contact[];
  /** The short "Via" button, for a card's action row. */
  compact?: boolean;
  onContact: (channel: Channel) => void;
  /** Kith ATS lets an app record a contact, not take one off: this says so to the person. */
  onCannotRemove: () => void;
}

export function ContactedMenu({ contacts, compact, onContact, onCannotRemove }: ContactedMenuProps) {
  return (
    <CandidateContactChannelsMenu
      options={CHANNELS}
      touched={Object.fromEntries(contacts.map(contact => [contact.channel, <When value={contact.lastContactedAt} tone="muted" />]))}
      compact={compact}
      onTouch={channel => onContact(channel as Channel)}
      onRemove={onCannotRemove}
    />
  );
}
