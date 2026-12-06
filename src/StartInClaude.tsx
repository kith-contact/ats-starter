// How to keep changing this app in Claude Code. Building an app here is never
// one prompt and done: every change is one more prompt, so the way back to
// Claude Code is always in the menu.
//
// Everything about it is in this file:
//   StartInClaude       while the app is vanilla: the call-out at the top of the first screen (src/pages/Jobs.tsx)
//   VanillaTag          while vanilla: the small "Vanilla" tag beside the app's name, which brings the call-out back
//   BuildInClaude       wraps the app (src/App.tsx); once it is no longer vanilla, it holds the "Keep building" dialog
//   useStartInClaude    what the menu's "Build with Claude Code" entry calls: the call-out while vanilla, the dialog after
//   useCallOutShowing   true while the call-out is on screen, so nothing else large is put beside it
//   startPrompt         the words "Copy prompt" copies, for a first change or for the next one
//
// Once the app has had its first real change, set "vanilla": false in
// kith.config.json: the call-out and the tag go by themselves, and the menu's
// "Build with Claude Code" opens the "Keep building in Claude Code" dialog
// instead. Keep that menu entry: it is how the recruiter gets back to you.
//
// Hiding the call-out is remembered in this browser only (localStorage) and
// asks the server for nothing. The prompt holds nothing secret: the
// repository's name from kith.config.json and this page's own address.
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { CodeBlock } from "@epicbagel/saas-kit/primitives/code-block";
import { CopyButton } from "@epicbagel/saas-kit/primitives/copy-button";
import { CopyBlock } from "@epicbagel/saas-kit/primitives/copy-block";
import { FeatureEmptyState } from "@epicbagel/saas-kit/primitives/feature-empty-state";
import {
  ResponsiveDialog, ResponsiveDialogBody, ResponsiveDialogContent, ResponsiveDialogDescription,
  ResponsiveDialogHeader, ResponsiveDialogTitle,
} from "@epicbagel/saas-kit/primitives/responsive-dialog";
import { Step, StepList } from "@epicbagel/saas-kit/primitives/step-list";
import { Text } from "@epicbagel/saas-kit/primitives/text";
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
 * `next` is for an app that has already changed: it reads what is there and
 * asks what to change next, rather than starting from the brief.
 */
export function startPrompt({ repo, origin, live, kith }: PromptFacts, next = false) {
  const check = !live ? `open ${origin}.` : kith ? `sign in at ${origin} with Kith.` : `open ${origin} and sign in.`;
  const open = repo
    ? `Open the repo ${repo}.${live ? ` It is live at ${origin} and deploys on every push to main.` : ""}`
    : `Open this ATS's repo.${live ? ` It is live at ${origin}.` : ""}`;
  const lines = next
    ? [
      open,
      "Read CLAUDE.md, BRIEF.md if there is one, and the recent git log, so you know what has changed already.",
      "Ask me what I want to change next. Tell me in three lines what you'll build, then build it.",
    ]
    : repo
      ? [open, "Read CLAUDE.md and BRIEF.md first.", "Tell me in three lines what you'll build first from the brief, then build it."]
      : [open, "Read CLAUDE.md first, and BRIEF.md if there is one.", "Ask me what I want to change first. Tell me in three lines what you'll build, then build it."];
  return [...lines, `To check a change, ${check}`].join("\n\n");
}

/** What the prompt and the steps are made from: the repo, this page's address, and how people sign in. */
function useFacts(): PromptFacts {
  const kith = useContext(SignsInWithKith);
  const origin = window.location.origin;
  const live = !/^(localhost|.+\.localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  return { repo: config.repo, origin, live, kith };
}

const link = (href: string, text: string) => <Anchor variant="text" underline href={href} target="_blank" rel="noreferrer">{text}</Anchor>;

/** The three steps, the same in the call-out and in the dialog. Each one short line: three columns of small type read badly in a narrow window. */
function steps({ repo, live }: PromptFacts) {
  return [
    { title: "Open Claude Code", description: <>At {link(CLAUDE_CODE, "claude.ai/code")}, or {link(ABOUT_CLAUDE_CODE, "get the app")}.</> },
    { title: "Pick this repo", description: repo ? <>{link(`https://github.com/${repo}`, repo)} on GitHub.</> : "The GitHub repository this app lives in." },
    { title: "Paste the prompt", description: repo && live ? "Then say what you want. Each push to main goes live here." : "Then say what you want, in plain words." },
  ];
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

/** Opens the "Keep building" dialog. BuildInClaude provides it. */
const OpenKeepBuilding = createContext<() => void>(() => {});

/**
 * What the menu's "Build with Claude Code" does, vanilla or not. While vanilla:
 * brings the call-out back and goes to the first screen, where it sits.
 * After: opens the "Keep building in Claude Code" dialog.
 */
export function useStartInClaude() {
  const navigate = useNavigate();
  const [, , restore] = useDismissed(KEY);
  const keepBuilding = useContext(OpenKeepBuilding);
  const open = useCallback(() => {
    restore();
    navigate("/");
    window.scrollTo(0, 0);
  }, [navigate, restore]);
  return config.vanilla ? open : keepBuilding;
}

/** Wraps the app, inside SignsInWithKith. Once the app is no longer vanilla, it holds the dialog the menu opens. */
export function BuildInClaude({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const show = useCallback(() => setOpen(true), []);
  return (
    <OpenKeepBuilding.Provider value={show}>
      {children}
      {!config.vanilla && open ? <KeepBuilding onClose={() => setOpen(false)} /> : null}
    </OpenKeepBuilding.Provider>
  );
}

/** The app has changed already: the prompt for the next change, and the same three steps. */
function KeepBuilding({ onClose }: { onClose: () => void }) {
  const facts = useFacts();
  return (
    <ResponsiveDialog open onOpenChange={open => { if (!open) onClose(); }}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader align="start">
          <ResponsiveDialogTitle>Keep building in Claude Code</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>Every change is one more prompt. Open Claude Code on this repo and say what you want next.</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <Stack gap="lg">
            <CopyBlock text={startPrompt(facts, true)} label="Copy prompt" copiedLabel="Copied" />
            <StepList>
              {steps(facts).map(step => (
                <Step key={step.title}>
                  <Text weight="semibold">{step.title}</Text>
                  <Text size="sm" tone="muted">{step.description}</Text>
                </Step>
              ))}
            </StepList>
          </Stack>
        </ResponsiveDialogBody>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** The tag beside the app's name while it is still the starting version. Pressing it brings the call-out back. */
export function VanillaTag() {
  const open = useStartInClaude();
  if (!config.vanilla) return null;
  return <Badge as="button" interactive variant="outline" size="compact" shrink={false} title="This is the starting version. See how to make it yours." onClick={open}>Vanilla</Badge>;
}

export function StartInClaude() {
  const [isHidden, hide] = useDismissed(KEY);
  const facts = useFacts();
  const [copyFailed, setCopyFailed] = useState(false);
  if (!config.vanilla || isHidden) return null;
  const prompt = startPrompt(facts);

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
      note={copyFailed
        ? "Your browser would not copy it. Select the prompt above and copy it by hand."
        : "Every change is one more prompt. Come back any time: the menu has this prompt."}
      steps={steps(facts)}
    />
  );
}
