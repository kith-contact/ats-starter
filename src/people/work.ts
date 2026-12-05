// What a card may ask the job screen to do with a person. The job screen
// (src/pages/Job.tsx) makes one of these: each change is saved to Kith ATS,
// the lists are read again, and a failure is said at the top of the screen and
// rejects, so whatever asked can put itself back.
import type { Stage } from "../stages";
import type { Channel, Place } from "./data";

export interface Work {
  /** Opens the person view. */
  open: (place: Place) => void;
  /** Moves them to a stage. `reason` is kept for DECLINED: why they withdrew. */
  move: (place: Place, stage: Stage, reason?: string) => Promise<void>;
  /** Yes or No, with why. `contactedVia` on a Yes records a contact too. */
  decide: (place: Place, decision: "YES" | "NO", reason?: string, contactedVia?: Channel) => Promise<void>;
  /** No to several people at once, with one reason. Each is saved by itself, so one refusal does not undo the rest. */
  rejectMany: (places: Place[], reason: string) => Promise<void>;
  /** Records a contact on a channel, now. */
  contact: (place: Place, channel: Channel) => Promise<void>;
  /** Opens "Add to other project" for them. */
  transfer: (place: Place) => void;
  /** Says something went wrong, at the top of the screen. */
  say: (problem: string) => void;
}

export const CANNOT_REMOVE_CONTACT = "A contact stays on the record once it is logged. To take one off, open this person in Kith ATS.";
