// One person on a job, as the Review and Screen lists show them: who they are,
// where they work and for how long, when they were added, their grade, where
// they are, why they fit, the latest note, and the controls for the list they
// are in (Yes, No and "Add to other project" in Review; the next step, contact and rule out in Screen).
//
// Everyone gets every line that Kith ATS holds for them. Someone with no
// grade, no photo and no banner still shows a card of the same shape: their
// initials, a stock banner and "Grade —".
import { useState } from "react";
import { Mail } from "lucide-react";
import { CandidateHeaderActions, CandidateIconAction } from "@recruiteros/recruit-ui/recruit/candidate-header-actions";
import { CandidateQuote } from "@recruiteros/recruit-ui/recruit/candidate-quote";
import { CandidateReviewActionRow } from "@recruiteros/recruit-ui/recruit/candidate-review-action-row";
import { CandidateReviewCard, type CandidateReviewFact } from "@recruiteros/recruit-ui/recruit/candidate-review-card";
import { CandidateSelectableAvatar } from "@recruiteros/recruit-ui/recruit/candidate-selectable-avatar";
import { CandidateStageActions } from "@recruiteros/recruit-ui/recruit/candidate-stage-actions";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Image } from "@epicbagel/saas-kit/primitives/image";
import { PersonAvatar } from "@epicbagel/saas-kit/primitives/person-avatar";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { GRADES, gradeWords } from "../grades";
import { nextSteps, type Stage } from "../stages";
import { When } from "../When";
import { byLatest, channelLabel, ContactedMenu } from "./Contacted";
import { CurrentCompany } from "./CurrentCompany";
import type { Place } from "./data";
import { DecisionButtons, WhySheet } from "./Decide";
import { Favourite } from "./Favourite";
import { LinkedIn } from "./LinkedIn";
import { CANNOT_REMOVE_CONTACT, type Work } from "./work";

/** "London, England, United Kingdom" as "London, England". */
export const shortLocation = (location: string) => location.split(",").map(part => part.trim()).slice(0, 2).join(", ");

/** The one line that says why they fit: the summary's first point, else Kith's first reason for them, else the note they were added with. */
function why(place: Place) {
  return place.summary?.[0]?.text ?? (place.signals.find(signal => signal.sentiment === "GREEN") ?? place.signals[0])?.text ?? place.notes?.trim() ?? null;
}
/** What a note's `source` is called under the quote. */
const noteSource = (source: string) => ({ typed_note: "typed", voice_note: "voice", kith: "Kith" })[source] ?? source.replace(/_/g, " ");

interface ReviewCardProps {
  place: Place;
  /** "review": Yes and No. "screen": the next step, contact, rule out and withdrew. */
  mode: "review" | "screen";
  work: Work;
  /** In the Review list, while nobody has decided on them: their face is a tick box, to rule several people out at once. */
  selection?: { selected: boolean; onToggle: () => void };
}

