# Kith ATS starter

Your own applicant tracking system, built on Kith ATS. Kith ATS keeps the
records (jobs, candidates, where each person stands); this app is the screens
you look at them through, and it is yours to change. It starts with Kith
ATS's own screens (`PARITY.md` lists them all and where each stands), built from the same parts as Kith ATS's own app and set in the same
typeface. The first is your open jobs: each with its client, how many people
are waiting for review, how many are in the pipeline and when it was last
touched, a search box, and a button to open a new job. The second is a job,
with its people three ways:

- **Review**: the queue of people waiting for a Yes or No, each a full card
  (photo and banner, role, company and how long they have been there, when they
  were sourced, grade, location, why they fit, the latest note). Yes and No
  ask why, and "Add to other project" puts someone on another job too.
- **Screen**: the people you kept, with the next step for each ("I've reached
  out", "They've replied", …), how you contacted them, rule out and withdrew.
- **Board** shows everyone by stage. Drag a card or use its move menu with a keyboard or touch. On a phone, the board opens on the first stage with someone in it.

A job also has its brief (with must-haves to change in place), its placements
and its documents: drop a file and Kith ATS reads it into the brief.

Open anyone to see why they were sourced, the decision and grade, notes (and
leave one), tags, every job they are on, their documents and career, who on
the team knows them and how to reach them.

The **Rolodex** is everyone you know, on a job or not: search, filters, people
with a signal about them (a job move, a promotion), favourites, and "New
contact" from a few typed words.

**Placements** is everyone you have placed, with the start date, fee and
owner of each.

**Calls** is the inbox of call transcripts to match to a person (calls arrive
from a call-notes service connected in Kith ATS). **Rules** shows your default
screening rules and outreach tone, which are set in Kith ATS.

**Clients** (for an agency) is every client and lead: contacts, the jobs you
are filling for them and, with the go-to-market module, their pitch pages.

**Leads** (for an agency) is the companies you are trying to win, as a board
from not contacted to done: who is hiring, what to do next, and the last
contact with them.

**To contact** is who to write to or call today, and why: they wrote last, a
step you planned is due, or it has been three days. One press logs what you
did. "Draft a follow-up" asks Kith to write the next message to someone, for
you to copy and send yourself. Someone a client has asked to meet goes to the
top, with "Draft an introduction", and so do the people at a client that has
just opened the people you sent. Nothing is sent from the app.

The first thing you see after signing in is a call-out headed "Don't request
it. Build it." It is the answer to "what do I do
now?": see "Your first change" below.

Above your jobs is Kith Sourcing ("Need people for a role?" until it is
connected, then a place to drop a brief): see "Kith Sourcing" below.

It is made to be extended by an AI coding assistant. Open this folder in one
and say what you want: "add a screen that lists everyone I have placed". The
assistant's instructions are in `AGENTS.md`.

## Two ways to run it

**Hosted by Kith.** If you made this app with Kith's builder, Kith hosts it
and has already set everything it needs. There is nothing for you to set: no
key, no password, no settings. Your team opens the app's address and presses
**Sign in with Kith**. Each person signs in with their own Kith account, and
only people in your Kith workspace get in. To let someone in, invite them to
the workspace. To change the app, change the code and push: that is the
deploy. The rest of this page is for the other way.

**Hosting it yourself.** You run the app on your own computer or your own
host, and you choose how people get in:

- **A key and a password** (the simplest). The app holds one Kith ATS key and
  asks everyone for one shared password. "Run it on your computer" and "Put it
  on the internet" below set this up.
- **Sign in with Kith, with your own OAuth client.** Each person signs in as
  themselves and there is no shared password. See "Sign in with Kith on your
  own host" below.

The app picks between them by its settings: with `KITH_OAUTH_CLIENT_ID` set it
uses Sign in with Kith, and without it the key and the password.

## What kind of ATS it is

`kith.config.json`, at the top of the project, says who the app is for and
what it does. Kith's builder fills it in. If you copied the template yourself,
it holds the defaults, and you (or your assistant) change it:

```json
{
  "version": 1,
  "mode": "agency",
  "modules": ["hiring", "clients"],
  "brand": { "name": "My ATS", "colour": null, "logoUrl": null },
  "companyLogoLookup": false,
  "stages": {},
  "repo": null,
  "vanilla": true
}
```

- `mode`: `"agency"` if you fill jobs for client companies, `"in-house"` if
  you hire for your own company. It picks the words for the stages.
- `modules`: what the app does. Any of `"hiring"`, `"sourcing"`, `"clients"`
  and `"gtm"`.
- `brand`: the app's name, its accent colour as hex (`"#0f766e"`), and the
  address of a logo.
- `companyLogoLookup` defaults to `false`. Client companies show their stored logo or initial. Set this to `true` and rebuild to look up a missing logo using the recorded website domain at ReplyNodes, then Google. The app’s own brand uses `brand.logoUrl`.
- `stages`: your own word for a stage, such as `{ "SHORTLISTED": "Put
  forward" }`. Kith ATS has eleven stages and they are fixed: you can rename
  one here, not add or remove one.
- `repo`: the GitHub repository this app's code lives in, as `"owner/name"`
  (the repository's GitHub address works too). Kith's builder writes it. With
  it, the call-out on the first screen links to the repository and its prompt
  names it and says the app deploys on every push to main, so set it by hand
  only when that is true of your host. Left `null`, the call-out says "this
  ATS's repo" and guesses at nothing.
- `vanilla`: `true` while the app is still the starting version. Set it to
  `false` once it has had its first real change, and the call-out and the
  "Vanilla" tag go for good. "Build with Claude Code" stays in the menu.

A value the app does not understand is ignored and the default used, so a
slip in this file never stops the app. It is committed with the code: never
put a key or a password in it.

## Your first change

A new app opens with a call-out at the top of the first screen, and a small
"Vanilla" tag beside the app's name on every screen. Together they say: this
is the vanilla version, it works, and the next move is to make it yours in
Claude Code. The call-out gives two steps and one button:

1. **Open Claude Code**, Anthropic's coding assistant: you say what you want
   and it writes the code. It runs in a browser at https://claude.ai/code, and
   https://claude.com/product/claude-code has the app.
2. **Paste the prompt.** "Copy prompt" copies it. It names the repository when
   `kith.config.json` has `repo`, gives the app's own address, and tells
   Claude to read `CLAUDE.md` and `BRIEF.md` first. It never holds a key, a
   password or anything else secret. Then say what you want. On an app Kith
   hosts, every push to main is the deploy: refresh the page to see the change.

Under the steps, "Steal one." offers six first changes (your own stage names,
clients first, who's gone quiet, fees this quarter, a Monday screen, your
brand), each with its own "Copy prompt" that has the change already in it.

"Hide this" puts the call-out away in that browser. The "Vanilla" tag
and "Build with Claude Code" in the menu bring it back.

It is never one prompt and done: every change is one more prompt. Once the
app has had its first real change, `"vanilla": false` in `kith.config.json`
retires the call-out and the tag (your assistant is told to set it), and
"Build with Claude Code" stays in the menu. It then opens "Keep building in
Claude Code": the same two steps, and a prompt for the next change that has
Claude read `CLAUDE.md`, `BRIEF.md` and the recent git log, ask what you want
to change next, and build it. It is one file,
`src/StartInClaude.tsx`, and it is yours to restyle or delete.

### When the starter moves on

Your app is a copy of this starter, and the starter keeps getting better.
When a newer release is out, a thin notice shows at the top of your app:
what is new, and "Copy update prompt". Paste that into Claude Code and it
brings the release into your app, keeps what you have changed, and tells you
what it left out. Or hide the notice, and it stays away until the next
release. `starter.json` says which release your app is up to date with, and
[`releases.json`](releases.json) lists every release.

## Kith Sourcing

Kith Sourcing finds the people. You start a search by giving Kith a brief,
and Kith creates the job here and delivers each shortlist onto it. Your
workspace connects it once.

- **Starting a search.** Once connected, the jobs screen opens with "Drop a
  brief to start a search": drop a spec, call notes or screenshots (or tap to
  choose one), and the app hands it to Kith and opens the search there. The
  job shows on the list, tagged "Synced from Kith", while Kith reads the
  brief. If the drop fails, the app says why and offers "Start a search with
  Kith Sourcing", which opens Kith, where you can write the brief instead.
  It cannot be hidden: sourcing is the point.

- **The prompt.** Until it is connected, the app says so where there is
  nothing else to look at: the jobs screen with no jobs, and a job with
  nobody on it. If `kith.config.json` lists `"sourcing"` in `modules`, it
  also sits above your jobs. "Not now" hides it in that browser.
- **Connecting.** A workspace admin presses "Connect Kith Sourcing". It opens
  Kith ATS, which names the workspace it will connect. They press Connect
  once and Kith ATS brings them back. Anyone else sees "Copy link for your
  admin" instead.
- **Why it leaves the app to connect.** This app's code is yours to change,
  so Kith ATS does not let it make or break the connection: only a person,
  in Kith ATS, can. The link holds no key and no return address.
- **A job you already have.** A job made here by hand offers "Already have
  this job? Send it to Kith Sourcing." Once a job has
  one, the job shows a block with Kith's question or how the search stands,
  the counts to review, and "Review in Kith". If
  the connection breaks, an admin sees "Kith Sourcing needs reconnecting".

It is one file, `src/KithSourcing.tsx`, and it is yours to restyle or delete.
`node tools/check.mjs --sourcing` tries every state of it against a pretend
Kith ATS, after `pnpm build`, with no account.

To see every screen without an account, `node tools/check.mjs --people` does
the same with a pretend workspace that has people on a job, and saves a
picture of each screen at desktop and phone width.

## Build a desk with Claude

Open the [standalone desk guide](https://docs.kith.contact/workflows/build-your-own-ats). Choose **Use this template → Create a new repository** on GitHub and select **Private**. Open your copy in [Claude Code](https://claude.ai/code), paste the guide’s prompt and tell Claude who you hire for. Review its changes and merge them into your copy’s main branch.

## Run it on your computer

This sets the app up with a key and a password. You need [Node](https://nodejs.org) 22 or newer and [pnpm](https://pnpm.io/installation).

1. In this folder, run `pnpm install`.
2. Copy `.env.example` to `.env` and fill in two lines: your Kith ATS key
   (sign up at https://ats.kith.contact/sign-up, open https://ats.kith.contact/key,
   press "Make my key", copy it) and a password of your choosing.
3. Run `pnpm dev` and open http://localhost:5701. (If you set `PORT` in
   `.env`, it is the port after that one.)

If you start it before you have a key, the app tells you how to get one.

## Put it on the internet

The steps below set the app up with a key and a password. For Sign in with
Kith, follow the same steps, and where they ask for the key and the password
give the settings listed under "Sign in with Kith on your own host" instead.

### Vercel

1. Create your private copy using **Use this template** on GitHub.
2. In Vercel, choose **Add New → Project**, import that repository and keep the Vite preset.
3. Under **Environment Variables**, enter your member key as `KITH_ATS_API_KEY` and a password of at least 10 characters as `APP_PASSWORD`. Enter both directly in Vercel. Anyone who knows the password can act in your workspace.
4. Choose **Deploy**, open the project URL in a private browser window, and sign in. Open a job, reload the page and check that the same job opens. After changing either secret, redeploy.

Vercel deploys subsequent pushes to the production branch at the same address. A pull request gets a preview with its own environment settings. For the first run, use a fictional job in a test workspace.

### If sign-in or data loading fails

- **Missing password.** Set `APP_PASSWORD` to at least 10 characters in the project’s Production environment and redeploy.
- **Key missing or refused.** Sign in to the intended workspace, open the [key page](https://ats.kith.contact/key), then set the new value as `KITH_ATS_API_KEY` in Vercel and redeploy. Revoke the old key when you replace it.
- **Unexpected jobs.** Check which workspace issued the key before making a change. Use a key from the correct workspace and redeploy.

Use `pnpm dev` while editing. To test the built pages and Vercel Functions together on your computer, run `vercel dev --local` with the two environment variables set.

### Sign in with Kith on your own host

For this you need an OAuth client for Kith's sign-in service: a client id and
a client secret, made for your app's address, with the redirect address
`https://your-app.example/api/auth/callback`. Kith's builder makes one for
every app Kith hosts. Set these in your host's settings (or in `.env` on your
own computer), and do not set `APP_PASSWORD`, which is ignored in this mode:

| Setting | What it is |
|---|---|
| `KITH_OAUTH_CLIENT_ID` | The client id. Setting it is what switches the app to Sign in with Kith. |
| `KITH_OAUTH_CLIENT_SECRET` | The client secret. Treat it like a password. |
| `KITH_OAUTH_ISSUER` | The sign-in service's address, such as `https://clerk.example.com`. The app reads the rest from `<issuer>/.well-known/openid-configuration`. |
| `SESSION_SECRET` | 32 or more random characters, yours alone. It encrypts each person's sign-in cookie. Changing it signs everyone out. `openssl rand -base64 48` makes one. |
| `APP_URL` | The app's public address, such as `https://your-app.example`. People are sent back to `<APP_URL>/api/auth/callback` after signing in, so it must match the redirect address of your client exactly. On your own computer you can leave it out. |
| `KITH_SOURCING_URL` | Optional. Where "Start a search with Kith Sourcing" opens. Left out, it is Kith's own app, `https://www.kith.contact/app`. |
| `KITH_LAUNCHPAD_URL` | Optional. Where "Launchpad" goes in the menu between Kith's apps, behind the app's name. Left out, it is Kith's own, `https://deploy.kith.contact/`. |
| `KITH_ATS_AUDIENCE` | Optional. Which API the sign-in is for. Left out, it is the address of `KITH_ATS_ENDPOINT` without the path. |

The app will not start with one of the first four missing, and says which.

What is different in this mode:

- **No password and no key.** Each person's requests go to Kith ATS as that
  person. Someone who signs in but is not in your workspace sees "You're
  signed in, but you're not in this workspace. Ask an admin to invite you."
- **A person's sign-in is kept in their own browser**, in an encrypted cookie
  that page code cannot read, and nowhere on the server. It lasts thirty days
  from their last visit. Sign out removes it.
- **The public apply route is off.** It has nobody signed in, so it cannot act
  as a person: it needs a key. With `PUBLIC_APPLY=1` alone it answers 404. It
  opens only if you also set `KITH_ATS_API_KEY`, which puts a standing key on
  the app that can read and change every record. Decide whether the form is
  worth that.
- **If your host runs several copies of the app at once** (Vercel does under
  load), two requests can, rarely, both try to renew the same sign-in at the
  moment it runs out. The sign-in service treats that as a stolen token and
  ends the sign-in, and the person is asked to sign in again. Nothing is lost.

`pnpm check:auth` tries the whole sign-in on your computer against a pretend
sign-in service. It needs no account and changes nothing.

### Render

This uses [Render](https://render.com). You need a GitHub account and a Render account.

1. Put this folder in a **private** GitHub repository.
2. In Render, choose New, then Blueprint, and pick that repository. Render
   asks for two things: `KITH_ATS_API_KEY` (your key) and `APP_PASSWORD` (the
   password you want the app to ask for, 10 characters or more).
3. Open the address Render gives you and sign in with the password.

If you set the service up by hand in Render instead of with a Blueprint, give
it the same four things `render.yaml` does: build command `pnpm install &&
pnpm build`, start command `node server.mjs`, health check path
`/api/session`, and the two values above. If a deploy fails, read its log:
the app says there, in plain words, when it has no password.

Render's free plan sleeps when nobody is using the app, so the first visit
after a quiet spell takes up to a minute. The paid "starter" plan stays awake.

## Keeping it safe

With a key and a password:

- The key lets its holder read and change everything in your Kith ATS account.
  It lives in `.env` on your computer and in your host's settings, and nowhere
  else: not in the code, not in GitHub, not in the pages your browser loads.
- The app has one password. Anyone who has it sees everything you see, so
  share it with care. To change it, change `APP_PASSWORD`; everyone is signed
  out. If a key may have leaked, delete it in Kith ATS and make a new one.
- The app will not start without a password, unless you say so in `.env` for
  use on your own computer.

With Sign in with Kith:

- There is no password to share and no key to leak. Who gets in is who is in
  your Kith workspace: remove someone there and Kith ATS stops answering
  them.
- The client secret and `SESSION_SECRET` live in your host's settings and
  nowhere else: not in the code, not in GitHub, not in `kith.config.json`.
  If either may have leaked, replace it. A new `SESSION_SECRET` signs
  everyone out.
- Do not add a password "as well". It adds a secret to share and takes
  nothing away.
