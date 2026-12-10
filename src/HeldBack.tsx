// The thin line under the header while Kith ATS has this app waiting.
//
// Kith ATS allows each person so many requests a minute. A screen that reads
// a lot at once can pass that, and then every request waits until Kith ATS
// takes them again (src/api.ts, "One gate for every request"). Nothing has
// failed: the screen is still loading, and this says so, with how long is
// left. A wait of a second or two shows nothing.
import { ContextBar } from "@epicbagel/saas-kit/primitives/context-bar";
import { useIsMobile } from "@epicbagel/saas-kit/hooks/use-mobile";
import { useHeldBack } from "./api";

export function HeldBack() {
  const seconds = useHeldBack();
  const isMobile = useIsMobile();
  if (seconds < 3) return null;
  return (
    <ContextBar tone="muted" label="Waiting">
      {/* A phone's bar has room for the count alone. */}
      <span role="status">{isMobile ? `Carries on in ${seconds} seconds.` : `This app has asked Kith ATS for a lot in the last minute. It carries on in ${seconds} seconds.`}</span>
    </ContextBar>
  );
}
