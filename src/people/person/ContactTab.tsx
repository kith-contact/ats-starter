// The person view's third tab: who on the team owns and knows them, how to
// reach them, how they have been contacted about this job, and a few details.
import { Briefcase, ExternalLink } from "lucide-react";
import { CandidateChannelLog, CandidateContactDetails, CandidateDefinitionSection } from "@recruiteros/recruit-ui/recruit/candidate-contact-details";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Icon } from "@epicbagel/saas-kit/primitives/icon";
import { Phone } from "@epicbagel/saas-kit/primitives/phone";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { When } from "../../When";
import { byLatest, channelLabel, ContactedMenu } from "../Contacted";
import { recordContact } from "../data";
import type { PersonTabProps } from "../PersonDialog";
import { CANNOT_REMOVE_CONTACT } from "../work";

export function ContactTab({ person, job, here, change, say }: PersonTabProps) {
  const knownBy = person.knownBy.edges.map(edge => edge.node);
  return (
    <>
      {/* Who owns them and who knows them, to read. Kith ATS's own app lets you set both here; that control is not in the
          kits yet. When it is, it replaces this section (the changes are `assignCandidate` and `addCandidateRelationship`). */}
      <CandidateDefinitionSection
        title="Team"
        border="bottom"
        items={[
          { id: "owner", label: "Owner", value: person.owner?.name ?? <Text as="span" variant="inherit" tone="muted">Unassigned</Text> },
          { id: "known", label: "Known by", value: knownBy.length ? knownBy.map(known => [known.user?.name ?? "A former teammate", known.relationship].filter(Boolean).join(" · ")).join("; ") : <Text as="span" variant="inherit" tone="muted">No one on the team yet</Text> },
        ]}
      />
      <CandidateContactDetails
        email={person.email}
        emailVerified={person.isEmailVerified}
        phone={person.phone ? <Phone value={person.phone} tone="primary" /> : undefined}
        profileUrl={person.linkedinUrl}
        location={person.location}
        labels={{ profile: "LinkedIn" }}
      />
      {/* The record of outreach for this job: which channels, and how recently. */}
      {here ? (
        <CandidateChannelLog
          title={`Outreach: ${job.title}`}
          entries={byLatest(here.contactChannels).map(contact => ({ id: contact.channel, label: channelLabel(contact.channel), when: <When value={contact.lastContactedAt} /> }))}
          empty={{ title: "No outreach logged yet", description: "Log a channel below when you contact them for this job." }}
          control={<ContactedMenu contacts={here.contactChannels} onContact={channel => void change("The contact was not recorded.", () => recordContact(here.id, channel)).catch(() => null)} onCannotRemove={() => say(CANNOT_REMOVE_CONTACT)} />}
        />
      ) : null}
      <CandidateDefinitionSection
        title="Details"
        items={[
          { id: "experience", label: "Experience", value: person.yearsExperience != null ? <Text as="span" variant="inherit" display="inline-flex"><Icon icon={Briefcase} size="xs" tone="muted" />{person.yearsExperience} years</Text> : null },
          { id: "salary", label: "Salary", value: person.salary },
          // The link to an uploaded CV works for two minutes after the person is read; opening the person again makes a fresh one.
          { id: "cv", label: "CV", value: person.cvUrl ? <Anchor href={person.cvUrl} target="_blank" rel="noopener noreferrer" variant="text" display="inline-flex">Download CV <Icon icon={ExternalLink} size="xs" /></Anchor> : null },
        ]}
      />
    </>
  );
}
