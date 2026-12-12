// One person, opened from a job or from the Rolodex: a dialog on a desktop and a sheet on a phone.
//
//   the header    who they are, a verified email, how they arrived, the star, LinkedIn and the menu, and whether they are looking
//   Detail        why they are on this job, the decision and grade, notes, tags and every job they are on   person/DetailTab.tsx
//   Career        documents, where they have worked, and the facts on record                                person/CareerTab.tsx
//   Contact       who owns them and knows them, how to reach them, and how they have been contacted         person/ContactTab.tsx
//   Activity      the calls, messages and meetings logged with them, and a press to log one                 person/ActivityTab.tsx
//   Suggested roles, Signals, Outreach, Calls, Audit   one file each in person/
//   the foot      Yes and No, while nobody has decided on them for this job; after that, the stage
//
// It opens with what the card already held and reads the rest from Kith ATS.
// Every change is saved there, read back, and passed on to the job screen
// behind (`onChanged`) so its lists follow.
import { useState } from "react";
import { Archive, ArchiveRestore, Check, Share2 } from "lucide-react";
import { CandidateIconAction } from "@recruiteros/recruit-ui/recruit/candidate-header-actions";
import { CandidateStageSelect } from "@recruiteros/recruit-ui/recruit/candidate-stage-select";
import { CandidateActionMenu, CandidateDetailHeader, CandidateDetailTabs } from "@recruiteros/recruit-ui/recruit/candidate-detail-layout";
import { CandidateProfileDialog } from "@recruiteros/recruit-ui/recruit/candidate-profile-dialog";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Loading } from "@epicbagel/saas-kit/primitives/loading";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { PersonAvatar } from "@epicbagel/saas-kit/primitives/person-avatar";
import { useLoad } from "../api";
import { HAS_CLIENTS } from "../pages/Jobs";
import { STAGE_OPTIONS, type Stage } from "../stages";
import { When } from "../When";
import { CurrentCompany } from "./CurrentCompany";
import { decidePlace, loadProfile, movePlace, setArchived, setAvailability, type Availability, type OpenJob, type Person, type PlaceOnJob, type Profile } from "./data";
import { DecisionButtons } from "./Decide";
import { Favourite } from "./Favourite";
import { LinkedIn } from "./LinkedIn";
import { ActivityTab } from "./person/ActivityTab";
import { CareerTab } from "./person/CareerTab";
import { ContactTab } from "./person/ContactTab";
import { AuditTab } from "./person/AuditTab";
import { CallsTab } from "./person/CallsTab";
import { DetailTab } from "./person/DetailTab";
import { OutreachTab } from "./person/OutreachTab";
import { RolesTab } from "./person/RolesTab";
import { SignalsTab } from "./person/SignalsTab";
import { ShareDialog } from "./ShareDialog";

const TABS = [
  { value: "detail", label: "Detail" }, { value: "roles", label: "Suggested roles" }, { value: "signals", label: "Signals" }, { value: "career", label: "Career" },
  { value: "contact", label: "Contact" }, { value: "activity", label: "Activity" }, { value: "outreach", label: "Outreach" }, { value: "calls", label: "Calls" }, { value: "audit", label: "Audit" },
] as const;

/** Runs a change, reads the person again and tells the job screen. On failure it says why at the top of the dialog and rejects. */
export type Change = (what: string, save: () => Promise<unknown>) => Promise<void>;

/** What each tab is given. */
export interface PersonTabProps {
  person: Profile;
  /** The job the person was opened from, and their place on it. */
  job: { id: string; title: string };
  here: PlaceOnJob | undefined;
  /** The id of the teammate signed in, so their own notes and decisions read "You". Null when the app uses an API key. */
  me: string | null;
  /** Open jobs, for "Add to job". */
  openJobs: OpenJob[];
  change: Change;
  say: (problem: string) => void;
  onClose: () => void;
}

interface PersonDialogProps {
  /** The person as the card held them, shown while the rest is read. */
  candidate: Person;
  /** The job they were opened from. Left out (the Rolodex), nothing in the view is about one job. */
  job?: { id: string; title: string };
  onChanged: () => void;
  onClose: () => void;
}

// Whether someone is looking. "Open to work" is one press; the rest are in the list beside it.
const AVAILABILITY: { value: Availability; label: string }[] = [
  { value: "OPEN_TO_WORK", label: "Open to work" },
  { value: "OPEN_LATER", label: "Open later" },
  { value: "NOT_LOOKING", label: "Not looking" },
  { value: "UNKNOWN", label: "Unknown" },
];

/** What the tabs are given when the person was not opened from a job: no place on it (`here`) is ever found. */
const NO_JOB = { id: "", title: "" };

const VERIFIED_BY = { LINKEDIN: " by LinkedIn", MANUAL: " manually", PROVIDER: "" };

