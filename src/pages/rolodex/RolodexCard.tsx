// One person in the Rolodex: who they are and where they work, what they are
// to you (placed, a client, a lead), the newest signal about them, whether
// they are looking, their rating and place on the job that fits them best,
// the last contact with them, the first role suggested for them, and the note
// that says most about them. Recruit UI's CandidateRelationshipCard
// draws it; this file decides what goes in each part.
import { CandidateGradeBadge } from "@recruiteros/recruit-ui/recruit/candidate-grade";
import { CandidateRelationshipCard, type CandidateRelationshipFact } from "@recruiteros/recruit-ui/recruit/candidate-relationship-card";
import { CandidateSignalMenu } from "@recruiteros/recruit-ui/recruit/candidate-signal-menu";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Image } from "@epicbagel/saas-kit/primitives/image";
import { PersonAvatar } from "@epicbagel/saas-kit/primitives/person-avatar";
import { gradeBadge, gradeWords, type Grade } from "../../grades";
import { CurrentCompany } from "../../people/CurrentCompany";
import { Favourite } from "../../people/Favourite";
import { LinkedIn } from "../../people/LinkedIn";
import { stageLabel } from "../../stages";
import { When } from "../../When";
import { lastContactLine } from "../activity/data";
import type { CardPlace, RolodexPerson } from "./data";
import { AVAILABILITY } from "./filters";
import { signalSteps, signalSummary, type Signal, type SignalStep } from "./signals";

/** The job that leads the card: the one they score best on. */
const leading = (places: CardPlace[]) => [...places].sort((a, b) => (b.adjustedScore ?? b.score ?? -1) - (a.adjustedScore ?? a.score ?? -1))[0] as CardPlace | undefined;
const jobName = (place: CardPlace) => (place.job.companyName ? `${place.job.companyName} — ${place.job.title}` : place.job.title);
/** A suggested role's letter, from its score: A from 80, B from 65, otherwise C. */
const letterFor = (score: number | null): Grade | null => (score === null ? null : score >= 80 ? "A" : score >= 65 ? "B" : "C");

/** The note at the foot: the one kept on the person, else why they were decided on, else why they were put on the job. */
function noteFor(person: RolodexPerson, place: CardPlace | undefined) {
  if (person.notes?.trim()) return { heading: "Recruiter note", text: person.notes.trim() };
  if (place?.decisionReason?.trim()) return { heading: place.decidedBy ? `${place.decidedBy.name} left a comment` : "Recruiter note", date: place.decidedAt ? <When value={place.decidedAt} size="xs" tone="muted" /> : undefined, text: place.decisionReason.trim() };
  if (place?.notes?.trim()) return { heading: "Recruiter note", text: place.notes.trim() };
  return undefined;
}

interface RolodexCardProps {
  person: RolodexPerson;
  /** The signals about them, most urgent first. */
  signals: Signal[];
  /** True while a change to a signal saves. */
  signalBusy: boolean;
  onSignal: (signal: Signal, step: SignalStep) => void;
  selected: boolean;
  onOpen: () => void;
  onChanged: () => void;
}

export function RolodexCard({ person, signals, signalBusy, onSignal, selected, onOpen, onChanged }: RolodexCardProps) {
  const place = leading(person.places);
  const signal = signals[0];
  const role = person.suggestedRoles[0];
  const letter = role ? letterFor(role.score) : null;

  // ─── THE FACTS ────────────────────────────────────────────────────────────
  const facts: CandidateRelationshipFact[] = [
    ...(person.availability !== "UNKNOWN" ? [{ id: "availability", label: "Availability", value: AVAILABILITY[person.availability], detail: person.availabilityFollowUpOn ? `Follow up ${person.availabilityFollowUpOn}` : undefined }] : []),
    { id: "rating", label: "Rating", value: place?.grade ? gradeWords(place.grade) : "Not rated", detail: place?.confidence ? `${place.confidence[0]}${place.confidence.slice(1).toLowerCase()} confidence` : undefined },
    { id: "pipeline", label: "Pipeline", value: place ? stageLabel(place.stage) : "Not on a job", detail: place ? jobName(place) : undefined },
    { id: "last-contact", label: "Last contact", value: person.lastContact ? lastContactLine(person.lastContact) : "No contact yet", detail: person.lastContact ? <When value={person.lastContact.occurredAt} size="xs" /> : undefined },
  ];

  // ─── WHAT THEY ARE TO YOU ─────────────────────────────────────────────────
  // Placed: at the last stage of a job. Client or Lead: a contact at a company you work for, or want to.
  const relationship = person.person?.isClientContact ? person.person.company?.relationship : null;
  const tags = [
    ...(person.places.some(one => one.stage === "HIRED") ? [<Badge key="placed" variant="success" size="compact">{stageLabel("HIRED")}</Badge>] : []),
    ...(relationship === "CLIENT" ? [<Badge key="client" variant="primary" size="compact">Client</Badge>] : []),
    ...(relationship === "LEAD" ? [<Badge key="lead" variant="outline" size="compact">Lead</Badge>] : []),
  ];

  return (
    <CandidateRelationshipCard
      name={person.name}
      avatar={<PersonAvatar name={person.name} photoUrl={person.photoUrl} size={40} />}
      // Their own banner, or (left undefined) the stock one, so every card is the same height.
      cover={person.bannerUrl ? <Image src={person.bannerUrl} alt="" width="full" fit="cover" loading="lazy" /> : undefined}
      coverSize="compact"
      verified={person.isEmailVerified}
      headline={person.currentTitle}
      company={person.currentCompany ? <CurrentCompany candidateId={person.id} company={person.currentCompany} startDate={person.employments.edges[0]?.node.startDate} /> : undefined}
      location={person.location}
      tags={tags.length ? tags : undefined}
      actions={
        <>
          <Favourite candidateId={person.id} favouritedAt={person.favouritedAt} onChanged={onChanged} />
          <LinkedIn name={person.name} url={person.linkedinUrl} />
        </>
      }
      signal={signal ? {
        label: "Signal",
        summary: signalSummary(signal),
        more: signals.length > 1 ? `+${signals.length - 1} more ${signals.length === 2 ? "signal" : "signals"}` : undefined,
        actions: <CandidateSignalMenu items={signalSteps(signal)} disabled={signalBusy} onSelect={step => onSignal(signal, step)} />,
      } : undefined}
      facts={facts}
      suggestion={role ? {
        label: "Suggested roles",
        primary: role.label,
        grade: letter ? <CandidateGradeBadge {...gradeBadge(letter)} showLabel={false} size="micro-compact" /> : undefined,
        more: person.suggestedRoles.length > 1 ? { value: `+${person.suggestedRoles.length - 1}`, title: `${person.suggestedRoles.length - 1} more recommended jobs` } : undefined,
        onOpen,
      } : undefined}
      note={noteFor(person, place)}
      selected={selected}
      onSelect={onOpen}
    />
  );
}
