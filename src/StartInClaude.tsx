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
//   startPrompt         the words "Copy prompt" copies: for a first change, for one of the ideas, or for the next one
//
// Once the app has had its first real change, set "vanilla": false in
// kith.config.json: the call-out and the tag go by themselves, and the menu's
// "Build with Claude Code" opens the "Keep building in Claude Code" dialog
// instead. Keep that menu entry: it is how the recruiter gets back to you.
//
// Hiding the call-out is remembered in this browser only (localStorage) and
// asks the server for nothing. The prompt holds nothing secret: the
// repository's name from kith.config.json and this page's own address.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { CodeBlock } from "@epicbagel/saas-kit/primitives/code-block";
import { CopyButton } from "@epicbagel/saas-kit/primitives/copy-button";
import { CopyBlock } from "@epicbagel/saas-kit/primitives/copy-block";
import { Pager } from "@epicbagel/saas-kit/primitives/pager";
import { PosterBand, PosterEmbed, PosterFacts, PosterNote, PosterShell, PosterStatement } from "@epicbagel/saas-kit/primitives/poster";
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
 * `ask` is a first change already chosen (one of the call-out's ideas): the
 * prompt carries it, so Claude can start on it at once.
 */
export function startPrompt({ repo, origin, live, kith }: PromptFacts, next = false, ask?: string) {
  const check = !live ? `open ${origin}.` : kith ? `sign in at ${origin} with Kith.` : `open ${origin} and sign in.`;
  const open = repo
    ? `Open the repo ${repo}.${live ? ` It is live at ${origin} and deploys on every push to main.` : ""}`
    : `Open this ATS's repo.${live ? ` It is live at ${origin}.` : ""}`;
  const read = repo ? "Read CLAUDE.md and BRIEF.md first." : "Read CLAUDE.md first, and BRIEF.md if there is one.";
  const lines = ask
    ? [open, read, `My first change: ${ask}`, "Tell me in three lines how you'll build it, then build it. If Kith ATS can't do part of it, say so."]
    : next
    ? [
      open,
      "Read CLAUDE.md, BRIEF.md if there is one, and the recent git log, so you know what has changed already.",
      "Ask me what I want to change next. Tell me in three lines what you'll build, then build it.",
    ]
    : repo
      ? [open, read, "Tell me in three lines what you'll build first from the brief, then build it."]
      : [open, read, "Ask me what I want to change first. Tell me in three lines what you'll build, then build it."];
  return [...lines, `To check a change, ${check}`].join("\n\n");
}

/** What the prompt and the steps are made from: the repo, this page's address, and how people sign in. */
export function useFacts(): PromptFacts {
  const kith = useContext(SignsInWithKith);
  const origin = window.location.origin;
  const live = !/^(localhost|.+\.localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  return { repo: config.repo, origin, live, kith };
}

/** A link that opens in a new tab. On the call-out's ink band it takes the text's colour (`text-inherit`), not the link blue. */
const link = (href: string, text: string, className?: string) => <Anchor variant="text" underline href={href} target="_blank" rel="noreferrer" className={className}>{text}</Anchor>;

/**
 * The two steps, the same in the call-out and in the dialog. The prompt names
 * the repo, so there is no step to pick it. Each one short line.
 */
function steps({ live }: PromptFacts, linkClass?: string) {
  return [
    { title: "Open Claude Code", description: <>At {link(CLAUDE_CODE, "claude.ai/code", linkClass)}, or {link(ABOUT_CLAUDE_CODE, "get the app", linkClass)}.</> },
    { title: "Paste the prompt", description: live ? "Then say what you want. We put it live here." : "Then say what you want, in plain words." },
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

/** The app has changed already: the prompt for the next change, and the same two steps. */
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

/** The ideas for a first change: what a recruiter would say, a line on it, and what the prompt asks Claude for. */
const IDEAS = [
  { quote: "Call the stages what we call them.", line: "Your words. On every card, every board.", ask: "Rename the pipeline stages to the words we use. Ask me for them first." },
  { quote: "Put our clients first, not our jobs.", line: "Open on who pays you.", ask: "Make the first screen our clients, each with the roles we're filling for them and how many people are on each." },
  { quote: "Who's gone quiet this week?", line: "Everyone on a live job nobody's touched in seven days.", ask: "Add a list of candidates on open jobs with no activity in the last 7 days, the longest quiet first." },
  { quote: "What have we billed this quarter?", line: "Fees by client. No spreadsheet.", ask: "Add a page that totals this quarter's placement fees by client, with the placements under each." },
  { quote: "Give me Monday on one screen.", line: "What moved last week. What's due this week.", ask: "Add a Monday page: who moved stage on each job last week, and the open tasks due this week." },
  { quote: "Make it look like us.", line: "Your colour. Your logo. Not ours.", ask: "Make the app look like our brand. Ask me for our colour and our logo." },
] as const;

// The Poster family is sized for a whole page. Stopgap until the kit has an
// inset PosterShell: scale its spacing and type down to the app's frame.
const INSET = {
  minHeight: 0,
  "--poster-gutter": "clamp(20px, 3.2vw, 48px)",
  "--poster-gutter-end": "clamp(20px, 3.2vw, 48px)",
  "--poster-space-s": "clamp(10px, 1vw, 14px)",
  "--poster-space-m": "clamp(16px, 1.6vw, 24px)",
  "--poster-space-l": "clamp(20px, 2.4vw, 32px)",
  "--poster-space-xl": "clamp(28px, 3.2vw, 44px)",
  "--poster-space-2xl": "clamp(32px, 4vw, 56px)",
  "--poster-space-band": "clamp(36px, 4.4vw, 64px)",
  "--poster-head": "clamp(32px, 3.6vw, 52px)",
  "--poster-split": "clamp(32px, 3.4vw, 48px)",
  "--poster-large": "clamp(20px, 1.9vw, 28px)",
  "--poster-mid": "clamp(18px, 1.5vw, 22px)",
  "--poster-copy": "clamp(17px, 1.4vw, 20px)",
  "--poster-body": "15px",
} as CSSProperties;

/** A prompt the browser would not copy: shown, to copy by hand. */
function CopyByHand({ text }: { text: string }) {
  return (
    <Stack gap="sm" className="mt-4">
      <Text size="sm">Your browser would not copy it. Select the prompt and copy it by hand.</Text>
      <CodeBlock wrap className="text-left text-foreground">{text}</CodeBlock>
    </Stack>
  );
}

/** The ideas, one at a time: a row that scrolls sideways and snaps, and the kit's Pager under it, kept in step both ways. */
function Ideas({ facts }: { facts: PromptFacts }) {
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState<number | null>(null);

  // Scrolling (a swipe, a trackpad) moves the Pager to the slide nearest the row's start.
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const onScroll = () => {
      const slides = [...el.children] as HTMLElement[];
      const start = el.scrollLeft + slides[0].offsetLeft;
      let nearest = 0;
      slides.forEach((slide, i) => { if (Math.abs(slide.offsetLeft - start) < Math.abs(slides[nearest].offsetLeft - start)) nearest = i; });
      // At the end of the row, two to a view, the last slide can't reach the start: keep the Pager where it was sent.
      const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
      setAt(current => (atEnd ? Math.max(current, nearest) : nearest));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const go = (index: number) => {
    const el = row.current;
    const slide = el?.children[index] as HTMLElement | undefined;
    setAt(index);
    if (el && slide) el.scrollTo({ left: slide.offsetLeft - (el.children[0] as HTMLElement).offsetLeft, behavior: "smooth" });
  };

  return (
    <div className="mt-6">
      <div
        ref={row}
        aria-roledescription="carousel"
        aria-label="Ideas for your first change"
        className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {IDEAS.map((idea, i) => (
          <div
            key={idea.quote}
            role="group"
            aria-roledescription="idea"
            aria-label={`Idea ${i + 1} of ${IDEAS.length}`}
            className="flex w-[86%] shrink-0 snap-start flex-col rounded-lg border bg-background p-5 text-foreground md:w-[calc(50%-0.5rem)] md:p-6"
          >
            <PosterStatement className="!mt-0">&ldquo;{idea.quote}&rdquo;</PosterStatement>
            <PosterNote className="!mt-3 text-muted-foreground">{idea.line}</PosterNote>
            <div className="mt-auto pt-6">
              <CopyButton variant="default" text={startPrompt(facts, false, idea.ask)} label="Copy prompt" copiedLabel="Copied" resetAfter={4000} onCopied={ok => setFailed(ok ? null : i)} />
            </div>
            {failed === i ? <CopyByHand text={startPrompt(facts, false, idea.ask)} /> : null}
          </div>
        ))}
      </div>
      <Pager
        className="mt-4"
        offset={at}
        limit={1}
        total={IDEAS.length}
        onOffsetChange={go}
        controls="icons"
        size="sm"
        formatRange={from => `Idea ${from} of ${IDEAS.length}`}
      />
    </div>
  );
}

export function StartInClaude() {
  const [isHidden, hide] = useDismissed(KEY);
  const facts = useFacts();
  const [copyFailed, setCopyFailed] = useState(false);
  if (!config.vanilla || isHidden) return null;
  const prompt = startPrompt(facts);

  return (
    <PosterShell data-start-in-claude="" style={INSET} className="overflow-hidden rounded-lg">
      <PosterBand
        tone="ink"
        layout="split"
        eyebrow="Day one"
        title="Don't request it. Build it."
        lead={`${config.brand.name} is your jobs, your people and your code. Anything you'd change, Claude can.`}
        media={<PosterEmbed variant="board" tag="Yours" accent="var(--poster-primary)" callout="Your next feature." />}
        actions={
          <Stack direction="horizontal" gap="md" align="center" wrap>
            <CopyButton variant="inverted" size="lg" text={prompt} label="Copy prompt" copiedLabel="Copied" resetAfter={4000} onCopied={ok => setCopyFailed(!ok)} />
            <Button variant="link" className="text-inherit" onClick={hide}>Hide this</Button>
          </Stack>
        }
      >
        <PosterFacts
          items={steps(facts, "text-inherit").map((step, i) => ({
            term: String(i + 1).padStart(2, "0"),
            detail: <><strong>{step.title}.</strong> {step.description}</>,
          }))}
        />
        {/* A browser that will not copy for us: show the prompt, to copy by hand. */}
        {copyFailed ? <CopyByHand text={prompt} /> : null}
      </PosterBand>
      <PosterBand tone="wash" eyebrow="Your first change" title="Steal one." description="Each prompt comes with the change already in it.">
        <Ideas facts={facts} />
        <PosterNote>Next change? Build with Claude Code is always in the menu.</PosterNote>
      </PosterBand>
    </PosterShell>
  );
}
