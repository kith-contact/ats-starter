# Kith ATS starter

Your own applicant tracking system, built on Kith ATS. Kith ATS keeps the
records (jobs, candidates, where each person stands); this app is the screens
you look at them through, and it is yours to change. It starts with two
screens: your open jobs with how many people are at each stage (and a button
to open a new one), and a board for each job where you move people from stage
to stage.

It is made to be extended by an AI coding assistant. Open this folder in one
and say what you want: "add a screen that lists everyone I have placed". The
assistant's instructions are in `AGENTS.md`.

## Build a desk with Claude

Open the [standalone desk guide](https://docs.kith.contact/workflows/build-your-own-ats). Choose **Use this template → Create a new repository** on GitHub and select **Private**. Open your copy in [Claude Code](https://claude.ai/code), paste the guide’s prompt and tell Claude who you hire for. Review its changes and merge them into your copy’s main branch.

## Run it on your computer

You need [Node](https://nodejs.org) 22 or newer and [pnpm](https://pnpm.io/installation).

1. In this folder, run `pnpm install`.
2. Copy `.env.example` to `.env` and fill in two lines: your Kith ATS key
   (sign up at https://ats.kith.contact/sign-up, open https://ats.kith.contact/key,
   press "Make my key", copy it) and a password of your choosing.
3. Run `pnpm dev` and open http://localhost:5701. (If you set `PORT` in
   `.env`, it is the port after that one.)

If you start it before you have a key, the app tells you how to get one.

## Put it on the internet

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

- The key lets its holder read and change everything in your Kith ATS account.
  It lives in `.env` on your computer and in your host's settings, and nowhere
  else: not in the code, not in GitHub, not in the pages your browser loads.
- The app has one password. Anyone who has it sees everything you see, so
  share it with care. To change it, change `APP_PASSWORD`; everyone is signed
  out. If a key may have leaked, delete it in Kith ATS and make a new one.
- The app will not start without a password, unless you say so in `.env` for
  use on your own computer.
