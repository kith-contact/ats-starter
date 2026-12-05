// The "what do I do now?" call-out: it tells whoever has just landed in a new
// app that this is the vanilla starting version, and how to start changing it
// in Claude Code. One prompt to copy, three steps, and a way to hide it.
//
// Everything about it is in this file:
//   StartInClaude       the call-out itself, at the top of the first screen (src/pages/Jobs.tsx)
//   VanillaTag          the small "Vanilla" tag beside the app's name, which brings the call-out back
//   useStartInClaude    what the menu's "Build with Claude Code" entry calls to bring it back
//   useCallOutShowing   true while the call-out is on screen, so nothing else large is put beside it
//   startPrompt         the words "Copy prompt" copies
//
// It is yours to delete. Once the app has had its first real change, set
// "vanilla": false in kith.config.json and all of it goes by itself. To take
// it out for good, delete this file and the lines that import from it in
// src/App.tsx and src/pages/Jobs.tsx, and the check for it in tools/check.mjs.
//
// Hiding it is remembered in this browser only (localStorage) and asks the
// server for nothing. The prompt holds nothing secret: the repository's name
// from kith.config.json and this page's own address.
import { createContext, useCallback, useContext, useState } from "react";
import { useNavigate } from "react-router";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { CodeBlock } from "@epicbagel/saas-kit/primitives/code-block";
import { CopyButton } from "@epicbagel/saas-kit/primitives/copy-button";
import { FeatureEmptyState } from "@epicbagel/saas-kit/primitives/feature-empty-state";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { useDismissed } from "@epicbagel/saas-kit/hooks/use-dismissed";
import { config } from "./config";

/** Where to open Claude Code in a browser, and where to read what it is and get the app. */
const CLAUDE_CODE = "https://claude.ai/code";
const ABOUT_CLAUDE_CODE = "https://claude.com/product/claude-code";

/** True when people sign in to this app with Kith. App.tsx provides it, so the prompt can say how to sign in. */
export const SignsInWithKith = createContext(false);

export interface PromptFacts {
  /** "owner/name" on GitHub, from `repo` in kith.config.json. Null when the app has not been told. */
  repo: string | null;
  /** This page's own address, such as "https://acme.kith.team". */
  origin: string;
  /** False on your own computer (localhost), where the app is not on the internet. */
  live: boolean;
  /** True when people sign in with Kith, false with the key and the password. */
  kith: boolean;
}

/**
 * The prompt to paste into Claude Code. It says only what the app knows.
 * With `repo` set (Kith's builder sets it, with a BRIEF.md beside it) it names
 * the repository and the brief. Without it, it does not guess at either.
 */
export function startPrompt({ repo, origin, live, kith }: PromptFacts) {
  const check = !live ? `open ${origin}.` : kith ? `sign in at ${origin} with Kith.` : `open ${origin} and sign in.`;
  const lines = repo
    ? [
      `Open the repo ${repo}.${live ? ` It is live at ${origin} and deploys on every push to main.` : ""}`,
      "Read CLAUDE.md and BRIEF.md first.",
      "Tell me in three lines what you'll build first from the brief, then build it.",
    ]
    : [
      `Open this ATS's repo.${live ? ` It is live at ${origin}.` : ""}`,
      "Read CLAUDE.md first, and BRIEF.md if there is one.",
      "Ask me what I want to change first. Tell me in three lines what you'll build, then build it.",
    ];
  return [...lines, `To check a change, ${check}`].join("\n\n");
}

// ─── Hidden or shown, remembered in this browser ────────────────────────────
// The kit's useDismissed keeps "1" under this name once the call-out is hidden.
const KEY = "ats-start-in-claude";
// This file used to keep "hidden" there itself. Carried over, so the call-out stays away for someone who hid it then.
try { if (localStorage.getItem(KEY) === "hidden") localStorage.setItem(KEY, "1"); } catch { /* a browser that refuses storage */ }

/** True while the call-out is on the first screen: the app is still vanilla and this browser has not hidden it. */
export function useCallOutShowing() {
  const [dismissed] = useDismissed(KEY);
  return config.vanilla && !dismissed;
}

/** Brings the call-out back and goes to the first screen, where it sits. Null once the app is no longer vanilla. */
export function useStartInClaude() {
  const navigate = useNavigate();
  const [, , restore] = useDismissed(KEY);
  const open = useCallback(() => {
    restore();
    navigate("/");
    window.scrollTo(0, 0);
  }, [navigate, restore]);
  return config.vanilla ? open : null;
}

/** The tag beside the app's name while it is still the starting version. Pressing it brings the call-out back. */
export function VanillaTag() {
  const open = useStartInClaude();
  if (!open) return null;
  return <Badge as="button" interactive variant="outline" size="compact" shrink={false} title="This is the starting version. See how to make it yours." onClick={open}>Vanilla</Badge>;
}

export function StartInClaude() {
  const [isHidden, hide] = useDismissed(KEY);
  const kith = useContext(SignsInWithKith);
  const [copyFailed, setCopyFailed] = useState(false);
  if (!config.vanilla || isHidden) return null;

  const { repo } = config;
  const origin = window.location.origin;
  const live = !/^(localhost|.+\.localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  const prompt = startPrompt({ repo, origin, live, kith });
  const link = (href: string, text: string) => <Anchor variant="text" underline href={href} target="_blank" rel="noreferrer">{text}</Anchor>;

  return (
    <FeatureEmptyState
      eyebrow="Still vanilla"
      title="This is your first draft. Make it yours in Claude Code."
      description={`${config.brand.name} is the vanilla version: it works, it holds your real jobs, and it's yours. Now start vibe coding it.`}
      actions={
        <Stack gap="md" align="center" width="full">
          <Stack direction="horizontal" gap="sm" align="center" justify="center" wrap>
            <CopyButton variant="default" size="lg" text={prompt} label="Copy prompt" copiedLabel="Copied" resetAfter={4000} onCopied={ok => setCopyFailed(!ok)} />
            <Button variant="ghost" onClick={hide}>Got it, hide this</Button>
          </Stack>
          {/* A browser that will not copy for us: show the prompt, to copy by hand. */}
          {copyFailed ? <CodeBlock wrap className="text-left">{prompt}</CodeBlock> : null}
        </Stack>
      }
      note={copyFailed ? "Your browser would not copy it. Select the prompt above and copy it by hand." : undefined}
      steps={[
        {
          title: "Open Claude Code",
          description: <>Anthropic's coding assistant: you say what you want, it writes the code. Open {link(CLAUDE_CODE, "claude.ai/code")}, or {link(ABOUT_CLAUDE_CODE, "get the app")}.</>,
        },
        {
          title: "Pick this repo",
          description: repo
            ? <>It's {link(`https://github.com/${repo}`, repo)} on GitHub. Connect GitHub if Claude asks.</>
            : "The GitHub repository this app's code lives in. Connect GitHub if Claude asks.",
        },
        {
          title: "Paste the prompt",
          description: repo && live
            ? "Then say what you want, in plain words. Every push to main goes live here: refresh this page to see it."
            : "Then say what you want, in plain words. Once a change is deployed, refresh this page to see it.",
        },
      ]}
    />
  );
}
