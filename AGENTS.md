# For the assistant

A recruiter, who is not a developer, has asked you to build or change their own
ATS. This app is the starting point. The plumbing is done: read it, leave it
as it is, and spend your time on screens.

Their records live in **Kith ATS**, reached through its GraphQL API. This app
is screens over that API, built from **Recruit UI** (recruiting components) and
**@epicbagel/saas-kit** ("the kit": layout, forms, dialogs, everything else).

## Read first, then ask

Read `kith.config.json` at the top of the project before you build. It says
who the app is for and what it does:

- `mode`: `"agency"` (they fill jobs for client companies) or `"in-house"`
  (they hire for their own company). It picks the stage words ("Sent to
  client" and "Placed", or "Shortlisted" and "Hired"). Kith ATS itself speaks
  agency: a job has a `client`, an offer is a `placement` with fees and a
  guarantee. For an in-house team, leave those out of the screens.
- `modules`: what the app does, from `"hiring"`, `"sourcing"`, `"clients"`
  and `"gtm"`. Build screens for the modules that are listed. Before a screen
  or a load that belongs to one, check `hasModule("clients")` (from
  `src/config.ts`): the client picker in `Jobs.tsx` is the example.
- `brand`: the app's `name` (the browser tab, the sign-in screen, and the
  header until the workspace's own name has loaded), its accent `colour` as
  hex (it replaces the Kith palette's blue; `null` keeps the blue), and a `logoUrl` for the menu's header.
- `stages`: the recruiter's own word for a stage, by its id:
  `{ "SHORTLISTED": "Put forward" }`. It wins over the word in
  `src/stages.ts`. An id that is not one of the eleven is ignored.
- `repo`: the GitHub repository this code lives in, as `"owner/name"`, or
  `null`. Kith's builder writes it. The first screen's call-out links to it
  and names it in the prompt it copies.
- `vanilla`: `true` while the app is still the starting version. See "The
  first screen's call-out".

If the app was made with Kith's builder, the file is already filled in: do not
ask what it answers. If it still holds the defaults (agency, hiring and
clients, "My ATS"), ask the recruiter the one question, agency or in-house,
and set `mode`. Change the file, not the code that reads it, and never put a
secret in it: it is committed. After changing it, stop and start `pnpm start`
(or build again); `pnpm dev` reloads the pages by itself.

## The first screen's call-out

A new app opens with a "Day one" call-out at the top of the first screen
("Don't request it. Build it."), a "Vanilla" tag beside the app's name, and
"Build with Claude Code" in the menu. The call-out is built from the kit's
Poster family (`PosterShell`, two `PosterBand`s), scaled down to the app's
frame by an inset style that stands in until the kit has an inset
`PosterShell`. Its ink band gives two steps (open Claude Code, paste the
prompt; the prompt names the repo) and "Copy prompt". Its second band, "Steal
one.", offers six ideas for a first change, one at a time in a row that
scrolls sideways under the kit's `Pager`; each idea's "Copy prompt" copies
the same prompt with "My first change: ..." in it, and asks Claude to say if
Kith ATS can't do part of it. All of it is `src/StartInClaude.tsx`
(`startPrompt(facts, next, ask)`). Building the app is never one prompt and
done, so the menu entry is there for good: once the app has changed, it opens
"Keep building in Claude Code", with a prompt for the next change (read
CLAUDE.md, BRIEF.md and the recent git log, ask what to change next, build
it).

- **When you ship your first real change to the app, set `"vanilla": false`
  in `kith.config.json` in the same commit.** The app is then no longer
  vanilla: the call-out and the tag go by themselves, and the menu's "Build
  with Claude Code" opens the "Keep building" dialog instead. Say in one line
  that you did it. A change to `kith.config.json` alone (a name, a colour, a
  stage word) is not a first change: leave it `true`.
- **Never remove "Build with Claude Code" from the menu**, when you set
  `vanilla` or at any other time, unless the recruiter asks you to in so many
  words. It is how they get back to you for the next change.
- If the recruiter wants the call-out back, set `vanilla` to `true` again.
- It is theirs to restyle or remove. To remove it for good, delete the file
  and the lines that import from it in `src/App.tsx` and `src/pages/Jobs.tsx`,
  and `startInClaude` in `tools/check.mjs`.
- The prompts it copies hold the repository's name, the page's own address
  and, for an idea, the change asked for, and nothing else. Never add a key, a token or a password to it.

## Connect Kith Sourcing

Kith Sourcing finds the people. **A search starts in Kith, from a brief.**
Once a workspace has connected Kith Sourcing, the jobs screen opens with a
drop zone (the kit's `DropZone`): the recruiter drops a brief (a spec, call
notes, screenshots) or taps to choose one. The app uploads it
(`uploadFile`, `JOB_DOCUMENT`), asks Kith ATS to hand it to Kith
(`startKithSearchFromBrief(input: { uploadKey filename mimeType })`, which
answers `{ searchId searchUrl }` at once), says "Brief sent to Kith" and
sends the browser to the search in Kith. Kith reads the brief and creates
the job in Kith ATS by itself; until it has named the role the job is a
draft, listed as open with a "Synced from Kith" tag. Each shortlist lands
on that job. The jobs are read again when the person comes back to the tab.
All of it is `src/KithSourcing.tsx` (`BriefDrop`). Do not turn it round
(job first, then source): a job made here by hand can still be sent to Kith
from the job ("Already have this job? Send it to Kith Sourcing."), but that
is the second route.

- **When the drop fails** (Kith ATS refuses it, Kith can't be reached, the
  hour's searches are used), the zone says so, stays usable, and offers the
  plain link to Kith ("Start a search with Kith Sourcing"), where a brief
  can be written in a conversation instead. A file Kith can't read (not a
  PDF, Word, text, Markdown, CSV or image file, or over 10 MB) is refused
  before anything is sent. Kith ATS limits a person to ten searches from a
  brief an hour and the workspace to thirty.
- **Where Kith is.** `GET /api/session` tells a signed-in page
  `kithSourcing`: the `KITH_SOURCING_URL` setting, or Kith's own app
  (`https://www.kith.contact/app`) when it is not set. Never write that
  address into a component, and never add a return address, a token or a
  job's details to the link: it opens Kith and nothing more. A search's own
  address comes from Kith ATS (`searchUrl`, `kithSearch.searchUrl`), and
  only an https one is opened.
- **Once connected, it cannot be hidden.** "Not now" hides the connect prompt
  only. Sourcing is the point of the screen.

Until it is connected, the same places show a prompt to connect it.

- **Where it shows.** On the two blank slates, for everyone: the jobs screen
  with no jobs, and a job with nobody on it. When `modules` in
  `kith.config.json` has `"sourcing"` it also shows above the jobs list. It
  is the kit's `ConnectPrompt` in its `accent` tone ("Need people for a
  role?"), with "Use another sourcing partner" and "How it works" under it.
  "Not now" hides it in that browser (`useDismissed`, from the kit).
- **Who sees what.** A workspace admin gets "Connect Kith and start searching". A member
  gets "Copy link for your admin". If the connection breaks, an admin sees
  "Kith Sourcing needs reconnecting" whatever they dismissed, and a member
  sees nothing. It shows nothing while it loads, or when Kith ATS has no Kith
  Sourcing to offer (`isConfigured` is false).
- **This app cannot connect by itself, and must not try.** Connecting is a
  link to Kith ATS: `<Kith ATS>/integrations?connect=kith&from=app`. The admin
  presses Connect once there, and Kith ATS offers the way back, which it
  looks up itself. Kith ATS refuses an app signed in with Kith the calls that
  start, finish, check or end the connection (`startKithConnection`,
  `completeKithConnection`, `checkKithConnection`, `disconnectKith`), because
  this app's code is the customer's to change and code that could connect
  could point a workspace at someone else's Kith account. Do not call them,
  do not proxy them through `server.mjs` with a key, and do not add a return
  address, a token or anything else to the link.
- **What it may do.** Hand Kith a brief it uploaded
  (`startKithSearchFromBrief`), or open Kith for a new search (a plain
  link). Read `kithIntegration { status isConfigured
  viewerCanManage error workspaceName }` (read again whenever the person
  comes back to the page), call `startKithSearch(input: { jobId })` for a
  job, and read `job { kithSearch { status searchUrl replyUrl question {
  text } } tranches }`. A tranche is one shortlist. A job has one search at
  most: a second start is refused with `KITH_SEARCH_EXISTS`.
- **Where Kith ATS is.** `GET /api/session` tells a signed-in page `kithAts`:
  the address of `KITH_ATS_ENDPOINT` without its path. It is not a secret.
- **To remove it**, delete `src/KithSourcing.tsx`, the lines that import
  from it in `src/pages/Jobs.tsx` and `src/pages/Job.tsx`, and part 3 of
  `tools/check.mjs` with its line in part 4. To build sourcing screens of
  the recruiter's own instead, start from `JobSearch` in that file.

## Two ways to sign in

The server runs in one of two modes. Its settings pick the mode, never the
code and never a request. Find out which one this app is in before you touch
anything near sign-in: `GET /api/session` says `"mode": "oauth"` or `"key"`.

**OAuth mode: Sign in with Kith.** `KITH_OAUTH_CLIENT_ID` is set. This is
every app Kith hosts, and Kith's builder sets all of its settings: there is
nothing for the recruiter to set and nothing for you to ask them for. Each
person signs in with their own Kith account, and `server.mjs` sends their
requests to Kith ATS with their own token. There is no password and no API
key.

**Key mode: one key and one password.** No `KITH_OAUTH_CLIENT_ID`. This is for
someone hosting the app themselves. One Kith ATS key acts for everyone, behind
one shared password.

The rules for each are under "Rules". They are different on purpose: do not
carry a key-mode habit (a password, a key in `.env`) into an OAuth-mode app.

## Layout

| File | What it is |
|---|---|
| `server.mjs` | The whole back end: settings, the password gate (key mode), Sign in with Kith (OAuth mode), `POST /api/graphql` (passed on to Kith ATS with the key or the signed-in person's token added), `POST /api/upload` (a file, passed on to where Kith ATS says it goes), the public routes, the built pages. Node only, no packages. |
| `kith.config.json` | Who the app is for, what it does, its name and colour, its words for stages. See "Read first, then ask". |
| `config.mjs`, `config.d.mts` | Reads and checks `kith.config.json` for `server.mjs` and for the pages. A missing or broken file reads as the defaults. |
| `src/config.ts` | The same config for a screen: `config`, and `hasModule()`. |
| `src/upload.ts` | `uploadFile()`: a file to Kith ATS's storage, through `POST /api/upload`. See "Files" under Rules. |
| `src/api.ts` | `gql()` for one request, `allPages()` for a whole list, `useLoad()` for a screen's data, `ApiError`. Also the one gate every request goes through (`inTurn()`): see "Kith ATS's request limit" under Rules. |
| `src/HeldBack.tsx` | The thin line under the header while Kith ATS has the app waiting, with how long is left. |
| `src/stages.ts` | The eleven pipeline stages in their real order, with this app's words for each: an agency's and an in-house team's, picked by `mode` in `kith.config.json` (exported as `KIND`), then any word from its `stages`. |
| `src/App.tsx` | The frame (a menu at the side that folds down to its icons, a sheet on a phone), the sign-in screen for each mode, "you're not in this workspace", and `SCREENS`, the list of screens. |
| `src/CompanyLogo.tsx` | Recruit UI’s company logo for clients and jobs. Domain lookups use the `companyLogoLookup` setting. The menu renders the app’s stored brand in colour. |
| `src/StartInClaude.tsx` | The menu's "Build with Claude Code", always there. While `vanilla`: the first screen's "Day one" call-out and its ideas for a first change and its "Vanilla" tag. After: the "Keep building in Claude Code" dialog and its prompt for the next change. The recruiter's to delete; never yours to drop. |
| `src/KithApps.tsx` | The way between Kith's apps, behind the app's name at the top of the menu: Launchpad, Kith Sourcing, Kith ATS, then this app, ticked. It is the kit's `ProductSwitcher`, in the words and order Kith ATS uses behind its own logo, so the menu reads the same in every app. Only for an app that signs in with Kith (one sign-in opens them all): with a key and a password the name stays plain. The addresses come from `GET /api/session` (`kithLaunchpad`, `kithSourcing`, `kithAts`), never from page code. A new Kith app is one more item in `kithApps()`, never a second menu. `node tools/check.mjs --apps` checks it. |
| `src/KithSourcing.tsx` | "Connect Kith Sourcing" on the blank slates, and "Start a search" on a job once connected. See "Connect Kith Sourcing". The recruiter's to delete. |
| `src/NextStepDialog.tsx` | "Set next step": what to do next with someone and the day it is due. A lead and a person on a job each keep one in Kith ATS; the save is the caller's. |
| `src/pages/Jobs.tsx` | Jobs (open ones first, with chips for closed and archived), searchable, each a card with its client and how its pipeline stands, and "New job" (on the list's search row, and in the empty state). The pattern for a list screen and for a form. |
| `src/pages/Job.tsx` | One job: its header, its tabs (Review, From calls, Screen, Present, Placements, Board, Documents, Audit, each with its own address), the read of whichever people the open tab asks for, and `work`, every change to a person on the job. The pattern for a read, a write and a failed write. |
| `src/pages/job/` | The tabs, one file each (`ReviewTab.tsx`, `ScreenTab.tsx`, `BoardTab.tsx`), `FromCallsTab.tsx` (people a call suggests), `PresentTab.tsx` (profiles shared with the client and the live shortlist), `BriefVersions.tsx` (the brief's earlier versions), `DocumentsTab.tsx` (the brief's files: drop, download, delete), `JobActions.tsx` (rename, client, archive), `JobBrief.tsx` (the brief and its lists), and `filters.ts`: each tab's chips and filters, and what they ask Kith ATS for. |
| `src/pages/rolodex/` | The Rolodex (`/candidates`): everyone the workspace knows, on a job or not. `Rolodex.tsx` is the screen, `RolodexCard.tsx` a card (its badges say what the person is to you: placed, a client, a lead; its "Last contact" is Kith ATS's `lastContact`), `filters.ts` the filters and what they ask Kith ATS for, `signals.ts` the signal chips and a signal's menu, `AddContactDialog.tsx` "New contact", `data.ts` every read and change. The pattern for a screen in a folder of its own. |
| `src/pages/clients/` | Clients (`/clients`), for an agency with the `clients` module. `Clients.tsx` is the list and "Add company"; `Client.tsx` one company, with a file for each tab (`OverviewTab.tsx`, `ContactsTab.tsx`, `JobsTab.tsx`, `PitchesTab.tsx`); `CompanyForm.tsx` the company's fields; `PitchEdit.tsx` a pitch page's editor; `data.ts` every read and change. Pitch pages show only with the `gtm` module as well, in a workspace Kith ATS has business development on for. A NEW pitch page is made in Kith ATS, which finds its candidates: this app is refused that, so do not build it. |
| `src/pages/placements/` | Placements (`/placements`): everyone at the last stage of a job, with the terms of the hire. `PlacementsList.tsx` is the list (the screen, and a job's Placements tab with `jobId`), `PlacementDialog.tsx` the terms, `data.ts` the read and the save. The pattern for a save that sends a version (`STALE_VERSION`). |
| `src/pages/calls/` | Calls (`/calls`): call transcripts that reached Kith ATS from a call-notes service. `Calls.tsx` is the inbox of calls to match and the matched calls; `data.ts` every read and change, and a job's suggestions from calls. Connecting a call-notes service is done in Kith ATS: this app is refused it, so do not build it. |
| `src/pages/activity/` | Activity (`/activity`): every call, message and meeting logged with anyone (Kith ATS's `touches`), by day, with counts. `Activity.tsx` is the screen: a list like Jobs and Clients, so the kit's `ResourceList` draws its channel tabs, search and Filters button (time, teammate) and hands what is left to the timeline (`renderTable`), never chips or selects laid out by hand, `LogDialog.tsx` "Log activity" (the person found by name, or given when it is opened from them; its fields are Recruit UI's `RecordActivityFields`), `touches.tsx` what every list of touches shares (`touchItems()`, the rows as Recruit UI's `RecordTouchTimeline` takes them, and `QuickLog`, the one-press buttons), `data.ts` the reads, `logTouch()` and `undoTouch()`, and `LastContact`: when anyone was last in contact with someone, as Kith ATS works it out (`Person.lastContact`, `Candidate.lastContact`: the newest of what is logged, a "contacted via" mark on a job, and a recorded call). Recruit UI takes a channel and a direction in lower case (`channelShown()` and the three beside it). It reads one stretch of time, 1,000 rows at most, and says so when there were more. What was logged by hand in this app (`BY_HAND`) has an Undo; what a connection brought in does not. Nothing here sends anything. |
| `src/pages/leads/` | Leads (`/leads`, and `?lead=<id>` opens one), for an agency with the `clients` module: the companies you are trying to win, which are Kith ATS's opportunities. `Leads.tsx` is the board (a column a stage, Recruit UI's `CandidatePipelineBoard` and `LeadCard`) and "New lead"; `LeadDialog.tsx` one lead (`LeadHeader`, the next step, the stage, `QuickLog`, everything logged with anyone on it, and the notes) and the "Why?" a lost lead needs; `data.ts` the stages and this app's words for them (`DEAL_STAGES`), every read and change, and `nextStep()`: what to do next with a lead, from dates and rules alone. Logging on a lead moves it on (a first message makes it Contacted, an answer Replied), and Undo puts both back. The board reads every open lead (500 at most) and the 50 that finished last. |
| `src/pages/toContact/` | To contact (`/to-contact`, and `/to-contact/clients` with the `clients` module): who to write to or call today, and why. `rule.ts` is the rule, the same for both lists (they wrote last; a step is due; `QUIET_HOURS`, 72, since the last contact), and the two things that put someone first whatever their stage: a client has asked to meet them (`introductionReason()`), or a client has just opened the people you sent (`linkOpenReason()`, `LINK_OPEN_HOURS`, 48). It is the rule Kith ATS's own agent runs on, so keep the two the same; `data.ts` reads who it could apply to (four filtered reads of `jobCandidates`, the people on open leads, and one read of `presentations(filter: { isAwaitingIntroduction: true })`), leaves out anyone under a do-not-message rule, reads the follow-up and introduction drafts still waiting (one request of `outreachDrafts`, `loadFollowUpDrafts()`), and writes the prompt "Copy draft prompt" copies; `ToContact.tsx` draws each person as Recruit UI's `RecordFollowUpCard`, which is laid out as a review card is (the cover, the face and name with icon links to reach them, the details as rows, "Why now", and the buttons at the foot): change how it looks in Recruit UI, never here. A press on a card opens the person. A press on a logging button logs a contact and the card then offers Undo; "Set next step" plans a later day. "Draft a follow-up" asks Kith ATS to write the next message to someone and keep it (`draftFollowUp`, with the card's reason and the channel of the last contact, LinkedIn when there is none), and the card shows it over a Copy in its `draft` slot. A card shows only the draft for its person and its own context (`draftFor` and `draftKey()`: their first place on a job, or the lead), never one about another job of theirs. "Dismiss draft" sets it aside. A draft Kith ATS's agent wrote by itself (`OutreachDraft.isAutomatic`, in a workspace that switched that on in Kith ATS) is titled "Draft by your agent"; one somebody asked for is "Draft". Someone a client has asked to meet and nobody has contacted since is first on Candidates ("Dana at Northwind wants an introduction"), on a job or not (`withIntroductions()`): their button is "Draft an introduction" (`draftIntroduction`, by the presentation's id), and a card that is not about a place on a job has no "Set next step". On Clients, the people on a lead whose client opened the people Kith Sourcing sent (`Opportunity.linkLastOpenedAt`) are first for 48 hours, the hiring manager on top, until someone is in touch with them ("Northwind opened the people you sent, 3 hours ago": the company, since nobody knows who opened it). A one-press log on the draft's own channel ("LinkedIn sent" with a LinkedIn draft, "Email sent" with an email one) marks it sent, and the Undo puts it back to waiting (`reviewOutreachDraft`). A drafts read that fails says so and the list still works. The app writes no message itself and sends none: a draft is Kith ATS's, asked for by a press, or the recruiter's own from "Copy draft prompt", or an agent's (see "Agents"). |
| `src/pages/rules/Rules.tsx` | Rules (`/rules`): the signed-in person's default screening rules and outreach tone, to read. Saving them is refused to this app (`updateRecruiterFramework`), so the screen links to Kith ATS. Do not add a form here. |
| `PARITY.md` | Every Kith ATS screen and where this app stands on it: matched, still to build, refused to an app like this, or waiting on a component. Read it before building a screen Kith ATS already has, and change a row when you change the app. |
| `src/people/data.ts` | Everything this app reads and changes about people: the types, the GraphQL, one function per read and per change. Screens call these and hold no GraphQL for people. |
| `src/people/ReviewCard.tsx`, `BoardCard.tsx` | A person as the Review and Screen lists show them (the full card), and as the board does (the small one). |
| `src/people/PersonDialog.tsx`, `src/people/person/` | The person view, opened from a job or (with no `job`) from the Rolodex: its header, availability, tabs and Yes/No foot, and one file per tab (`DetailTab.tsx`, `RolesTab.tsx`, `SignalsTab.tsx`, `CareerTab.tsx`, `ContactTab.tsx`, `ActivityTab.tsx`, `OutreachTab.tsx`, `CallsTab.tsx`, `AuditTab.tsx`). Each tab holds one kind of thing: add a tab for a new kind before you fold two together. `ActivityTab.tsx` is the latest 100 calls, messages and meetings logged with them, with a press to log one (`logTouch()` by their candidate id) and Undo. That is a separate record from "contacted about this job" in `ContactTab.tsx` (`recordCandidateContact`, which can move their stage): neither writes the other. `ShareDialog.tsx` is "Share profile". |
| `src/people/` (the rest) | Small shared pieces: `Decide.tsx` (Yes, No and the "Why?" sheet), `CurrentCompany.tsx` (a company that opens the career history), `Contacted.tsx` ("Contacted via"), `Favourite.tsx`, `LinkedIn.tsx`, `TransferDialog.tsx` ("Add to other project"), `work.ts` (what a card may ask the job screen to do). |
| `src/grades.ts` | This app's letter, words and colour for each grade. |
| `src/When.tsx` | Recruit UI’s `RelativeDate`, shared with Kith ATS. Dates on cards and profiles show the relative time and open the exact local timestamp. |
| `src/pages/Setup.tsx` | Key mode's first-run screen, which says how to get a key. OAuth mode never shows it. |
| `src/styles.css` | The two CSS lines the components need (keep every `@import` above the first `@source`). The look is the kit's Kith palette, which names its own faces; Schibsted Grotesk and JetBrains Mono are loaded in `src/main.tsx` from the `@fontsource-variable` packages, so they are built into the app and nothing is fetched from another site. |
| `index.html` | The page the app loads in. `data-theme="kith"` on `<html>` picks the kit's Kith palette (black and white, one blue, square panels, Schibsted Grotesk); `brand.colour` replaces only its blue. `class="antialiased"` smooths the text, as Kith ATS's own app does: keep both. |
| `tools/check.mjs`, `tools/browser.mjs` | Opens the running app in headless Chromium, photographs every screen in its `SCREENS` list at two widths, and fails on a page error or a sideways scroll. |
| `tools/pretend.mjs` | The pretend Kith ATS workspace behind `--sourcing` and `--people`: one job and people shaped like a real workspace's. It answers this app's requests by name. Add yours to it. It turns down the calls Kith ATS refuses an app signed in with Kith (`REFUSED` there), as Kith ATS does: never take a call off that list to make a check pass. |
| `tools/auth-check.mjs` | `pnpm check:auth`: tries sign-in in both modes against a pretend sign-in service and a pretend Kith ATS. No browser, no account. Run it after any change to `server.mjs`. |
| `api/`, `vercel.json` | One file per route for Vercel Functions, each handing the request to `server.mjs`. Vite builds the pages. |
| `render.yaml`, `.node-version` | Hosting on Render. |

## Add a screen

1. Write `src/pages/YourScreen.tsx`. Copy the shape of `Jobs.tsx`: a typed
   query string, a loader, `useLoad`, then `PageShell` > `PageHeader` > the
   kit's `ResourceList` (`Jobs.tsx` itself drops the visible header, as the
   list is plainly the screen, and keeps a `Heading` with `visuallyHidden`; its "New job"
   sits on the list's search row through `filterActions`), which draws the search box, the list, and what to
   show while loading, on an error and when there is nothing (`renderEmpty`,
   an `EmptyState`). A screen that is not a list uses a `Skeleton`, an `Alert`
   and an `EmptyState` itself.
2. Add it to `SCREENS` in `src/App.tsx`. Give it a `label` and an `icon` to put
   it in the menu (`group: "agents"` or `"tools"` for the menu's other
   groups: `GROUPS` there. A group shows once it holds a screen).
3. Add it to `SCREENS` in `tools/check.mjs`: a name, its path, and a selector
   that is there once it has loaded.
4. Run it, then look at it at 393px and 1440px wide (see "Check your work").

## Add a form

Copy `NewJobDialog` in `src/pages/Jobs.tsx`: the fields in state, one `save()`
that writes with `gql()` and throws when it fails, and the kit's `FormDialog`
(`@epicbagel/saas-kit/primitives/form-dialog`) round it, which keeps the
dialog open and shows the reason. A field is the kit's
`FormField` round an `Input`, a `NativeSelect` or a `Textarea`. A save that
takes two calls remembers the first (`created` there), so a second try does
not repeat it. Give the form's write a check in `WRITES` in `tools/check.mjs`.

## Rules

- **All data goes through `/api/graphql`**, with `gql()`. No other back end.
- **In OAuth mode (Sign in with Kith):**
  - **Never add a password**, a PIN, a shared login or a second way in.
    `APP_PASSWORD` is ignored in this mode on purpose. Who may come in is
    decided by Kith: a person must be in the workspace, and an admin lets
    someone in by inviting them there, not by a setting in this app.
  - **Never store a Kith key or a token outside the session cookie.** No
    `KITH_ATS_API_KEY`, no token in a database, a file, a log, `localStorage`,
    a query string or a second cookie. The tokens live encrypted in the
    `__Host-ats_session` cookie, which page code cannot read, and nowhere
    else. (`server.mjs` keeps a renewed session in memory for one minute so
    that two requests do not spend one refresh token twice. That is the whole
    exception.) The one case for a key is the public apply route: see below.
  - **Never put the client secret, `SESSION_SECRET` or a token in page code
    or in the repository**: nothing under `src/`, no `VITE_` variable, not in
    `kith.config.json`, not in a commit, not in an answer to the page. Only
    `server.mjs` reads them, from the host's settings. Do not print them.
  - **Never widen the two GET routes.** `GET /api/auth/login` and
    `GET /api/auth/callback` are the only addresses a page on another site
    may open, because a sign-in has to leave the app and come back. Do not
    add a third, do not let either take a POST's job, and do not make any
    other route answer a GET (bar `GET /api/session`, which tells a stranger
    nothing). Every other route stays a JSON POST from this app's own pages,
    bar `POST /api/upload`, which takes a file as its body (see "Files").
  - Leave the cookie as it is: `__Host-` prefix, `Secure`, `HttpOnly`,
    `SameSite=Lax`, `Path=/` and no `Domain`. That is what stops another
    customer's app on a neighbouring address from setting or reading it.
  - Sign-in starts from a link, not a form: the page rules allow a form to
    post to this app only. Do not loosen them for it.
  - The recruiter sets nothing. If sign-in fails on a hosted app, say what
    the page and the server's log say and that it is Kith's to fix. Do not
    ask them for a key, a secret or a password to work around it.
- **In key mode (hosting it yourself):** the key never appears in page code:
  nothing under `src/`, no `VITE_` variable, no query string. Only
  `server.mjs` reads `KITH_ATS_API_KEY`. Never take the key through a web
  page, and never print it or commit it. If the recruiter pastes it to you,
  put it in `.env` (git-ignored) and nowhere else. The password gate, its
  session cookie and its rate limit are not yours to weaken.
- **Never switch modes for the recruiter.** Do not remove Sign in with Kith to
  "simplify" a hosted app, and do not turn a self-hosted app's password into
  something weaker. Moving a self-hosted app to OAuth mode needs an OAuth
  client from the recruiter's sign-in service: the README says how.
- **Never store records anywhere else**: no database, no files, no
  `localStorage` for jobs, people or notes. If Kith ATS has no place for
  something, say so to the recruiter rather than keeping a second copy.
  (`localStorage` is fine for a remembered tab or filter.)
- **Files go through `POST /api/upload`, and nowhere else.** A page cannot
  send a file to storage itself: the page rules let it talk to this app only.
  `uploadFile()` in `src/upload.ts` posts the file to this app's server, which
  asks Kith ATS (as the signed-in person) where it goes, sends the bytes there
  and answers the file's key; the screen then names that key in
  `attachCandidateDocument`, `addCandidateFromCv` or `addJobDocument`. The
  route's rules are written above it in `server.mjs` and are not yours to
  loosen: the address the bytes go to comes from Kith ATS and never from the
  request, nothing but the bytes and their type is sent there, and the
  purposes, file types and size (15 MB) are fixed lists. Do not add a route
  that reads a file back, and do not add a storage address to the page rules:
  a document is opened from the link Kith ATS gives for it (`Candidate.cvUrl`,
  `JobDocument.downloadUrl`: ask for it when it is pressed, it lasts two
  minutes) with `window.open`. Under Vercel a request stops at 4.5 MB.
- **Use Recruit UI and the kit before writing a component.** Look in
  `node_modules/@recruiteros/recruit-ui/dist/recruit/*.d.ts` and
  `node_modules/@epicbagel/saas-kit/dist/primitives/*.d.ts` first: the comments
  there are the real documentation (many kit parts have none: `pnpm typecheck`
  catches a wrong prop in a second). Set a size, gap or variant with the
  component's own props, not a class. Tailwind classes are for page layout
  (a grid, a max width).
- **Check every screen at 393px wide** as well as on a desktop, by looking at a
  screenshot, before you say it is done. No sideways page scroll, nothing cut
  off, nothing cramped.
- **Anything open to the internet is a route in the PUBLIC ROUTES part of
  `server.mjs`**, following the rules written there, with its own rate limit.
  A public route has no signed-in person, so it works with the key. In OAuth
  mode there is no key, and the public routes answer 404 until the recruiter
  sets `KITH_ATS_API_KEY` as well as `PUBLIC_APPLY=1`: tell them that this
  puts a standing key on the app, and let them decide. Never give a public
  route a signed-in person's token.
- **A sign-in for each person on a team is OAuth mode.** Do not build one:
  no user table, no invite codes, no second password. In key mode, say that
  the app made with Kith's builder has it, or that their own OAuth client
  switches it on.
- **Build product screens from Recruit UI and the kit, in both modes.** The
  sign-in screens in `src/App.tsx` are made from the kit too. A new sign-in
  state gets a kit `Card`, `Alert` and `Button` like the ones there.
- Words on screen are for a recruiter: plain, no stage ids, no error codes.
- Keep it small. No state library, no test framework, no CSS files of your own.

## Check your work

```bash
pnpm build && pnpm start          # the built app, http://localhost:5700
node tools/check.mjs              # signs in, opens each screen, saves shots/*.png. Changes nothing.
node tools/check.mjs --move       # also moves one person a stage and back
node tools/check.mjs --new-job    # also opens a job with the New job form, then archives it
node tools/check.mjs --sourcing   # "Connect Kith Sourcing" in every state, against a pretend Kith ATS. Needs the build only.
node tools/check.mjs --people     # every screen against a pretend Kith ATS with people on a job and in the Rolodex, each screen's actions pressed once. Needs the build only.
node tools/check.mjs --update     # the "a newer starter is out" notice, against pretend releases. Needs the build only.
node tools/check.mjs --apps       # The way between Kith's apps, signed in with a pretend Kith: the links it offers, and none with a key. Needs the build only.
node tools/check.mjs --held       # Kith ATS saying "wait" (its request limit), against a pretend one: the screen waits, says so, and loads. Needs the build only.
pnpm check:auth                   # sign-in in both modes, against a pretend Kith. Needs no build and no account.
```

`tools/check.mjs` types the password, so by itself it covers a key-mode app.
On an OAuth-mode app it photographs the sign-in screen, says it cannot sign
in to Kith for you, and stops with a failure rather than waiting. To check
the screens behind sign-in, the recruiter signs in to the app in their own
browser and gives you the `cookie` request header of one request to it, and
you pass it for that run only: `SESSION_COOKIE='…' node tools/check.mjs`.
That cookie is their sign-in: never write it to `.env`, a file or a commit.

Open the PNGs and look at them: the check fails on a page error or a sideways
scroll, and cannot see a cramped or misaligned screen. The two flags change
real records, each read back from the API: ask the recruiter first, or use a
test workspace.

`check.mjs` has five parts: `SCREENS` (add each screen you build), `WRITES`
(add a check for each thing your screens save), Kith Sourcing (`--sourcing`:
it starts its own copy of the built app against a pretend Kith ATS, so it
needs no running app, no account and no sign-in, and saves `sourcing-*.png`),
starter updates (`--update`: the same, with a pretend `releases.json` two
releases ahead, saving `update-*.png`) and the check itself, which you can
leave alone. `--people` runs `SCREENS`
against the same pretend Kith ATS with people on its job (`tools/pretend.mjs`):
most have no grade, decision or photo, as most real people do, one has
everything and one has very long names. Look at the bare ones first: a screen
that only looks right for the rich one is not done. The pretend answers by
request name and does not check field names, so try a new request on a test
workspace too. It works out `lastContact` and the last-contact filters itself, by Kith ATS's rule as this app understands it, so Leads and To contact are worth a look on a test workspace too. Its follow-up and introduction drafts are fixed words that say they are pretend (no model is asked), kept one waiting to a person and context, and refused for someone under a do-not-message rule, as Kith ATS does. Two of its waiting drafts are the agent's own, two of its people are wanted by a client (one on the job, one on no job), and one lead's client opened the people sent three hours ago: it works out who is still owed an introduction itself. It does refuse a mutation Kith ATS refuses an app (`REFUSED`
in `tools/pretend.mjs`, with the same `FORBIDDEN`), but its list can be
behind Kith ATS's, which refuses every mutation it has not allowed by name: a
green check on a new call is not proof that a hosted app may make it. Its settings come from the environment or `.env`: `PORT`
(the app's port, 5700; `pnpm dev` puts the server on it and the pages on the
one after), `APP_URL` (the app's address, if it is somewhere else), `SHOTS`
(the folder for the pictures: `shots`, under where you run it), `CHROME_PORT`
(the port Chromium is driven through: 5719) and `CHROME` (its command:
`chromium`). Set `PORT` and `CHROME_PORT` when those ports are taken.

`pnpm dev` (http://localhost:5701) is for editing; the built app is what the
recruiter gets, and only it applies the page rules in `server.mjs` (see below).

## Starter updates

This app was made from the Kith ATS starter
(`https://github.com/kith-contact/ats-starter`), which keeps changing. Two
files say where the app stands:

- `starter.json`, in this repo: the release of the starter the app is up to
  date with.
- `releases.json`, on the starter's `main` branch: every release, newest
  first, with a title and a few plain lines on what changed. The starter
  tags each one `starter-v<version>`.

The app's server reads the starter's `releases.json` at most once an hour
(`POST /api/starter`, `server.mjs` "4c. Starter updates"). While a newer
release is out, `src/StarterUpdate.tsx` shows a thin notice under the header:
what is out, "What's new", "Copy update prompt" and a way to hide it until
the next release (remembered in that browser). The recruiter pastes the
prompt to you.

**Bringing a release in.** The app was copied from the starter, so the two
share no git history: never merge or rebase.

1. Read `BRIEF.md` and the git log, so you know what this app changed on
   purpose.
2. Add the starter as a remote named `starter` (if it isn't one) and fetch
   it with its tags.
3. The changes are the diff from `starter-v<the version in starter.json>` to
   `starter-v<the new one>`; `releases.json` says what each release is for.
4. Take each change that fits, by hand where the app has changed the same
   code. Keep what the app changed on purpose. Never take the starter's
   `kith.config.json` or `BRIEF.md` over the app's own. Say what you left
   out, and why.
5. Run the checks above.
6. Set `version` in `starter.json` to the new release. That is what tells
   the app it is up to date: the notice goes once this is live.

An app made before releases has no `starter.json`, and shows no notice. To
bring it up to date, compare it with the starter's `main` as it is, bring in
what fits the same way, and add `starter.json` with the newest release.

Keep the notice. If the recruiter wants none, delete `src/StarterUpdate.tsx`
and its line in `src/App.tsx`; the server's route can stay.

**In the starter itself** (not an app made from it), a change an app would
want is a release, in one commit: a new entry at the top of `releases.json`
(what a recruiter gets, in plain words, a line each), the same version in
`starter.json`, and after it is on `main` the tag `starter-v<version>` on
that commit. A fix is a patch, something new a minor. A kit bump by itself
is no release: it rides with the next one.

## Where the docs are

- https://docs.kith.contact/llms.txt : the index. Start here.
- https://docs.kith.contact/schemas/ats.graphql is the published member schema. Search for the type or call your screen needs. Check a saved change through the signed-in desk against the same test workspace.
- Recruit UI: https://github.com/RecruiterOS/recruit-ui (README), and the
  `.d.ts` files named above.

## Things to know up front

**Kith ATS** serves its API at `https://ats.kith.contact/api/graphql`. Accounts and keys are at `ats.kith.contact`
(`/sign-up`, then `/key`), the docs are `docs.kith.contact`, Recruit UI is the
GitHub organisation `RecruiterOS`, and the kit is `@epicbagel/saas-kit`.

**The API**

- This app has a server because whatever speaks to Kith ATS holds something
  that must not reach a browser. In key mode it is the key: a key acts as the
  member who made it and can do everything they can, there are no narrower
  keys, and so there is one password in front of it. In OAuth mode it is the
  client secret and each person's tokens: a token acts as the person who
  signed in, in the one workspace this app is for, and can do what a member
  can, apart from making keys or approving a CLI login.
- In OAuth mode Kith ATS answers 401 when it no longer takes a token.
  `server.mjs` renews the token once and asks again; if that fails the person
  is signed out (`APP_SIGNED_OUT`) and sees the sign-in screen. A 403 means
  the person is not in the workspace: `server.mjs` passes it on as
  `APP_NOT_A_MEMBER` and the app shows "You're signed in, but you're not in
  this workspace". Neither is a bug in your screen.
- A document may ask for introspection (`__schema`, `__type`) twice at most.
- A query may be 12 levels deep at most, and a list costs three of them
  (`jobs { edges { node {`), so three lists nested in each other leave room
  for little else. Too deep is `QUERY_TOO_COMPLEX`: ask in two requests.
- In key mode a wrong key answers HTTP 401 `{"error":"Invalid API key"}`, not
  a GraphQL error. `server.mjs` turns it into `APP_KEY_REFUSED` and the app
  shows the set-up screen.
- The schema lists stages alphabetically. Their order is in `src/stages.ts`.
  The eleven stages are fixed: a workspace cannot add, hide or rename one, so
  rename them in `stages.ts` and leave the ids.
- A person on a job is a `JobCandidate` with its own `id`, not the candidate's.
  `moveJobCandidate` takes that id and `expectedVersion` (the row's `version`);
  a stale one is refused with `STALE_VERSION`. See `movePlace()` in
  `src/people/data.ts` and `work` in `Job.tsx`.
- Yes and No are `decideJobCandidate`, not a stage. A move to a stage that
  contradicts a decision clears it.
- Every list is paged, 200 rows at most: use `allPages()`.
- **Kith ATS's request limit.** Signed in with Kith, each person may make a
  set number of requests a minute through an app (about two a second, kept
  up), and the app a larger number for everyone together. Past that Kith ATS
  runs nothing and answers 429 with how long to wait.
  `server.mjs` passes that to the page (429 `APP_SLOW_DOWN`, with
  `retry-after`), and `inTurn()` in `src/api.ts` deals with it for every
  request at once: six are out at a time, and when one is told to wait they
  all hold until then and it is sent again, for up to two minutes. So:
  - send every request through `gql()`, `post()` or `uploadFile()`. A `fetch`
    of your own to `/api/graphql` or `/api/upload` skips the gate;
  - never write a retry or a wait of your own around a request, and never
    wait in `server.mjs`: a host ends a request that is held open;
  - a screen that reads thousands of rows takes minutes at 200 rows a
    request, and holds up every other screen the person opens meanwhile. Ask
    for less: filter in the query (`filter:`), ask only for the fields the
    screen shows, and read the rest when the person asks for it, not on
    opening the screen;
  - a `RATE_LIMITED` among a request's `errors` is a different thing: a limit
    that is part of the product, such as searches in an hour. Say what it
    says; it is not sent again.
- `createJob` accepts a title, optional client and initial brief fields in one request. Use `editJobBrief` for revisions to an existing job.
- `addCandidates` does not add someone twice: the same LinkedIn profile or email
  returns the record it has, with `wasCreated` false.
- Notes are for candidates only (`addCandidateNote`). A call, email or meeting
  with anyone is `recordTouch`, which records no author unless you pass
  `authorId` (`viewer.user.id`). It takes a `personId`, a `candidateId` or a
  `clientContactId`. Pass `externalSource` and an `externalId` of your own
  (one per thing logged) and the call is safe to repeat: the same id is
  stored once for a person, and `wasCreated` says which it was. See
  `logTouch()` in `src/pages/activity/data.ts`. `touches(filter:)` narrows by
  `occurredFrom`, `occurredBefore`, people, companies, jobs, opportunities,
  `channels` and `direction`: ask for a stretch of time, never every touch.
- A follow-up task (`createRecruitingTask`) must belong to a job, and tasks
  can be listed by job or by assignee, not by candidate.
- `people(filter: { search })` matches a name or a job title only.
- One human can be three records: a `Person`, a `Candidate` and a
  `ClientContact`, each with its own name, title, email and phone.
  `updateCandidate` and `updatePerson` do not keep them in step, so an edit
  screen writes every record the person has.
- A company that is only someone's employer becomes a lead or client with
  `addCompany` (by name), not `updateCompany`.
- `Candidate.history` is what has happened to a person on every job;
  `Job.auditTrail(filter: { candidateId })` is one job's. Both hold stage
  moves, decisions and notes only. Interviews and offers are in neither: read
  them from `JobCandidate.interviews` and the place's offer fields. There is
  no list of every interview.
- An offer or a hire is two calls: `moveJobCandidate`, then `updatePlacement`
  with the `placementVersion` the move returned (not `version`). The fields
  that belong to a hire are refused (`NOT_A_PLACEMENT`) until the stage is
  `HIRED`.
- A deal is an `Opportunity`. The schema lists its stages alphabetically too;
  the order is `IDENTIFIED`, `CONTACTED`, `REPLIED`, `INTRO_REQUESTED`,
  `TERMS_AGREED`, `WORKING`, then `CLOSED` or `LOST`.
- Nothing in the API sends an email: `recordPresentation` and `recordTouch`
  record that something was sent.
- Whatever a public route writes is recorded as done by the key's owner (a
  note's author, "added by" in the history): the app has to say in its own
  words that it came from a form. What a signed-in person writes in OAuth
  mode is recorded as done by them.
- The docs mention a "test workspace". There is no documented way to get one,
  so ask the recruiter before writing practice records into their account.

**Recruit UI and the kit**

- Recruit UI is not on npm. It is installed from GitHub at a pinned commit
  (tag `v0.42.0`, see `package.json`). To update: `git ls-remote
  https://github.com/RecruiterOS/recruit-ui`, then the full SHA of the newest
  tag. The docs' `shadcn add` line installs source with other import paths: do
  not use it here.
- Import one component per path: `@recruiteros/recruit-ui/recruit/<name>` and
  `@epicbagel/saas-kit/primitives/<name>`. The two blocks, `InterviewScheduler`
  and `PlacementTermsBlock`, come from `@recruiteros/recruit-ui/blocks`. The
  docs' component pages list props with no import line and name types they do
  not show. Read the `.d.ts`.
- Recruit UI covers candidates, jobs, calls and documents, a lead (`LeadCard`,
  `LeadHeader`) and what is said and owed to anyone (`RecordTouchTimeline`,
  `RecordActivityFields`, `RecordNextStep`, `RecordFollowUpCard`). It has
  nothing for companies, tasks or placements. The frame, forms, dialogs, lists,
  empty states and stat tiles are the kit's (about 180 primitives), which
  Kith's docs do not describe. The usual parts: a page's buttons are
  `PageHeaderActions` (they fold into one menu on a phone), a confirmation is
  `ArchiveConfirmationDialog` or `DeleteConfirmationDialog`, a row in a list is `Item`, a
  form is `FormDialog`, label-and-value facts are `DefinitionList`,
  number tiles are `StatsStrip`, tabs are `ChipTabs` or `Tabs`, a section's
  heading is `SectionHeader`. A table is the kit's `Table` (`primitives/table`:
  `TableHead` and `TableCell` take `visibility` to drop a column on a phone);
  where the rows read better as cards on a phone, draw a card for each there.
- **The two screens are composed the way Kith ATS's own app composes them**,
  from the same parts, so a new screen that copies them looks like the
  product. The jobs list is the kit's `ResourceList` (one column of cards)
  round a `JobSummaryCard` with a logo, a client badge and the same rows on
  every card. A job's tabs are the kit's `PageTabs`. Review and Screen are
  `CandidateCardList` round a `CandidateReviewCard`: `CandidateHeaderActions`
  (`CandidateFavouriteButton`, `CandidateIconAction`, the LinkedIn
  `CandidateProfileLinkButton`), a `CandidateQuote` for the latest note, the
  facts (the company is a `CurrentCompanyPopover` that opens
  `CandidateCareerHistoryPanel`), the "Why" as `insight`, and a
  `CandidateReviewActionRow` holding `CandidateDecisionButtons` (with
  `CandidateDecisionReasonSheet`) or `CandidateStageActions` (with
  `CandidateContactChannelsMenu`). The board is `CandidatePipelineBoard` with
  its own toolbar and a `CandidatePipelineCard` that carries the same company
  popover, a `CandidateGradeBadge` and a Yes or No `Badge`. A person is
  `CandidateProfileDialog` with `CandidateDetailHeader`, `CandidateActionMenu`
  and `CandidateDetailTabs` over `CandidateJobEvidence`,
  `CandidateDecisionSummary`, `CandidateNoteList` (`CandidateNoteComposer`,
  `CandidateNoteCard`), the kit's `TagInput`, `CandidatePipelineList` (with
  `CandidateAddToJobPopover` and `CandidateSummaryBullets`), `DocumentList`,
  `CandidateCareerHistoryTimeline`, `CandidateFactList`,
  `CandidateContactDetails`, `CandidateChannelLog` and
  `CandidateDefinitionSection`. The menu is
  the kit's `Sidebar` with `SidebarBrand`, group labels, tooltips and
  `SidebarRail`. Reach for these before anything plainer.
- **A card shows every line Kith ATS holds, and still has a shape with none.**
  Most people in a real workspace have no grade, no decision, no photo and no
  banner. `ReviewCard.tsx` gives them initials, the stock banner and
  "Grade —", so a list of cards is one shape. Build a new card the same way
  and look at it with `--people` before a rich example.
- `PARITY.md` lists every Kith ATS screen and where this app stands on it.
  What Kith ATS's own app shows that this one does not yet, each with a
  Recruit UI component waiting: sharing a profile with a client
  (`CandidateShareDialog`, `CandidateSharedProfileButton`, with
  `createProfileShare`), ticking several people to rule out at once
  (`CandidateSelectableAvatar` and the kit's `BatchActionBar`), a person's
  calls (`CandidateCallList`), relationship signals (`CandidateSignalList`),
  suggested roles (`CandidateSuggestedRolesPanel`), drafted outreach
  (`CandidateOutreachComposer`, with `draftOutreach`), and a job's brief
  (`JobBriefCard`).
- Kith ATS drafts a follow-up when asked and keeps it (`draftFollowUp`,
  `outreachDrafts`, `reviewOutreachDraft`): To contact uses all three, and
  `draftIntroduction` for someone a client asked to meet (the presentation's
  answer must be `WANTS_INTRO`; the draft is of kind `INTRODUCTION`, to the
  person and about the presentation's opportunity, never a place on a job).
  Whether Kith ATS's agent also drafts by itself is a workspace admin's
  switch in Kith ATS, which an app like this may not change: show its drafts
  (`isAutomatic`), do not build the switch. It
  refuses a draft to someone under a do-not-message rule
  (`RESTRICTION_IN_FORCE`) and allows a workspace so many an hour
  (`RATE_LIMITED`); say each in a plain sentence, as `draftFollowUp()` in
  `src/pages/toContact/data.ts` does. Nothing sends a draft: the recruiter
  copies it and sends it themselves.
- What Kith ATS's own app does that an app like this is refused, so do not
  build it: enriching a profile (`enrichCandidate`), running, hiring or
  switching on an agent (`runAgent`, `hireAgent`, `addDefaultAgents`),
  connecting, syncing or disconnecting a call recorder (`connectCallNotes`,
  `syncCallNotes`, `disconnectCallNotes`), Kith's own dictation for voice
  notes (`startDictationSession`), and taking a contact off the record (no
  call for it). A screen for one of these links to Kith ATS instead
  (`kithAts` from `GET /api/session`), as `src/pages/rules/Rules.tsx` does.
- **Agents.** An agent is not built or run in this app: Kith ATS runs its
  own, and a recruiter's own is made outside (Claude Code, or a scheduled
  Claude task with the Kith ATS connector). What this app does is show a
  person what an agent left for them and let them answer it. So an agent
  writes its work into Kith ATS (a note, a touch, a next step, a workspace
  field on a person), a screen in the menu's Agents group
  (`group: "agents"`) reads it, and what the person decides is saved back to
  Kith ATS, where the agent reads it next time. Never keep an agent's output
  in this app, and never let a button here send a message by itself: nothing
  in the API sends one.
- This app has stand-ins for setting a person's owner
  and who knows them (the "Team" section of `person/ContactTab.tsx`, read-only
  here), and the dock at the foot of a person (the `footer` of
  `PersonDialog.tsx`).
- A reason for a Yes or No is typed or picked, not spoken: `voice={false}` on
  the sheet in `src/people/Decide.tsx`. The comment there says how to turn
  speech on.
- A grade from Kith ATS is `A`, `B`, `C` or `REJECT`. `GRADES` in
  `src/grades.ts` holds this app's letter, words and colour for each: use it
  wherever a grade shows.
- A person's `photoUrl` and `bannerUrl`, and a company's `logoUrl`, are
  addresses of pictures (the page rules in `server.mjs` allow any `https:`
  picture). A banner made from a cached LinkedIn cover is good for an hour:
  read it again, do not store it.
- Use Recruit UI's `CandidatePipelineBoard` for candidate and lead boards. It uses
  SaaS Kit's `ResourceList` board. On a phone, `defaultStage` selects an opening
  column while preserving the stage order and the reader’s subsequent tab choice.
  The job board starts at the first stage with a visible candidate.
  For leads, use `LeadCard` as the card, `leadBoardLabels` as the labels and
  `leadBoardEmpty` as the empty state. All three come from
  `@recruiteros/recruit-ui/recruit/lead-card`. Omit `onMove` for a read-only board.
- In the frame, the kit's `BackBar` makes the page 16px too wide from 1024px
  up. `Job.tsx` shows it on a phone only (`visibility="mobile"`), as Kith
  ATS's own app does; on a desktop the way back is the menu.
- `CandidateFactList` brings its own inset and a "Facts" heading. It suits a
  tab of the person view, whose sections each bring their own inset
  (`bodyClassName="p-0"` on the dialog); elsewhere in a dialog use the kit's
  `DefinitionList`.
- `CurrentCompanyPopover` does not wrap or shorten a long company name, so on a
  phone a very long one runs to the card's edge. That is Recruit UI's to fix.
- `CandidateProfileHeader` wraps wide aside actions on a phone.
- `InterviewScheduler` uses `entryTimeZone` for the form and keeps the
  scheduled instant in UTC. `timeZone` shows a second clock.
  `PlacementTermsBlock` accepts terms with a fee still to be agreed.
- Small traps in the kit: `CardContent` has no top padding without a
  `CardHeader`; `DefinitionItem` breaks a long value such as an email
  mid-word, so give it a line of its own; a grid column needs `min-w-0` or one
  long line makes a phone page scroll sideways.
- `lucide-react` 1.x has no brand icons (no `Linkedin`).
- `@vitejs/plugin-react` 6 needs Vite 8. Keep the two together.

**Running and hosting**

- An app made with Kith's builder is hosted by Kith: a push to its main branch is the deploy, and its settings are Kith's. There is nothing to enter anywhere.
- Hosting it yourself: follow the Vercel or Render section of the README. Enter credentials directly in the host settings. For each new API route, export the shared handler from the matching file in `api/` (`api/auth/login.js` is one line: copy it).
- `kith.config.json` is read by the build for the pages. `server.mjs` reads it too, but so far only for its name in the start-up line. Before a route in `server.mjs` comes to depend on it under Vercel, check the file is in the function's bundle (`includeFiles` in `vercel.json` puts it there).

- The app needs a host that runs Node, not a static host. `render.yaml` is
  written for Render. Its build and start commands have been run from nothing
  in a clean container (the official Node image at `.node-version`,
  `NODE_ENV=production`, no cached packages) and checked with `tools/check.mjs`,
  but not on Render itself: read the build log on the first deploy. The host
  must be able to fetch a `github:` dependency. `PUBLIC_APPLY` is listed
  there, off.
- Every package is in `dependencies`, the build tools included (Vite,
  TypeScript, Tailwind, the types). A host sets `NODE_ENV=production`, a plain
  `pnpm install` then leaves out `devDependencies`, and the build fails with
  `tsc: not found`. Add a package with `pnpm add`, never `pnpm add -D`.
- The host's health check is `GET /api/session`: it answers 200 to anyone, in
  both modes, signed in or not, with no key set, and gives nothing away (a
  signed-in person is told their own name and email, and nobody else's).
  Keep it that way.
- `server.mjs` sends a content security policy with the built pages
  (`PAGE_RULES`): scripts, styles, fonts and requests from this app only,
  pictures from any https address. A new embed (a video, a map, a font from
  another site) works under `pnpm dev` and is blocked in the built app until
  you add its address there. Add only what the feature needs.
- `server.mjs` refuses any query that names a call which hands out a key or a
  sign-in link (`NEVER`). Leave that list alone.
- In key mode, sign-in allows five wrong tries from one address and fifty in
  all per fifteen minutes, counted in memory. Restarting the server clears the
  count. OAuth mode has no password to guess, so no such limit.
- In OAuth mode a person stays signed in for thirty days after their last
  visit. Their token is renewed as it runs out, and each renewal replaces the
  cookie. On a host that runs several copies of the server at once, two
  requests can, rarely, both try to renew one token: the sign-in service then
  ends that sign-in and the person has to sign in again. Do not "fix" this
  with a database of tokens.
