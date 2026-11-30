# For the assistant

A recruiter, who is not a developer, has asked you to build or change their own
ATS. This app is the starting point. The plumbing is done: read it, leave it
as it is, and spend your time on screens.

Their records live in **Kith ATS**, reached through its GraphQL API. This app
is screens over that API, built from **Recruit UI** (recruiting components) and
**@epicbagel/saas-kit** ("the kit": layout, forms, dialogs, everything else).

## Ask first

Before you build, ask the recruiter one thing: do they fill jobs for client
companies (an agency), or hire for their own company (in-house)? Set `KIND` in
`src/stages.ts` to match. It picks the stage words ("Sent to client" and
"Placed", or "Shortlisted" and "Hired") and whether a job has a client. Kith
ATS itself speaks agency: a job has a `client`, an offer is a `placement` with
fees and a guarantee. For an in-house team, leave those out of the screens.

## Layout

| File | What it is |
|---|---|
| `server.mjs` | The whole back end: settings, the password gate, `POST /api/graphql` (passed on to Kith ATS with the key added), the public routes, the built pages. Node only, no packages. |
| `src/api.ts` | `gql()` for one request, `allPages()` for a whole list, `useLoad()` for a screen's data, `ApiError`. |
| `src/stages.ts` | The eleven pipeline stages in their real order, with this app's words for each: an agency's and an in-house team's, picked by `KIND`. |
| `src/App.tsx` | The frame (menu at the side, a sheet on a phone), sign-in, and `SCREENS`, the list of screens. |
| `src/FormDialog.tsx` | The shell for a form: a dialog on a desktop, a sheet on a phone, with Cancel, Save and the reason a save failed. |
| `src/pages/Jobs.tsx` | Open jobs with a count per stage, and "New job". The pattern for a list screen and for a form. |
| `src/pages/Job.tsx` | A job's pipeline board, with a move and a person dialog. The pattern for a read, a write and a failed write. |
| `src/pages/Setup.tsx` | The first-run screen that says how to get a key. |
| `src/styles.css` | The two CSS lines the components need. Keep every `@import` above the first `@source`. |
| `tools/check.mjs`, `tools/browser.mjs` | Opens the running app in headless Chromium, photographs every screen in its `SCREENS` list at two widths, and fails on a page error or a sideways scroll. |
| `api/`, `vercel.json` | Vercel Functions reuse the password gate and GraphQL handler. Vite builds the pages. |
| `render.yaml`, `.node-version` | Hosting on Render. |

## Add a screen

1. Write `src/pages/YourScreen.tsx`. Copy the shape of `Jobs.tsx`: a typed
   query string, a loader, `useLoad`, then `PageShell` > `PageHeader` > content,
   with a `Skeleton` while loading, an `Alert` for an error and an `EmptyState`
   for nothing to show.
2. Add it to `SCREENS` in `src/App.tsx`. Give it a `label` and an `icon` to put
   it in the menu.
3. Add it to `SCREENS` in `tools/check.mjs`: a name, its path, and a selector
   that is there once it has loaded.
4. Run it, then look at it at 393px and 1440px wide (see "Check your work").

## Add a form

Copy `NewJobDialog` in `src/pages/Jobs.tsx`: the fields in state, one `save()`
that writes with `gql()` and throws when it fails, and `FormDialog` round it,
which keeps the dialog open and shows the reason. A field is the kit's
`FormField` round an `Input`, a `NativeSelect` or a `Textarea`. A save that
takes two calls remembers the first (`created` there), so a second try does
not repeat it. Give the form's write a check in `WRITES` in `tools/check.mjs`.

## Rules

- **All data goes through `/api/graphql`**, with `gql()`. No other back end.
- **The key never appears in page code**: nothing under `src/`, no `VITE_`
  variable, no query string. Only `server.mjs` reads `KITH_ATS_API_KEY`. Never
  take the key through a web page, and never print it or commit it. If the
  recruiter pastes it to you, put it in `.env` (git-ignored) and nowhere else.
- **Never store records anywhere else**: no database, no files, no
  `localStorage` for jobs, people or notes. If Kith ATS has no place for
  something, say so to the recruiter rather than keeping a second copy.
  (`localStorage` is fine for a remembered tab or filter.)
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
  `server.mjs`**, following the rules written there. The password gate, the
  session cookie and the rate limits are not yours to weaken. If the recruiter
  needs a sign-in for each person on a team, say that it needs a real sign-in
  service and ask before building one.
- Words on screen are for a recruiter: plain, no stage ids, no error codes.
- Keep it small. No state library, no test framework, no CSS files of your own.

## Check your work

```bash
pnpm build && pnpm start          # the built app, http://localhost:5700
node tools/check.mjs              # signs in, opens each screen, saves shots/*.png. Changes nothing.
node tools/check.mjs --move       # also moves one person a stage and back
node tools/check.mjs --new-job    # also opens a job with the New job form, then archives it
```

Open the PNGs and look at them: the check fails on a page error or a sideways
scroll, and cannot see a cramped or misaligned screen. The two flags change
real records, each read back from the API: ask the recruiter first, or use a
test workspace.

