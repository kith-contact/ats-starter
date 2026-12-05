// Opens the running app as a person would, at desktop and phone width, saves a
// picture of every screen, and fails if a page reports an error or scrolls
// sideways. Look at the pictures: a run that passes can still look wrong.
//
//   pnpm build && pnpm start          (in one terminal)
//   node tools/check.mjs              (in another: signs in with the password and looks. Changes nothing.)
//   node tools/check.mjs --move       (also moves one person a stage and back)
//   node tools/check.mjs --new-job    (also opens a job with the New job form, then archives it)
//
// The two flags change real records, each read back from the API. Use them on
// a test workspace, not on a recruiter's live one.
//
// Settings, from the environment or .env: APP_URL or PORT (where the app is),
// APP_PASSWORD, SHOTS (the folder for the pictures: ./shots), CHROME_PORT
// (the port Chromium is driven through: 5719), CHROME (its command: chromium).
//
// An app that signs in with Kith has no password to type, and this check
// cannot sign in to Kith for you. Without help it photographs the sign-in
// screen, says so and stops. To check the screens behind it, sign in to the
// app in your own browser, copy the `cookie` request header of any request to
// it (developer tools, Network), and give it for this one run:
//
//   SESSION_COOKIE='__Host-ats_session=…' node tools/check.mjs
//
// That cookie is the person's sign-in: keep it out of .env, files and chat.
// (`pnpm check:auth` tries sign-in itself, against a pretend Kith, with no browser.)
import { fileURLToPath } from "node:url";
import { launch } from "./browser.mjs";

// ─── 1. THE SCREENS ─────────────────────────────────────────────────────────
// Add each screen you build here: a `name` for its pictures, its `path` (or a
// function of what `cast()` below read, for a screen about one record), and
// `ready`, a CSS selector that is on the page once the screen has loaded.
// `also` is for more pictures of the same screen: a dialog opened, a tab pressed.
const SCREENS = [
  { name: "jobs", path: "/jobs", ready: "[data-slot=job-summary-card], [data-slot=empty-state]", also: async look => { await startInClaude(look); await newJobForm(look); } },
  { name: "job", path: ({ job }) => `/jobs/${job.id}`, ready: "[data-slot=candidate-pipeline-board]", also: boardAndPerson },
];

