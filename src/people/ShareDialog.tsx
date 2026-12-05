// "Share profile": makes a link that shows this person to a client, named or
// blind, with a note. Kith ATS serves the page behind the link; this app only
// makes it and shows it. One link is kept for each of named and blind (for the
// job in view): opening the dialog again finds it and changes its note.
//
// Kith ATS's own app can also record a voice note here. That needs a file sent
// to storage and a transcript, which an app like this cannot make.
import { useState } from "react";
import { CandidateShareDialog } from "@recruiteros/recruit-ui/recruit/candidate-share-dialog";
import { PersonAvatar } from "@epicbagel/saas-kit/primitives/person-avatar";
import { useLoad } from "../api";
import { createShare, loadShares, updateShare, type Person } from "./data";

interface ShareDialogProps {
  person: Pick<Person, "id" | "name" | "photoUrl" | "currentTitle" | "currentCompany">;
  /** The job in view, when there is one: the page then shows how they fit it. */
  jobId?: string;
  /** Why they were a Yes for that job, shown at the top of the dialog. */
  reason?: string;
  onShared: () => void;
  onClose: () => void;
}

export function ShareDialog({ person, jobId, reason, onShared, onClose }: ShareDialogProps) {
  const shares = useLoad(() => loadShares(person.id), [person.id]);
  const [choices, setChoices] = useState({ anonymised: false, note: "" });
  const [touched, setTouched] = useState(false);
  /** The live link for this choice of named or blind, if one was made before. */
  const existing = shares.data?.find(share => share.status === "ACTIVE" && share.isAnonymised === choices.anonymised && (share.job?.id ?? undefined) === jobId);
  const note = touched ? choices.note : existing?.clientNote ?? "";

  return (
    <CandidateShareDialog
      open
      onOpenChange={open => { if (!open) onClose(); }}
      candidateName={person.name}
      avatar={<PersonAvatar name={person.name} photoUrl={person.photoUrl} size={44} decorative />}
      headline={[person.currentTitle, person.currentCompany].filter(Boolean).join(" · ") || undefined}
      reason={reason}
      anonymisable
      note
      noteMaxLength={5000}
      copyOnShare
      choices={{ anonymised: choices.anonymised, note }}
      onChoicesChange={next => { setTouched(next.anonymised === choices.anonymised); setChoices({ anonymised: next.anonymised, note: next.note }); }}
      url={existing?.url ?? null}
      onShare={async chosen => {
        const share = existing ? await updateShare(existing.id, chosen.note) : await createShare(person.id, jobId, chosen.anonymised, chosen.note);
        await shares.reload();
        onShared();
        return share.url;
      }}
      labels={{ title: name => `Share ${name}'s profile`, reason: "Your yes", named: "Named profile", namedDescription: "Shows their name, photo and employers. Contact details and salary stay private.", anonymised: "Blind profile", anonymisedDescription: "Masks their name and employers until you choose to reveal them.", note: "A note for the client", notePlaceholder: "Why should the client meet this person?", link: "Client link", noteDescription: "Optional. It shows above the profile, and a copy is kept in the candidate's notes." }}
    />
  );
}