`check.mjs` has three parts: `SCREENS` (add each screen you build), `WRITES`
(add a check for each thing your screens save) and the check itself, which
you can leave alone. Its settings come from the environment or `.env`: `PORT`
(the app's port, 5700; `pnpm dev` puts the server on it and the pages on the
one after), `APP_URL` (the app's address, if it is somewhere else), `SHOTS`
(the folder for the pictures: `shots`, under where you run it), `CHROME_PORT`
(the port Chromium is driven through: 5719) and `CHROME` (its command:
`chromium`). Set `PORT` and `CHROME_PORT` when those ports are taken.

`pnpm dev` (http://localhost:5701) is for editing; the built app is what the
recruiter gets, and only it applies the page rules in `server.mjs` (see below).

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

- A key acts as the member who made it and can do everything they can. There
  are no narrower keys, which is why this app has a server and a password.
- A document may ask for introspection (`__schema`, `__type`) twice at most.
- A query may be 12 levels deep at most, and a list costs three of them
  (`jobs { edges { node {`), so three lists nested in each other leave room
  for little else. Too deep is `QUERY_TOO_COMPLEX`: ask in two requests.
- A wrong key answers HTTP 401 `{"error":"Invalid API key"}`, not a GraphQL
  error. `server.mjs` turns it into `APP_KEY_REFUSED` and the app shows the
  set-up screen.
- The schema lists stages alphabetically. Their order is in `src/stages.ts`.
  The eleven stages are fixed: a workspace cannot add, hide or rename one, so
  rename them in `stages.ts` and leave the ids.
- A person on a job is a `JobCandidate` with its own `id`, not the candidate's.
  `moveJobCandidate` takes that id and `expectedVersion` (the row's `version`);
  a stale one is refused with `STALE_VERSION`. See `move()` in `Job.tsx`.
- Yes and No are `decideJobCandidate`, not a stage. A move to a stage that
  contradicts a decision clears it.
- Every list is paged, 200 rows at most: use `allPages()`.
- `createJob` accepts a title, optional client and initial brief fields in one request. Use `editJobBrief` for revisions to an existing job.
- `addCandidates` does not add someone twice: the same LinkedIn profile or email
  returns the record it has, with `wasCreated` false.
- Notes are for candidates only (`addCandidateNote`). A call, email or meeting
  with anyone is `recordTouch`, which records no author unless you pass
  `authorId` (`viewer.user.id`).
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
  words that it came from a form.
- The docs mention a "test workspace". There is no documented way to get one,
  so ask the recruiter before writing practice records into their account.

**Recruit UI and the kit**

- Recruit UI is not on npm. It is installed from GitHub at a pinned commit
  (tag `v0.39.0`, see `package.json`). To update: `git ls-remote
  https://github.com/RecruiterOS/recruit-ui`, then the full SHA of the newest
  tag. The docs' `shadcn add` line installs source with other import paths: do
  not use it here.
- Import one component per path: `@recruiteros/recruit-ui/recruit/<name>` and
  `@epicbagel/saas-kit/primitives/<name>`. The two blocks, `InterviewScheduler`
  and `PlacementTermsBlock`, come from `@recruiteros/recruit-ui/blocks`. The
  docs' component pages list props with no import line and name types they do
  not show. Read the `.d.ts`.
- Recruit UI covers candidates, jobs, calls and documents. It has nothing for
  companies, deals, tasks or placements. The frame, forms, dialogs, lists,
  empty states and stat tiles are the kit's (about 180 primitives), which
  Kith's docs do not describe. The usual parts: a row in a list is `Item`, a
  form is `FormDialog` here, label-and-value facts are `DefinitionList`,
  number tiles are `StatsStrip`, tabs are `ChipTabs` or `Tabs`, a section's
  heading is `SectionHeader`. The kit has no table: write a plain `<table>`
  in a `Card` for a desktop and a card for each row on a phone.
- `Job.tsx` does not show a job's brief (description, must-haves).
  `JobBriefCard` is the component for it.
- The pipeline board shows one stage at a time on a phone, and opens on the
  first stage even when it is empty. Check the installed board types before changing its initial stage. The board is generic, so it works for deals
  too: pass every label.
- The board's and the cards' default wording says "candidates": change it with
  `labels` and `empty`.
- In the frame, the kit's `BackBar` makes the page 16px too wide from 1024px
  up. `Job.tsx` puts the way back in `PageHeader`'s `eyebrow` instead.
- `CandidateFactList` brings its own inset and a "Facts" heading, so it sits
  off the edge of a dialog's header. In a dialog use the kit's `DefinitionList`.
- `CandidateProfileHeader` with `actionsPlacement="aside"` puts its actions over
  the name on a phone. Put a control such as a stage select in the body.
- `InterviewScheduler` holds one appointment and takes its date and time in
  UTC whatever `timeZone` says. `PlacementTermsBlock` requires a fee.
- Small traps in the kit: `CardContent` has no top padding without a
  `CardHeader`; `DefinitionItem` breaks a long value such as an email
  mid-word, so give it a line of its own; a grid column needs `min-w-0` or one
  long line makes a phone page scroll sideways.
- `lucide-react` 1.x has no brand icons (no `Linkedin`).
- `@vitejs/plugin-react` 6 needs Vite 8. Keep the two together.

**Running and hosting**

- Follow the Vercel section of the README. Enter credentials directly in the host settings. For each new API route, export the shared handler from the matching file in `api/`.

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
- The host's health check is `GET /api/session`: it answers 200 without the
  password and with no key set, and gives nothing away. Keep it that way.
- `server.mjs` sends a content security policy with the built pages
  (`PAGE_RULES`): scripts, styles, fonts and requests from this app only,
  pictures from any https address. A new embed (a video, a map, a font from
  another site) works under `pnpm dev` and is blocked in the built app until
  you add its address there. Add only what the feature needs.
- `server.mjs` refuses any query that names a call which hands out a key or a
  sign-in link (`NEVER`). Leave that list alone.
- Sign-in allows five wrong tries from one address and fifty in all per fifteen
  minutes, counted in memory. Restarting the server clears the count.
