// The thin notice that a newer Kith ATS starter is out, and the way to bring
// it into this app with Claude Code.
//
// This app was made from the starter (a public repository that keeps
// changing), and starter.json at the top of the project says which release of
// it the app is up to date with. The app's server compares that with the
// starter's releases (POST /api/starter, server.mjs "4c. Starter updates"),
// and while there is a newer one this file shows:
//
//   StarterUpdate   the notice under the header (src/App.tsx): what is out,
//                   "What's new" (each release's changes, in a dialog),
//                   "Copy update prompt" and a way to hide it
//   updatePrompt    the words "Copy update prompt" copies: get the starter,
//                   read what changed, bring in what fits, then set
//                   starter.json to the new release, which is what makes the
//                   notice go
//
// Hiding it is remembered in this browser only, per release: it comes back
// when the next release is out. A failed read shows nothing at all.
import { useState } from "react";
import { X } from "lucide-react";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { ContextBar } from "@epicbagel/saas-kit/primitives/context-bar";
import { CopyBlock } from "@epicbagel/saas-kit/primitives/copy-block";
import { CopyButton } from "@epicbagel/saas-kit/primitives/copy-button";
import { List, ListItem } from "@epicbagel/saas-kit/primitives/list";
import {
  ResponsiveDialog, ResponsiveDialogBody, ResponsiveDialogContent, ResponsiveDialogDescription,
  ResponsiveDialogHeader, ResponsiveDialogTitle,
} from "@epicbagel/saas-kit/primitives/responsive-dialog";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { useDismissed } from "@epicbagel/saas-kit/hooks/use-dismissed";
import { useIsMobile } from "@epicbagel/saas-kit/hooks/use-mobile";
import { post, useLoad } from "./api";
import { useFacts, type PromptFacts } from "./StartInClaude";
import { When } from "./When";

/** The starter, as the prompt names it: where Claude Code gets the new release from. */
const STARTER_REPO = "https://github.com/kith-contact/ats-starter.git";

export interface StarterRelease {
  /** Such as "1.2.0". The starter tags each one `starter-v1.2.0`. */
  version: string;
  /** The day it came out, "2026-12-09", when the starter says. */
  date: string | null;
  /** One line on what it is. */
  title: string;
  /** What changed, a line each, in a recruiter's words. */
  changes: string[];
}

/** What POST /api/starter answers: this app's release, the newest one out, and every release in between, newest first. */
interface StarterUpdates {
  version: string | null;
  latest: string | null;
  releases: StarterRelease[];
}

/**
 * The prompt to paste into Claude Code. It names the two releases and says
 * the three things Claude could not work out alone: the app shares no git
 * history with the starter (it was copied from it), the starter tags each
 * release, and starter.json is what says the app is up to date.
 */
export function updatePrompt({ repo, origin, live, kith }: PromptFacts, from: string, to: string) {
  const check = !live ? `open ${origin}.` : kith ? `sign in at ${origin} with Kith.` : `open ${origin} and sign in.`;
  const open = repo
    ? `Open the repo ${repo}.${live ? ` It is live at ${origin} and deploys on every push to main.` : ""}`
    : `Open this ATS's repo.${live ? ` It is live at ${origin}.` : ""}`;
  return [
    open,
    `It was made from the Kith ATS starter and is up to date with release ${from} (starter.json). Release ${to} is out. Bring this app up to date with it.`,
    "Read CLAUDE.md, BRIEF.md if there is one, and the recent git log first, so you know what this app has changed from the starter.",
    `Get the starter: add ${STARTER_REPO} as a remote named "starter" if it isn't one already, and fetch it with its tags. Each release is tagged, so the changes are the diff from starter-v${from} to starter-v${to}, and releases.json on the starter's main branch says what each release is for.`,
    "This repo was copied from the starter and shares no history with it, so don't merge or rebase. Go through the changes one at a time: take each one that fits, by hand where this app has changed the same code, and keep everything this app changed on purpose. Never take the starter's kith.config.json or BRIEF.md over this app's own.",
    `Then run the checks AGENTS.md lists, and set "version" in starter.json to "${to}": that is what tells the app it is up to date.`,
    "Before you push, tell me in a few lines what you brought in and what you left out, and why.",
    `To check it, ${check}`,
  ].join("\n\n");
}

/** The notice, under the header on every screen while a newer release is out and this browser has not hidden it. */
export function StarterUpdate() {
  const facts = useFacts();
  const isMobile = useIsMobile();
  const updates = useLoad(() => post<StarterUpdates>("/api/starter", {}), []);
  const { version, latest, releases = [] } = updates.data ?? { version: null, latest: null };
  // Hidden per release: the next one has a name of its own, so the notice comes back for it.
  const [hidden, dismiss] = useDismissed(`ats-starter-update-${latest ?? "none"}`);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!version || !latest || hidden) return null;

  const prompt = updatePrompt(facts, version, latest);
  const newest = releases[0];
  const hide = () => { setOpen(false); dismiss(); };
  return (
    <>
      <ContextBar
        tone="info"
        label="Update"
        actions={
          <>
            <Anchor asChild underline size="sm" weight="medium">
              <button type="button" onClick={() => setOpen(true)}>What's new</button>
            </Anchor>
            {/* A phone's bar has room for one action and the way to hide it: the prompt is in "What's new" there. */}
            {isMobile ? null : <CopyButton variant="on-primary" size="filter" text={prompt} label="Copy update prompt" copiedLabel="Copied" resetAfter={4000} onCopied={ok => { setFailed(!ok); if (!ok) setOpen(true); }} />}
            <Button variant="ghost" size="icon-compact" aria-label="Hide until the next release" title="Hide until the next release" onClick={hide}><X /></Button>
          </>
        }
      >
        {isMobile ? `Starter ${latest} is out.` : `Version ${latest} of the Kith ATS starter is out${newest?.title ? `: ${newest.title.replace(/\.$/, "")}.` : "."}`}
      </ContextBar>
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader align="start">
            <ResponsiveDialogTitle>What's new in the starter</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>This app is on {version}. Paste the prompt into Claude Code and it brings {latest} in, keeping what you have changed.</ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <ResponsiveDialogBody>
            <Stack gap="lg">
              {releases.map(release => (
                <Stack key={release.version} gap="xs">
                  <Stack direction="horizontal" gap="sm" align="baseline" wrap>
                    <Text weight="semibold">{release.version}{release.title ? ` · ${release.title}` : ""}</Text>
                    {release.date ? <Text size="sm" tone="muted"><When value={release.date} /></Text> : null}
                  </Stack>
                  {release.changes.length ? (
                    <List marker="disc" spacing="tight">
                      {release.changes.map(change => <ListItem key={change}><Text size="sm" tone="muted">{change}</Text></ListItem>)}
                    </List>
                  ) : null}
                </Stack>
              ))}
              {/* The prompt itself stays put away: it is long, and it is for Claude Code to read. A browser that will not copy shows it, to copy by hand. */}
              {failed ? (
                <Stack gap="sm">
                  <Text size="sm">Your browser would not copy it. Select the prompt and copy it by hand.</Text>
                  <CopyBlock text={prompt} label="Copy update prompt" copiedLabel="Copied" emphasis="quiet" />
                </Stack>
              ) : null}
              <Stack direction="horizontal" gap="sm" wrap>
                <CopyButton variant="default" text={prompt} label="Copy update prompt" copiedLabel="Copied" resetAfter={4000} onCopied={ok => setFailed(!ok)} />
                <Button variant="outline" onClick={hide}>Hide until the next release</Button>
              </Stack>
            </Stack>
          </ResponsiveDialogBody>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