// The "make it yours in Claude Code" call-out on the first screen (src/StartInClaude.tsx): it copies a
// prompt with nothing secret in it, hides, stays hidden after a reload, and comes back from the menu.
// It is gone once kith.config.json says "vanilla": false. If you delete the call-out, delete this too.
async function startInClaude({ page, shot, phone }) {
  const CALL_OUT = "[data-slot=feature-empty-state]";
  const shown = () => page.evaluate(`Boolean(document.querySelector("${CALL_OUT}"))`);
  if (!(await shown())) { console.log("skipped the Claude Code call-out: this app is no longer vanilla, or this browser has hidden it"); return; }
  // Headless Chromium will not copy without being asked twice, so the check stands in for the clipboard and reads what it was given.
  await page.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: text => { window.copiedPrompt = text; return Promise.resolve(); } } })`);
  await page.click("Copy prompt", `${CALL_OUT} button`);
  const prompt = await page.evaluate(`window.copiedPrompt || ""`);
  if (!prompt.includes("CLAUDE.md") || !prompt.includes(new URL(base).origin)) throw new Error(`"Copy prompt" copied something unexpected: ${JSON.stringify(prompt)}`);
  if (/\b(oak|rbk|ksvc)_[A-Za-z0-9_-]{8,}|__Host-|password/i.test(prompt)) throw new Error("The prompt holds something that looks like a key, a cookie or a password.");
  console.log(`the call-out copies this prompt:\n${prompt.replace(/^/gm, "    ")}`);
  await page.click("Got it, hide this", `${CALL_OUT} button`);
  if (await shown()) throw new Error(`"Got it, hide this" left the call-out on screen.`);
  await page.goto(base + "/jobs");
  await page.waitFor(`document.querySelector("[data-slot=job-summary-card], [data-slot=empty-state]")`);
  if (await shown()) throw new Error("The call-out came back after a reload: hiding it was not remembered.");
  await shot("jobs-call-out-hidden", { full: false });
  if (phone) await page.click("", "header button"); // the menu is a sheet on a phone
  await page.click("Build with Claude Code", "button");
  await page.waitFor(`document.querySelector("${CALL_OUT}")`);
}

async function newJobForm({ page, shot }) {
  await page.click("New job", "button");
  await page.waitFor(`document.querySelector("#job-title")`);
  await shot("new-job", { full: false });
}

async function boardAndPerson({ page, shot, phone }) {
  if (phone) { // a phone shows one stage at a time: press the first with someone in it
    await page.click("", "button:has([data-count-badge])");
    await shot("job-stage", { full: false });
  }
  await page.click("", "[data-slot=candidate-pipeline-card]");
  await page.waitFor(`document.querySelector("[role=dialog]")`);
  await shot("person", { full: false });
  for (const tab of ["Career", "Contact"]) { // the person's other tabs
    await page.click(tab, "[role=dialog] [role=tab]");
    await shot(`person-${tab.toLowerCase()}`, { full: false });
  }
}

// ─── 2. THE WRITES ──────────────────────────────────────────────────────────
// Each runs at desktop width when its flag is given: it changes a record
// through the screen, then reads the change back from the API. Add yours here.
const WRITES = { "--move": move, "--new-job": newJob };

async function move({ page, shot, job, place }) {
  /** A stage's label on the board, read from its column so this file needs no copy of the labels. */
  const labelOf = stage => page.evaluate(`document.querySelector("[data-slot=candidate-pipeline-board-column][data-stage=${stage}]").firstElementChild.textContent.trim()`);
  await page.goto(`${base}/jobs/${job.id}`);
  for (const to of [ORDER[ORDER.indexOf(place.stage) + 1], place.stage]) {
    await page.click(`Move ${place.candidate.name}`, "button");
    await page.sleep(300);
    if (to !== place.stage) await shot("job-move-menu", { full: false });
    await page.click(await labelOf(to), "[role=menuitem]");
    await page.sleep(1500);
    await shot(to === place.stage ? "job-moved-back" : "job-moved", { full: false });
    const { job: now } = await ask(page, `{ job(id: "${job.id}") { candidates(first: 200) { edges { node { id stage } } } } }`);
    const stage = now.candidates.edges.find(edge => edge.node.id === place.id).node.stage;
    if (stage !== to) throw new Error(`The move did not save: the API says ${stage}, not ${to}.`);
    console.log(`moved ${place.candidate.name} on "${job.title}" to ${to}, and the API agrees`);
  }
}

async function newJob({ page, shot }) {
  const sent = { title: `Test job ${new Date().toISOString().slice(0, 19)}`, location: "Leeds", description: "Opened by tools/check.mjs to try the New job form." };
  await page.goto(`${base}/jobs`);
  await page.click("New job", "button");
  await page.type("#job-title", sent.title);
  // The client picker is only there for an agency with the "clients" module (kith.config.json), and only has clients once they have loaded.
  await page.waitFor(`!document.querySelector("#job-client") || document.querySelector("#job-client").options[0].text !== "Loading…"`);
  const client = await page.evaluate(`document.querySelector("#job-client")?.options[1]?.text ?? null`);
  if (client) await page.select("#job-client", await page.evaluate(`document.querySelector("#job-client").options[1].value`));
  await page.type("#job-location", sent.location);
  await page.type("#job-description", sent.description);
  await shot("new-job-filled", { full: false });
  await page.click("Open job", "button[type=submit]");
  await page.waitFor(`/^\\/jobs\\/[^/]+$/.test(location.pathname) && document.querySelector("[data-slot=candidate-pipeline-board]")`);
  await shot("new-job-opened", { full: false });
  const id = await page.evaluate(`location.pathname.split("/").pop()`);
  const { job } = await ask(page, `{ job(id: "${id}") { title location description status client { name } } }`);
  const saved = { title: job.title, location: job.location, description: job.description };
  if (JSON.stringify(saved) !== JSON.stringify(sent) || job.status !== "OPEN" || (job.client?.name ?? null) !== client) throw new Error(`The new job did not save as typed: the API says ${JSON.stringify(job)}.`);
  console.log(`opened "${sent.title}"${client ? ` for ${client}` : ""}, and the API agrees`);
  await ask(page, `mutation { setJobStatus(input: { jobId: "${id}", status: ARCHIVED }) { job { id } } }`); // put the test job away
}

// ─── 3. THE CHECK ITSELF ────────────────────────────────────────────────────
// Nothing below names a screen of this app: it signs in, opens every screen in
// SCREENS at each size, and runs the writes asked for.
try { process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url))); } catch { /* no .env */ }
const base = process.env.APP_URL || `http://127.0.0.1:${process.env.PORT || 5700}`;
const shots = process.env.SHOTS || "shots";
const SIZES = [{ name: "desktop", width: 1440, height: 900 }, { name: "phone", width: 393, height: 852, mobile: true }];
const ORDER = ["SOURCED", "LONGLIST", "CONTACTED", "REPLIED", "SCREENED", "SHORTLISTED", "INTERVIEWING", "OFFERED"];
const failures = [];
const FRAME = "[data-slot=sidebar-inset]"; // on the page once someone is signed in
const KITH_LINK = "a[href^='/api/auth/login']"; // the "Sign in with Kith" link

