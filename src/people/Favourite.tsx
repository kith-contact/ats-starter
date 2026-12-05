// The star that marks a person exceptional for the whole workspace. It turns
// at once and goes back if Kith ATS refuses the change.
import { useState } from "react";
import { CandidateFavouriteButton } from "@recruiteros/recruit-ui/recruit/candidate-favourite-button";
import { setFavourite } from "./data";

interface FavouriteProps {
  candidateId: string;
  favouritedAt: string | null;
  /** "inherit" takes the colour of the icons beside it, as in the person view's header. */
  idleTone?: "muted" | "inherit";
  onChanged?: () => void;
}

export function Favourite({ candidateId, favouritedAt, idleTone, onChanged }: FavouriteProps) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const favourite = chosen ?? !!favouritedAt;
  async function toggle() {
    setChosen(!favourite);
    try {
      await setFavourite(candidateId, !favourite);
      onChanged?.();
    } catch {
      setChosen(favourite);
    }
  }
  return <CandidateFavouriteButton favourited={favourite} idleTone={idleTone} onToggle={() => void toggle()} />;
}