export function ReviewCard({ place, mode, work, selection }: ReviewCardProps) {
  const person = place.candidate;
  const decided = !!place.decision;
  const reason = why(place);
  const [asking, setAsking] = useState<"no" | "declined" | null>(null);

  // ─── THE LINES ────────────────────────────────────────────────────────────
  // In this order. Add one with { label, value }; a line with nothing to say is left out.
  const facts: CandidateReviewFact[] = [];
  if (person.currentCompany) facts.push({ label: "Company", value: <CurrentCompany candidateId={person.id} company={person.currentCompany} startDate={person.employments.edges[0]?.node.startDate} tone="inherit" /> });
  facts.push({ label: "Sourced", value: <When value={place.createdAt} size="sm" /> });
  facts.push({ label: "Grade", value: <Text as="span" variant="inherit" weight="medium" tone={place.grade ? GRADES[place.grade].text : "inherit"}>{gradeWords(place.grade)}</Text> });
  if (person.location) facts.push({ label: "Location", value: shortLocation(person.location) });
  if (decided && mode === "review") {
    facts.push({ label: "Decision", value: place.decision === "YES" ? <Text as="span" variant="inherit" weight="medium" tone="success">Yes</Text> : place.decision === "NO" ? <Text as="span" variant="inherit" weight="medium" tone="destructive">No</Text> : <Text as="span" variant="inherit" tone="muted">Skipped</Text> });
  }
  if (mode === "screen") {
    if (place.decision === "YES" && place.decisionReason) facts.push({ label: "Your yes", value: <Text as="span" variant="inherit" size="sm" tone="success">{place.decisionReason}</Text> });
    if (place.contactChannels.length) {
      facts.push({ label: "Contacted", value: <Text as="span" variant="inherit" size="sm">{byLatest(place.contactChannels).map((contact, index) => <span key={contact.channel}>{index ? " · " : ""}{channelLabel(contact.channel)} <When value={contact.lastContactedAt} /></span>)}</Text> });
    } else if (place.contactedAt) {
      facts.push({ label: "Contacted", value: <When value={place.contactedAt} size="sm" /> });
    }
    if (place.repliedAt) facts.push({ label: "Replied", value: <When value={place.repliedAt} size="sm" /> });
    if (place.viewerConnectedAt) facts.push({ label: "Connection", value: <Text as="span" variant="inherit" size="sm"><Text as="span" variant="inherit" weight="medium" tone="success">1st</Text> · <When value={place.viewerConnectedAt} prefix="since " tone="muted" /></Text> });
  }

  const steps = nextSteps(place.stage);
  return (
    <CandidateReviewCard
      name={person.name}
      avatar={selection && !place.decision
        ? <CandidateSelectableAvatar selected={selection.selected} onToggle={selection.onToggle} label={`Select ${person.name}`}><PersonAvatar name={person.name} photoUrl={person.photoUrl} size={48} /></CandidateSelectableAvatar>
        : <PersonAvatar name={person.name} photoUrl={person.photoUrl} size={48} />}
      // Their own banner, or (left undefined) the stock one, so every card in the list is the same height.
      cover={person.bannerUrl ? <Image src={person.bannerUrl} alt="" width="full" fit="cover" loading="lazy" /> : undefined}
      coverSize="compact"
      headline={person.currentTitle ?? undefined}
      headerActions={
        <CandidateHeaderActions>
          <Favourite candidateId={person.id} favouritedAt={person.favouritedAt} />
          {person.email ? <CandidateIconAction icon={Mail} title={`Email ${person.email}`} onClick={() => { window.location.href = `mailto:${person.email}`; }} /> : null}
          <LinkedIn name={person.name} url={person.linkedinUrl} size="lg" />
        </CandidateHeaderActions>
      }
      beforeFacts={place.latestNote?.text ? (
        <CandidateQuote attribution={noteSource(place.latestNote.source)} collapsible={{ lines: 3, threshold: 180, moreLabel: "Show more", lessLabel: "Show less" }}>{place.latestNote.text}</CandidateQuote>
      ) : undefined}
      facts={facts}
      insight={reason ? { label: "Why", value: <Text as="span" variant="inherit" size="sm">{reason}</Text> } : undefined}
      actions={mode === "review" ? (
        <CandidateReviewActionRow isolateClicks trailing={<Button variant="quiet" size="sm" onClick={() => work.transfer(place)}>Add to other project</Button>}>
          {decided ? null : <DecisionButtons name={person.name} signals={place.signals} onDecide={(decision, why, alsoContacted) => work.decide(place, decision, why, alsoContacted ? "LINKEDIN" : undefined)} />}
        </CandidateReviewActionRow>
      ) : (
        <>
          <CandidateReviewActionRow>
            <CandidateStageActions<Stage>
              advance={steps.next ? { label: steps.next.label, outline: steps.next.logs, onAdvance: () => void work.move(place, steps.next.to).catch(() => null) } : undefined}
              moveOptions={steps.later}
              onMove={stage => void work.move(place, stage).catch(() => null)}
              contact={<ContactedMenu compact contacts={place.contactChannels} onContact={channel => void work.contact(place, channel).catch(() => null)} onCannotRemove={() => work.say(CANNOT_REMOVE_CONTACT)} />}
              onRequestReject={place.stage === "REJECTED" ? undefined : () => setAsking("no")}
              onRequestDecline={place.stage === "DECLINED" ? undefined : () => setAsking("declined")}
            />
          </CandidateReviewActionRow>
          <WhySheet asking={asking} name={person.name} signals={place.signals} onClose={() => setAsking(null)} onConfirm={why => (asking === "no" ? work.decide(place, "NO", why) : work.move(place, "DECLINED", why))} />
        </>
      )}
      subdued={decided && mode === "review"}
      onSelect={() => work.open(place)}
      selectLabel={`Open ${person.name}`}
    />
  );
}