export function PersonDialog({ candidate, job, onChanged, onClose }: PersonDialogProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("detail");
  const [problem, setProblem] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const profile = useLoad(() => loadProfile(candidate.id), [candidate.id]);
  const person = profile.data?.person;
  const shown = person ?? candidate;
  const here = job ? person?.jobs.edges.find(edge => edge.node.job.id === job.id)?.node : undefined;

  const change: Change = async (what, save) => {
    setProblem(null);
    try {
      await save();
      await profile.reload();
      onChanged();
    } catch (caught) {
      setProblem(`${what} ${caught instanceof Error ? caught.message : ""}`);
      throw caught;
    }
  };
  const saveAvailability = (availability: Availability) => change("Their availability did not save.", () => setAvailability(candidate.id, availability)).catch(() => null);
  const tabProps = person ? { person, job: job ?? NO_JOB, here, me: profile.data?.me ?? null, openJobs: profile.data?.openJobs ?? [], change, say: setProblem, onClose } : null;

  return (
    <CandidateProfileDialog
      open
      onOpenChange={isOpen => { if (!isOpen) onClose(); }}
      accessibleTitle={shown.name}
      showClose={false}
      bodyClassName="p-0" // each section brings its own inset
      header={
        <>
          <CandidateDetailHeader
            avatar={<PersonAvatar name={shown.name} photoUrl={shown.photoUrl} size={56} decorative />}
            name={shown.name}
            verified={shown.isEmailVerified ? { label: "verified", title: `Email verified${person?.emailVerifiedBy ? VERIFIED_BY[person.emailVerifiedBy] : ""}` } : undefined}
            verifiedAt={person?.emailVerifiedAt ? <When value={person.emailVerifiedAt} prefix="verified " tone="subtle" /> : undefined}
            headline={shown.currentTitle || shown.currentCompany ? (
              <>{shown.currentTitle}{shown.currentTitle && shown.currentCompany ? " at " : null}<CurrentCompany candidateId={shown.id} company={shown.currentCompany} /></>
            ) : undefined}
            provenance={person ? <>{person.source ? `Sourced via ${person.source} · ` : null}added <When value={person.createdAt} tone="subtle" /></> : undefined}
            actions={
              <>
                <Favourite candidateId={shown.id} favouritedAt={shown.favouritedAt} idleTone="inherit" onChanged={onChanged} />
                <LinkedIn name={shown.name} url={shown.linkedinUrl} />
                {/* Showing someone to a client is for an agency with the "clients" module (kith.config.json). */}
                {HAS_CLIENTS ? <CandidateIconAction icon={Share2} title="Share profile" onClick={() => setSharing(true)} /> : null}
                {person ? (
                  <CandidateActionMenu items={[person.isArchived
                    ? { id: "restore", label: "Unarchive candidate", icon: ArchiveRestore, tone: "warning", onSelect: () => void change(`${person.name} was not unarchived.`, () => setArchived(person.id, false)).catch(() => null) }
                    : { id: "archive", label: "Archive candidate", icon: Archive, onSelect: () => void change(`${person.name} was not archived.`, () => setArchived(person.id, true)).catch(() => null) }]}
                  />
                ) : null}
              </>
            }
            onClose={onClose}
          />
          {person ? (
            <Stack direction="horizontal" align="center" gap="sm" paddingX="lg" paddingY="sm" border="bottom" wrap>
              <Text as="span" size="sm" tone="muted">Availability</Text>
              <Button size="sm" variant={person.availability === "OPEN_TO_WORK" ? "default" : "outline"} aria-pressed={person.availability === "OPEN_TO_WORK"} onClick={() => void saveAvailability(person.availability === "OPEN_TO_WORK" ? "UNKNOWN" : "OPEN_TO_WORK")}>
                {person.availability === "OPEN_TO_WORK" ? <Check /> : null}Open to work
              </Button>
              <NativeSelect aria-label="Change availability" value={person.availability} onChange={event => void saveAvailability(event.target.value as Availability)} options={AVAILABILITY} />
            </Stack>
          ) : null}
          <CandidateDetailTabs tabs={TABS} value={tab} onChange={setTab} />
        </>
      }
      // The foot: Yes and No for this job, until someone has decided. The stage is set from the Detail tab's list of jobs.
      footer={here && !here.decision && here.stage === "SOURCED" ? (
        <DecisionButtons
          stretch
          name={shown.name}
          signals={here.signals}
          onDecide={(decision, reason, alsoContacted) => decidePlace(here.id, decision, reason, alsoContacted ? "LINKEDIN" : undefined).then(() => { onChanged(); onClose(); })}
        />
      ) : here ? (
        <CandidateStageSelect<Stage> value={here.stage} options={STAGE_OPTIONS} title="Move stage" onChange={stage => void change(`${shown.name} was not moved.`, () => movePlace(here.id, stage)).catch(() => null)} />
      ) : undefined}
      footerLayout="fill"
    >
      {problem || profile.error ? <Alert variant="destructive"><AlertDescription>{problem || profile.error}</AlertDescription></Alert> : null}
      {!tabProps ? (profile.loading ? <Loading /> : null)
        : tab === "detail" ? <DetailTab {...tabProps} />
        : tab === "roles" ? <RolesTab {...tabProps} />
        : tab === "signals" ? <SignalsTab {...tabProps} />
        : tab === "career" ? <CareerTab {...tabProps} />
        : tab === "contact" ? <ContactTab {...tabProps} />
        : tab === "activity" ? <ActivityTab {...tabProps} />
        : tab === "outreach" ? <OutreachTab {...tabProps} />
        : tab === "calls" ? <CallsTab {...tabProps} onOpenRoles={() => setTab("roles")} />
        : <AuditTab {...tabProps} />}
      {sharing ? <ShareDialog person={shown} jobId={here ? job?.id : undefined} reason={here?.decision === "YES" ? here.decisionReason ?? undefined : undefined} onShared={() => void profile.reload()} onClose={() => setSharing(false)} /> : null}
    </CandidateProfileDialog>
  );
}