/** Asks the API through the app's own server, from inside the signed-in page. */
async function ask(page, query) {
  const answer = await page.evaluate(`fetch("/api/graphql", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: ${JSON.stringify(query)} }) }).then(r => r.json())`);
  if (answer.errors) throw new Error(`The API said: ${answer.errors[0].message}`);
  return answer.data;
}

/** The records the screens and writes are shown with: an open job, and someone on it who is part-way along. */
async function cast(page) {
  const { jobs } = await ask(page, `{ jobs(first: 20, filter: { statuses: [OPEN] }) { edges { node { id title candidates(first: 50) { edges { node { id stage candidate { id name } } } } } } } }`);
  for (const { node: job } of jobs.edges) {
    const place = job.candidates.edges.map(edge => edge.node).find(p => ORDER.indexOf(p.stage) > 0 && ORDER.indexOf(p.stage) < ORDER.length - 1);
    if (place) return { job, place };
  }
  return {};
}

for (const size of SIZES) {
  const page = await launch(size);
  const shot = async (name, options) => {
    await page.shot(`${shots}/${name}-${size.name}.png`, options);
    const wide = await page.evaluate(`document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth`);
    if (wide > 0) failures.push(`${name} at ${size.width}px scrolls sideways by ${wide}px`);
  };
  try {
    await page.goto(base + "/");
    await page.waitFor(`document.querySelector(${JSON.stringify(`#password, ${FRAME}, ${KITH_LINK}`)})`); // a sign-in, or the app's frame
    if (await page.evaluate(`Boolean(document.querySelector("#password"))`)) {
      await shot("sign-in", { full: false });
      await page.type("#password", process.env.APP_PASSWORD || "");
      await page.click("Sign in", "button[type=submit]");
      await page.waitFor(`document.querySelector("${FRAME}")`);
    } else if (await page.evaluate(`Boolean(document.querySelector(${JSON.stringify(KITH_LINK)}))`)) {
      await shot("sign-in", { full: false });
      if (!process.env.SESSION_COOKIE) {
        failures.push("This app signs in with Kith, which this check cannot do for you. The sign-in screen was photographed and nothing else. To check the rest, see SESSION_COOKIE at the top of tools/check.mjs.");
        continue; // to the next size: its sign-in screen is worth a picture too
      }
      await page.setCookies(base, process.env.SESSION_COOKIE);
      await page.goto(base + "/");
      await page.waitFor(`document.querySelector(${JSON.stringify(`${FRAME}, ${KITH_LINK}`)})`);
      if (!(await page.evaluate(`Boolean(document.querySelector("${FRAME}"))`))) {
        failures.push("The app did not accept SESSION_COOKIE: it may have run out, or be for another address. Sign in again in your browser and copy a new one.");
        continue;
      }
    }
    const people = await cast(page);
    for (const screen of SCREENS) {
      if (typeof screen.path === "function" && !people.job) { console.log(`skipped ${screen.name}: no open job with someone part-way along it`); continue; }
      await page.goto(base + (typeof screen.path === "function" ? screen.path(people) : screen.path));
      await page.waitFor(`document.querySelector(${JSON.stringify(screen.ready)})`);
      await shot(screen.name);
      await screen.also?.({ page, shot, phone: !!size.mobile, ...people });
    }
    if (size.mobile) { // the menu is a sheet behind the top-left button
      await page.goto(base + "/");
      await page.click("", "header button");
      await page.sleep(500);
      await shot("menu", { full: false });
    } else {
      for (const [flag, write] of Object.entries(WRITES)) if (process.argv.includes(flag)) await write({ page, shot, ...people });
    }
  } catch (error) {
    failures.push(`${size.name}: ${error.message}`);
  } finally {
    for (const problem of new Set(page.problems)) failures.push(`${size.name}: the page reported ${problem}`);
    await page.close();
  }
}
if (failures.length) console.log(`\nFAILED\n  ${[...new Set(failures)].join("\n  ")}`);
else console.log("\npassed: now look at the pictures");
process.exit(failures.length ? 1 : 0);
