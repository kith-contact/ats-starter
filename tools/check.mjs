// Opens the running app as a person would, at desktop and phone width, saves a
// picture of every screen, and fails if a page reports an error or scrolls
// sideways. Look at the pictures: a run that passes can still look wrong.
//
//   pnpm build && pnpm start          (in one terminal)
//   node tools/check.mjs              (in another: signs in with the password and looks. Changes nothing.)
//   node tools/check.mjs --move       (also moves one person a stage and back)
//   node tools/check.mjs --new-job    (also opens a job with the New job form, then archives it)
//   node tools/check.mjs --sourcing   (the "Connect Kith Sourcing" prompt alone, against a pretend Kith ATS: needs only `pnpm build`)
//   node tools/check.mjs --people     (every screen against a pretend Kith ATS with people on a job: needs only `pnpm build`)
//   node tools/check.mjs --update     (the "a newer starter is out" notice alone, against pretend releases: needs only `pnpm build`)
//   node tools/check.mjs --apps       (the way between Kith's apps, signed in with a pretend Kith: needs only `pnpm build`)
//   node tools/check.mjs --held       (Kith ATS saying "wait", against a pretend one: the screen waits, says so, and loads. Needs only `pnpm build`)
//
// `--move` and `--new-job` change real records, each read back from the API.
// Use them on a test workspace, not on a recruiter's live one.
//
// `--people` needs no account and changes nothing real. Its people (tools/pretend.mjs)
// are shaped like a real workspace's: most have no grade, decision or photo, one has
// everything, one has very long names. It also says No to one of them through the
// screen and reads that back. Add `--move` to try a move there too.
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
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../config.mjs";
import { fakeAts, fakeIssuer, freePort, startApp } from "./auth-check.mjs";
import { launch } from "./browser.mjs";
import { pretendWorkspace } from "./pretend.mjs";

// ─── 1. THE SCREENS ─────────────────────────────────────────────────────────
// Add each screen you build here: a `name` for its pictures, its `path` (or a
// function of what `cast()` below read, for a screen about one record), and
// `ready`, a CSS selector that is on the page once the screen has loaded.
// `also` is for more pictures of the same screen: a dialog opened, a tab pressed.
const { mode: MODE, modules: MODULES } = loadConfig();
const CLIENTS = MODE === "agency" && MODULES.includes("clients"); // as src/pages/Jobs.tsx's HAS_CLIENTS
const PITCHES = MODULES.includes("gtm");
const PLACEMENT_LIST = "[aria-label$=placement], [data-slot=empty-state]"; // the placements, read
const PEOPLE_LIST = "[data-slot=candidate-card-list] [data-slot=candidate-review-card], [data-slot=candidate-card-list] [data-slot=empty-state]"; // a list of people, read
const SCREENS = [
  { name: "jobs", path: "/jobs", ready: "[data-slot=job-summary-card], [data-slot=empty-state]", also: async look => { await jobChips(look); await startInClaude(look); await newJobForm(look); } },
  { name: "job-review", path: ({ job }) => `/jobs/${job.id}`, ready: PEOPLE_LIST },
  { name: "job-screen", path: ({ job }) => `/jobs/${job.id}/screen`, ready: PEOPLE_LIST },
  { name: "job-board", path: ({ job }) => `/jobs/${job.id}/board`, ready: "[data-slot=candidate-pipeline-board]", also: boardAndPerson },
  { name: "placements", path: "/placements", ready: PLACEMENT_LIST, also: placements },
  { name: "job-placements", path: ({ job }) => `/jobs/${job.id}/placements`, ready: PLACEMENT_LIST },
  ...(CLIENTS ? [{ name: "job-present", path: ({ job }) => `/jobs/${job.id}/present`, ready: "[data-slot=empty-state], [aria-label='Choose a candidate']", also: present }] : []),
  { name: "job-audit", path: ({ job }) => `/jobs/${job.id}/audit`, ready: "[data-slot=candidate-filter-chips]" },
  { name: "job-from-calls", path: ({ job }) => `/jobs/${job.id}/calls`, ready: PEOPLE_LIST, also: fromCalls },
  { name: "calls", path: "/calls", ready: ".call-card, [data-slot=empty-state], [data-slot=feature-empty-state]", also: calls },
  { name: "to-contact", path: "/to-contact", ready: "[data-slot=record-follow-up-card], [data-slot=empty-state]", also: toContact },
  { name: "activity", path: "/activity", ready: "[data-slot=candidate-activity-period], [data-slot=empty-state]", also: activity },
  { name: "rules", path: "/rules", ready: "[data-slot=empty-state], [role=tablist]", also: rules },
  { name: "rolodex", path: "/candidates", ready: "[data-slot=candidate-relationship-card], [data-slot=feature-empty-state], [data-slot=empty-state]", also: rolodex },
  // Clients (src/pages/clients/): for an agency with the "clients" module; the pitch screens need "gtm" too (kith.config.json).
  ...(CLIENTS ? [
    { name: "clients", path: "/clients", ready: "[data-slot=job-summary-card], [data-slot=empty-state]", also: clients },
    { name: "client-overview", path: ({ client }) => client && `/clients/${client.id}/overview`, ready: "#company-name" },
    { name: "client-contacts", path: ({ client }) => client && `/clients/${client.id}/contacts`, ready: "[role=tablist]", also: clientContacts },
    { name: "client-jobs", path: ({ client }) => client && `/clients/${client.id}/jobs`, ready: "[role=tablist]" },
    // Leads and the clients to contact (src/pages/leads/, src/pages/toContact/), for the same agency.
    { name: "leads", path: "/leads", ready: "[data-slot=candidate-pipeline-board]", also: leads },
    { name: "to-contact-clients", path: "/to-contact/clients", ready: "[data-slot=record-follow-up-card], [data-slot=empty-state]", also: toContactClients },
  ] : []),
  ...(CLIENTS && PITCHES ? [
    { name: "client-pitches", path: ({ client }) => client && `/clients/${client.id}/pitches`, ready: "[role=tablist]", also: clientPitches },
    { name: "pitch-edit", path: ({ pitch }) => pitch && `/clients/pitches/${pitch.id}/edit`, ready: "#role-title", also: pitchEdit },
  ] : []),
];

// Calls and Rules (src/pages/calls/, src/pages/rules/). With `--people`: a call in the inbox is dismissed, the matched
// calls are shown, a suggestion from a call is dismissed on the job, and the Rules screen is checked to offer no way to save.
async function calls({ page, shot, phone, world }) {
  if (!world || phone) return;
  await page.click("Dismiss", "button");
  if ((await sentBy(page, world, "DismissCall")).unmatchedCallId !== "uc_1") throw new Error("Dismissing a call did not name the call pressed.");
  await page.click("Matched", "button, [role=tab]");
  await page.waitForText("Link another person");
  await shot("calls-matched", { full: false });
  console.log("dismissed a call from the inbox and opened the matched calls, and the pretend Kith ATS agrees");
}
async function fromCalls({ page, phone, world, job }) {
  if (!world || phone) return;
  await page.click("Dismiss", "[data-slot=candidate-review-card] button");
  const dismissed = await sentBy(page, world, "DismissCallSuggestion");
  if (dismissed.jobId !== job.id || dismissed.candidateId !== "c_20" || dismissed.callId !== "call_2") throw new Error(`The suggestion was not dismissed as pressed: ${JSON.stringify(dismissed)}.`);
  await page.click("Dismissed", "button");
  await page.click("Restore", "button");
  await sentBy(page, world, "ReopenCallSuggestion");
  console.log("dismissed a suggestion from a call and restored it, and the pretend Kith ATS agrees");
}
async function rules({ page, shot, world }) {
  if (!world) return;
  const offered = await page.evaluate(`[...document.querySelectorAll("main button, main input, main textarea, [data-slot=sidebar-inset] textarea, [data-slot=sidebar-inset] input")].map(e => e.innerText || e.tagName).filter(text => /save|add|remove|INPUT|TEXTAREA/i.test(text))`);
  if (offered.length) throw new Error(`The Rules screen offers a change it cannot save: ${JSON.stringify(offered)}.`);
  const link = await page.evaluate(`[...document.querySelectorAll("a")].find(a => a.innerText.includes("Edit rules in Kith ATS"))?.getAttribute("href") ?? null`);
  if (!link?.endsWith("/rules")) throw new Error(`"Edit rules in Kith ATS" opens ${link}.`);
  await page.click("Outreach tone", "[role=tab]");
  await shot("rules-tone", { full: false });
}

// Placements (src/pages/placements/). With `--people` it opens the placement with no terms yet, fills some in and saves.
// Activity (src/pages/activity/). With `--people`: a call is logged with someone found by name, reaches Kith ATS once, shows, and is taken back.
async function activity({ page, shot, phone, world }) {
  if (!world) return;
  await page.click("Log activity", "button");
  if (phone) { // a phone only looks at the form, which is a sheet there
    await page.waitFor(`document.querySelector("#log-find")`);
    await shot("activity-log", { full: false });
    await page.click("Cancel", "button");
    return;
  }
  await page.type("#log-find", "Aisha");
  await page.waitFor(`document.querySelector("#log-person option[value=person_c_6]")`);
  await page.select("#log-person", "person_c_6");
  await page.type("#log-body", "Talked about Q1.");
  await shot("activity-log", { full: false });
  await page.click("Log it", "button[type=submit]");
  const input = await sentBy(page, world, "LogTouch");
  if (input.personId !== "person_c_6" || input.channel !== "CALL" || input.direction !== "OUTGOING" || input.body !== "Talked about Q1." || input.authorId !== "user_1" || !input.externalSource || !input.externalId)
    throw new Error(`Logging a call sent Kith ATS ${JSON.stringify(input)}.`);
  await page.waitForText("Call to Aisha Bello");
  if (world.touches.filter(touch => touch.person.id === "person_c_6").length !== 1) throw new Error("The call was logged more than once.");
  await shot("activity-logged", { full: false });
  await page.click("", "[data-slot=record-activity-undo] button, button[data-slot=record-activity-undo]");
  await sentBy(page, world, "UndoTouch");
  await page.waitFor(`!document.body.innerText.includes("Call to Aisha Bello")`);
  if (world.touches.some(touch => touch.person.id === "person_c_6")) throw new Error("Undo left the call in Kith ATS.");
  console.log("logged a call with someone found by name, it showed in Activity, and Undo took it back");
}

// To contact (src/pages/toContact/). With `--people`: the list holds who the rule says (they wrote last, a step is overdue,
// gone quiet) and nobody else, one press logs an email as theirs about the job and the card's Undo takes it back, and
// "Set next step" saves a step with the place's version. Follow-up drafts: a card shows the draft waiting for its person about
// this job and never one about another place of theirs; "Draft a follow-up" asks Kith ATS for one with the card's reason and the
// last contact's channel; "LinkedIn sent" marks a LinkedIn draft sent, its Undo puts it back, and "Dismiss draft" sets it aside;
// someone a do-not-message rule has covered since the list was read gets a plain sentence, not a draft; and a drafts read that
// fails leaves the list working, with a line saying so. Introductions: someone a client asked to meet is first, with who asked
// and where, on a job or not; "Draft an introduction" asks Kith ATS for one by the presentation; and a draft Kith ATS's agent wrote
// by itself says so. On Clients, the people on a lead whose client opened the people sent are first, until someone is in touch.
const FOLLOW_UP = "[data-slot=record-follow-up-card]";
const cardOf = name => `[...document.querySelectorAll("${FOLLOW_UP}")].find(card => card.innerText.includes(${JSON.stringify(name)}))`;
const draftOn = name => `${cardOf(name)}?.querySelector("[data-slot=record-follow-up-draft]")`;
const pressOn = (page, name, words) => page.evaluate(`[...${cardOf(name)}.querySelectorAll("button")].find(button => button.innerText.includes(${JSON.stringify(words)})).click()`);
/** The changes sent since `from` (a length of `world.sent`), once there are as many as `names`: their inputs, in order. */
async function sentSince(page, world, from, names) {
  for (let i = 0; i < 40 && world.sent.length < from + names.length; i++) await page.sleep(100);
  const sent = world.sent.slice(from);
  if (sent.map(one => one.name).join() !== names.join()) throw new Error(`Kith ATS should have been sent ${names.join(", then ")}: it was sent ${JSON.stringify(sent)}.`);
  await page.sleep(500);
  return sent.map(one => one.input);
}
async function toContact({ page, shot, phone, world, job }) {
  if (!world) return;
  // The email waiting for the person with very long names: its subject sits over its words, which show once, and both must fit the card at both widths.
  const LONG = "Dr. Maximilian Alexander von Hohenberg-Lichtenstein III";
  if (await page.evaluate(`!!${draftOn(LONG)}`)) {
    await page.waitFor(`${draftOn(LONG)}.innerText.includes("The compensation plan and the relocation policy you asked for")`);
    if (await page.evaluate(`${draftOn(LONG)}.innerText.includes("Email version") || ${draftOn(LONG)}.innerText.split("Hello Maximilian").length !== 2`))
      throw new Error("An email draft should show its subject over its words, and its words once.");
    await page.evaluate(`${draftOn(LONG)}.scrollIntoView({ block: "center" })`);
    await shot("to-contact-email-draft", { full: false });
  } else if (!phone) throw new Error("To contact does not show the follow-up draft waiting for someone about this job.");
  if (phone) return; // the list is checked and the presses run once, at desktop width: by the phone's turn the desktop's checks have ruled people out
  if (await page.evaluate(`!!${draftOn("Tom Okafor")}`)) throw new Error("To contact shows someone a draft that is about another place of theirs.");
  const names = await page.evaluate(`[...document.querySelectorAll("${FOLLOW_UP} h3")].map(heading => heading.innerText)`);
  const due = ["Alexandra Whitfield-Montgomery", "Maya Chen", "Tom Okafor", "Dr. Maximilian Alexander von Hohenberg-Lichtenstein III", "Aisha Bello"];
  if (names.length !== due.length || due.some(name => !names.includes(name))) throw new Error(`To contact lists ${JSON.stringify(names)}, not the five who are due.`);
  // The two a client has asked to meet come first, the latest answer on top: one on the job, one in the Rolodex on no job.
  if (names[0] !== due[0] || names[1] !== due[1]) throw new Error(`To contact puts ${JSON.stringify(names.slice(0, 2))} first, not the two a client asked to meet.`);
  const textOn = name => page.evaluate(`${cardOf(name)}.innerText`);
  const [onJob, onNone] = [await textOn(due[0]), await textOn(due[1])];
  if (!onJob.includes("Dana at Saltmarsh Systems wants an introduction") || !onJob.includes("Set next step") || !onJob.includes("Draft an introduction") || onJob.includes("Draft a follow-up"))
    throw new Error(`Someone on a job whom a client asked to meet should say who asked, keep "Set next step" and offer "Draft an introduction": ${JSON.stringify(onJob)}.`);
  if (!onNone.includes("Wilhelmina at The International Consolidated Freight Forwarding & Customs Brokerage Company of Northern Europe wants an introduction") || !onNone.includes("Introduction wanted") || onNone.includes("Set next step") || !onNone.includes("Draft an introduction"))
    throw new Error(`Someone on no job whom a client asked to meet should still have a card, with no step to set: ${JSON.stringify(onNone)}.`);
  // The introduction the agent wrote by itself waits on her card, and says whose it is. A draft somebody asked for says only "Draft".
  if (!(await page.evaluate(`!!${draftOn(due[1])}?.innerText.includes("would like to meet you")`)) || !onNone.includes("Draft by your agent")) throw new Error("An introduction the agent drafted by itself should show on its person's card as \"Draft by your agent\".");
  if ((await textOn(LONG)).includes("Draft by your agent")) throw new Error("A draft somebody asked for is titled as the agent's.");
  await page.evaluate(`${cardOf(due[1])}.scrollIntoView({ block: "center" })`);
  await shot("to-contact-introduction-agent", { full: false });
  {
    const before = world.sent.length;
    await pressOn(page, due[0], "Draft an introduction");
    const [asked] = await sentSince(page, world, before, ["DraftIntroduction"]);
    if (JSON.stringify(asked) !== JSON.stringify({ presentationId: "pr_1", channel: "EMAIL" })) throw new Error(`"Draft an introduction" sent Kith ATS ${JSON.stringify(asked)}.`);
    await page.waitFor(`!!${draftOn(due[0])}?.innerText.includes("pretend introduction")`);
    if ((await textOn(due[0])).includes("Draft by your agent")) throw new Error("An introduction asked for with a press is titled as the agent's.");
    await page.evaluate(`${cardOf(due[0])}.scrollIntoView({ block: "center" })`);
    await shot("to-contact-introduction", { full: false });
    await pressOn(page, due[0], "Dismiss draft");
    const [gone] = await sentSince(page, world, before + 1, ["ReviewDraft"]);
    if (gone.outreachDraftId !== world.drafts[0].id || gone.status !== "DISMISSED") throw new Error(`"Dismiss draft" on an introduction sent Kith ATS ${JSON.stringify(gone)}.`);
    await page.waitFor(`!${draftOn(due[0])}`);
  }
  for (const words of ["Reply: they were last in touch", "(due today)", "No contact for 4 days"]) if (!(await page.evaluate(`document.body.innerText.includes(${JSON.stringify(words)})`))) throw new Error(`To contact gives nobody the reason "${words}".`);
  await page.evaluate(`[...${cardOf("Tom Okafor")}.querySelectorAll("button")].find(button => button.innerText.includes("Email sent")).click()`);
  const logged = await sentBy(page, world, "LogTouch");
  if (logged.candidateId !== "c_2" || logged.jobId !== job.id || logged.channel !== "EMAIL" || logged.direction !== "OUTGOING" || !logged.externalId) throw new Error(`"Email sent" sent Kith ATS ${JSON.stringify(logged)}.`);
  await page.waitFor(`${cardOf("Tom Okafor")}.hasAttribute("data-done")`);
  await page.evaluate(`${cardOf("Tom Okafor")}.scrollIntoView({ block: "center" })`);
  await shot("to-contact-logged", { full: false });
  await page.evaluate(`${cardOf("Tom Okafor")}.querySelector("[data-slot=record-activity-undo] button").click()`);
  await sentBy(page, world, "UndoTouch");
  await page.waitFor(`!${cardOf("Tom Okafor")}.hasAttribute("data-done")`);
  if (world.touches.some(touch => touch.person.id === "person_c_2" && touch.direction === "OUTGOING")) throw new Error("Undo left the email in Kith ATS.");
  if (world.drafts.find(draft => draft.id === "od_4").status !== "DRAFT") throw new Error("Logging an email settled a draft that is about another place of theirs.");
  // A follow-up drafted for someone last reached on LinkedIn, sent, taken back and dismissed.
  const WHO = "Aisha Bello";
  let from = world.sent.length;
  await pressOn(page, WHO, "Draft a follow-up");
  const [asked] = await sentSince(page, world, from, ["DraftFollowUp"]);
  if (asked.personId !== "person_c_6" || asked.jobCandidateId !== "p_6" || asked.opportunityId || asked.channel !== "LINKEDIN" || asked.reason !== "No contact for 4 days") throw new Error(`"Draft a follow-up" sent Kith ATS ${JSON.stringify(asked)}.`);
  await page.waitFor(`!!${draftOn(WHO)}?.innerText.includes("pretend follow-up")`);
  const drafted = world.drafts[0];
  await page.evaluate(`${cardOf(WHO)}.scrollIntoView({ block: "center" })`);
  await shot("to-contact-draft", { full: false });
  from = world.sent.length;
  await pressOn(page, WHO, "LinkedIn sent");
  const [message, sent] = await sentSince(page, world, from, ["LogTouch", "ReviewDraft"]);
  if (message.channel !== "LINKEDIN" || sent.outreachDraftId !== drafted.id || sent.status !== "SENT" || drafted.status !== "SENT") throw new Error(`"LinkedIn sent" with a LinkedIn draft showing sent Kith ATS ${JSON.stringify([message, sent])}, and the draft is ${drafted.status}.`);
  await page.waitFor(`${cardOf(WHO)}.hasAttribute("data-done") && !${draftOn(WHO)}`);
  from = world.sent.length;
  await page.evaluate(`${cardOf(WHO)}.querySelector("[data-slot=record-activity-undo] button").click()`);
  const [, back] = await sentSince(page, world, from, ["UndoTouch", "ReviewDraft"]);
  if (back.outreachDraftId !== drafted.id || back.status !== "DRAFT" || drafted.status !== "DRAFT") throw new Error(`Undo should put the draft back to waiting: Kith ATS was sent ${JSON.stringify(back)}, and the draft is ${drafted.status}.`);
  await page.waitFor(`!${cardOf(WHO)}.hasAttribute("data-done") && !!${draftOn(WHO)}?.innerText.includes("pretend follow-up")`);
  from = world.sent.length;
  await pressOn(page, WHO, "Dismiss draft");
  const [dismissed] = await sentSince(page, world, from, ["ReviewDraft"]);
  if (dismissed.outreachDraftId !== drafted.id || dismissed.status !== "DISMISSED" || drafted.status !== "DISMISSED") throw new Error(`"Dismiss draft" sent Kith ATS ${JSON.stringify(dismissed)}.`);
  await page.waitFor(`!${draftOn(WHO)}`);
  // A do-not-message rule set since the list was read: Kith ATS refuses the draft, and the page says why in plain words.
  const stored = world.drafts.length;
  world.restrictions.push({ id: "r_check", person: { id: "person_c_2" }, company: null });
  await pressOn(page, "Tom Okafor", "Draft a follow-up");
  await page.waitForText("Tom Okafor is under a do-not-message rule, so nothing was drafted.");
  world.restrictions = world.restrictions.filter(rule => rule.id !== "r_check");
  if ((await page.evaluate(`!!${draftOn("Tom Okafor")}`)) || world.drafts.length !== stored) throw new Error("A draft was written for someone under a do-not-message rule.");
  await page.evaluate(`[...${cardOf("Aisha Bello")}.querySelectorAll("button")].find(button => button.innerText.includes("Set next step")).click()`);
  await page.type("#next-step", "Call about the offer");
  await page.evaluate(`(() => { const box = document.querySelector("#next-step-day"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(box, "2031-03-04"); box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await shot("to-contact-next-step", { full: false });
  await page.click("Save", "button[type=submit]");
  const step = await sentBy(page, world, "SetNextStep");
  if (step.jobCandidateId !== "p_6" || step.expectedVersion !== "v1" || step.nextAction !== "Call about the offer" || !String(step.nextActionDueAt).startsWith("2031-03-0")) throw new Error(`"Set next step" sent Kith ATS ${JSON.stringify(step)}.`);
  // A step planned for a later day takes her off the list.
  await page.waitFor(`!${cardOf("Aisha Bello")}`);
  Object.assign(world.people.find(p => p.id === "p_6"), { nextAction: null, nextActionDueAt: null, version: "v1" });
  // A drafts read that fails: the page says so, shows no draft, and still lists everyone.
  world.draftsDown = true;
  await page.goto(`${base}/to-contact`);
  await page.waitForText("Could not load the drafts waiting for these people.");
  const listed = await page.evaluate(`document.querySelectorAll("${FOLLOW_UP}").length`);
  world.draftsDown = false;
  if (listed !== due.length || (await page.evaluate(`!!document.querySelector("[data-slot=record-follow-up-draft]")`))) throw new Error(`With the drafts unread, To contact lists ${listed} people, not ${due.length} without a draft.`);
  await shot("to-contact-drafts-unread", { full: false });
  console.log("To contact puts who a client asked to meet first, on a job or not; an introduction was drafted and dismissed, and the agent's own draft says whose it is");
  console.log("To contact lists who is due and why; an email logged in one press was taken back; a follow-up was drafted, marked sent by a LinkedIn press, put back by Undo and dismissed; a later step took someone off the list; and the list still loads when its drafts cannot be read");
}
async function toContactClients({ page, phone, world }) {
  if (!world) return;
  const names = await page.evaluate(`[...document.querySelectorAll("${FOLLOW_UP} h3")].map(heading => heading.innerText)`);
  // Not the lead nobody has contacted, and not the one under a do-not-message rule. The two on the lead whose client opened the people
  // sent come first, the hiring manager on top: one written to two days ago, one never contacted.
  if (names.length !== 4 || names[0] !== "Dana Whitlock" || names[1] !== "Felix Brandt" || !names.includes("Wilhelmina Featherstonehaugh-Cholmondeley") || !names.includes("Ines Marchetti")) throw new Error(`Clients to contact lists ${JSON.stringify(names)}, not the two whose company opened the people sent and then the two who are due.`);
  for (const name of names.slice(0, 2)) if (!(await page.evaluate(`${cardOf(name)}.innerText.includes("Saltmarsh Systems opened the people you sent, 3 hours ago")`))) throw new Error(`${name}'s card does not say their company opened the people sent.`);
  if (!(await page.evaluate(`${cardOf("Wilhelmina Featherstonehaugh-Cholmondeley")}.innerText.includes("Draft by your agent")`))) throw new Error("A follow-up the agent drafted by itself is not titled \"Draft by your agent\".");
  // The LinkedIn follow-up waiting for a lead's contact shows on her card, and nobody else has one.
  if (!(await page.evaluate(`!!${draftOn("Wilhelmina Featherstonehaugh-Cholmondeley")}?.innerText.includes("how I work and what I charge")`)) || (await page.evaluate(`!!${draftOn("Ines Marchetti")}`))) throw new Error("Clients to contact does not show the follow-up draft waiting on a lead, on its own contact's card alone.");
  if (phone) return;
  await page.evaluate(`[...${cardOf("Ines Marchetti")}.querySelectorAll("button")].find(button => button.innerText.includes("Called")).click()`);
  const logged = await sentBy(page, world, "LogTouch");
  if (logged.personId !== "person_l_3" || logged.opportunityId !== "op_3" || logged.channel !== "CALL" || logged.direction !== "OUTGOING") throw new Error(`"Called" on a lead's contact sent Kith ATS ${JSON.stringify(logged)}.`);
  await page.waitFor(`${cardOf("Ines Marchetti")}.hasAttribute("data-done")`);
  await page.evaluate(`${cardOf("Ines Marchetti")}.querySelector("[data-slot=record-activity-undo] button").click()`);
  await sentBy(page, world, "UndoTouch");
  // Once someone is in touch with a person there, the open no longer lists them; the one nobody has contacted since stays first.
  world.touches.push({ id: "t_since_open", channel: "EMAIL", direction: "OUTGOING", occurredAt: new Date().toISOString(), body: null, author: null, authorName: null, person: { id: "person_l_6", name: "Dana Whitlock" }, company: null, job: null, opportunityId: "op_7" });
  await page.goto(`${base}/to-contact/clients`);
  await page.waitFor(`document.querySelectorAll("${FOLLOW_UP}").length === 3`);
  const after = await page.evaluate(`[...document.querySelectorAll("${FOLLOW_UP} h3")].map(heading => heading.innerText)`);
  world.touches = world.touches.filter(touch => touch.id !== "t_since_open");
  if (after.includes("Dana Whitlock") || after[0] !== "Felix Brandt") throw new Error(`After contact with one person on a lead whose client opened the people sent, Clients to contact lists ${JSON.stringify(after)}.`);
  console.log("Clients to contact puts a lead's people first once its client has opened the people sent, until someone is in touch; lists who is due; and a call logged on a lead was taken back");
}

// Leads (src/pages/leads/). With `--people`: a card opens its lead; a first message logged in one press moves the lead on,
// and its Undo puts both back; marking one lost asks why; and "New lead" makes the company, the lead and its hiring manager.
async function leads({ page, shot, phone, world }) {
  if (!world) return;
  const DIALOG = "[role=dialog]";
  await page.waitForText("Send the first message");
  // A phone shows one stage at a time, so the whole board is read at desktop width.
  if (!phone) for (const words of ["Do not contact", "Reply: they were last in touch", "Send the agreement", "Lost: Hired in house"]) if (!(await page.evaluate(`document.body.innerText.includes(${JSON.stringify(words)})`))) throw new Error(`The Leads board says "${words}" nowhere.`);
  await page.click("Tidewater", "[data-slot=lead-card]");
  await page.waitFor(`document.querySelector("${DIALOG} [data-slot=record-quick-actions]")`);
  await shot("lead", { full: false });
  if (phone) return; // the presses run once, at desktop width
  await page.click("LinkedIn sent", `${DIALOG} button`);
  await page.waitFor(`document.querySelector("${DIALOG} [data-slot=record-activity-undo]")`);
  const [touch, moved] = world.sent.slice(-2);
  if (touch.name !== "LogTouch" || touch.input.personId !== "person_l_1" || touch.input.opportunityId !== "op_1" || touch.input.channel !== "LINKEDIN" || moved.name !== "MoveLead" || moved.input.stage !== "CONTACTED")
    throw new Error(`A first message on a lead sent Kith ATS ${JSON.stringify([touch, moved])}.`);
  await shot("lead-logged", { full: false });
  await page.click("", `${DIALOG} [data-slot=record-activity-undo] button`);
  await sentBy(page, world, "UndoTouch");
  const lead = world.leads.find(one => one.id === "op_1");
  if (lead.stage !== "IDENTIFIED" || world.touches.some(one => one.opportunityId === "op_1")) throw new Error("Undo did not put the lead back as it was.");
  // Lost asks why, and saves the reason with the move.
  await page.waitFor(`document.querySelector("#lead-stage").value === "IDENTIFIED" && !document.querySelector("#lead-stage").disabled`);
  await page.select("#lead-stage", "LOST");
  await page.type("#lost-reason", "No agencies");
  await shot("lead-lost", { full: false });
  await page.click("Mark as lost", "button[type=submit]");
  const lost = await sentBy(page, world, "MoveLead");
  if (lost.opportunityId !== "op_1" || lost.stage !== "LOST" || lost.lostReason !== "No agencies") throw new Error(`Marking a lead lost sent Kith ATS ${JSON.stringify(lost)}.`);
  Object.assign(lead, { stage: "IDENTIFIED", lostReason: null });
  await page.goto(`${base}/leads`);
  await page.waitFor(`document.querySelector("[data-slot=lead-card]")`);
  await page.click("New lead", "button");
  await page.type("#lead-company", "Portside Systems");
  await page.type("#lead-role", "Head of Partnerships");
  await page.type("#lead-name", "Dana Whitlock");
  await shot("lead-new", { full: false });
  await page.click("Add lead", "button[type=submit]");
  await page.waitFor(`document.querySelector("${DIALOG} [data-slot=record-quick-actions]")`); // the new lead, opened
  const made = world.sent.slice(-4).map(one => one.name).join();
  if (made !== "LeadCompany,CreateLead,LeadContact,PutOnLead") throw new Error(`"New lead" made ${made}.`);
  const added = world.leads.at(-1);
  if (added.name !== "Head of Partnerships at Portside Systems" || added.contacts[0]?.role !== "HIRING_MANAGER") throw new Error(`The new lead reached Kith ATS as ${JSON.stringify(added)}.`);
  world.leads.pop();
  console.log("opened a lead, logged a first message that moved it on and took both back, marked one lost with a reason, and added a lead with its hiring manager");
}

async function placements({ page, shot, phone, world }) {
  if (!world || phone) return;
  await page.click("Callum Reyes's placement", "[aria-label$=placement]");
  await page.type("#placement-fee", "18000");
  await page.type("#placement-notes", "Fee agreed by email.");
  await page.select("#placement-owner", "user_2");
  await shot("placement", { full: false });
  await page.click("Save placement", "button[type=submit]");
  const saved = await sentBy(page, world, "SavePlacement");
  if (saved.jobCandidateId !== "p_9" || saved.expectedVersion !== "pv1" || saved.placementFee !== "18000" || saved.currency !== "GBP" || saved.ownerId !== "user_2" || saved.startDate !== null || saved.notes !== "Fee agreed by email.") throw new Error(`The placement did not save as typed: ${JSON.stringify(saved)}.`);
  await page.waitForText("fee");
  console.log("recorded a placement's fee, owner and note, and the pretend Kith ATS agrees");
}

// The Clients screens. Against a real workspace they only look. With `--people` each also presses what it offers, once,
// at desktop width, and reads what the pretend Kith ATS was sent.
const sentBy = async (page, world, name) => { for (let i = 0; i < 40 && world.sent.at(-1)?.name !== name; i++) await page.sleep(100); const sent = world.sent.at(-1); if (sent?.name !== name) throw new Error(`"${name}" did not reach Kith ATS: the last change sent was ${JSON.stringify(sent)}.`); await page.sleep(500); return sent.input; };

async function clients({ page, shot, phone, world }) {
  if (!world || phone) return;
  const cards = () => page.evaluate(`document.querySelectorAll("[data-slot=job-summary-card]").length`);
  if ((await cards()) !== 3) throw new Error(`The Clients list should show the three companies that are not archived, not ${await cards()}.`);
  await page.click("Archived", "button");
  await page.waitFor(`document.querySelectorAll("[data-slot=job-summary-card]").length === 1`);
  await page.click("Leads", "button");
  await page.waitFor(`document.querySelectorAll("[data-slot=job-summary-card]").length === 2`);
  await shot("clients-leads", { full: false });
  await page.click("Add company", "button");
  await page.type("#company-name", "Kestrel Freight");
  await page.type("#company-sector", "Road haulage");
  await shot("clients-add-company", { full: false });
  await page.click("Add company", "button[type=submit]");
  const added = await sentBy(page, world, "AddCompany");
  if (added.name !== "Kestrel Freight" || added.relationship !== "LEAD" || added.sector !== "Road haulage" || "website" in added) throw new Error(`The new company did not reach Kith ATS as typed: ${JSON.stringify(added)}.`);
  await page.waitFor(`location.pathname.startsWith("/clients/co_") && location.pathname.endsWith("/overview") && document.querySelector("#company-name")`);
  // On the new company: change a detail, archive it, restore it.
  await page.type("#company-location", "Leeds");
  await page.click("Save changes", "button[type=submit]");
  if ((await sentBy(page, world, "UpdateCompany")).location !== "Leeds") throw new Error("The company's location did not save as typed.");
  await page.waitForText("Changes saved.");
  await page.click("Archive", "button");
  await shot("client-archive", { full: false });
  await page.click("Archive", "[role=alertdialog] button, [role=dialog] button");
  await sentBy(page, world, "ArchiveCompany");
  await page.click("Restore", "button");
  await sentBy(page, world, "RestoreCompany");
  await page.click("Create job", "button");
  await page.waitForText("Create a job for Kestrel Freight");
  if (await page.evaluate(`Boolean(document.querySelector("#job-client"))`)) throw new Error("A job created from a client still asks which client.");
  console.log("narrowed the Clients list, added a company, changed, archived and restored it, and the pretend Kith ATS agrees");
}

async function clientContacts({ page, shot, phone, world }) {
  if (!world || phone) return;
  await page.click("Add contact", "button");
  await page.type("#contact-name", "Imran Qureshi");
  await page.type("#contact-email", "imran@harbourandvale.example");
  await page.click("Save contact", "button[type=submit]");
  const added = await sentBy(page, world, "AddClientContact");
  if (added.name !== "Imran Qureshi" || added.email !== "imran@harbourandvale.example" || added.role !== null) throw new Error(`The new contact did not reach Kith ATS as typed: ${JSON.stringify(added)}.`);
  await page.waitForText("Imran Qureshi");
  await page.click("Edit Imran Qureshi", "button");
  await page.type("#contact-role", "Talent Lead");
  await page.click("Save contact", "button[type=submit]");
  if ((await sentBy(page, world, "UpdateContact")).role !== "Talent Lead") throw new Error("The contact's role did not save as typed.");
  await shot("client-contacts-edited", { full: false });
  console.log("added a contact and edited them, and the pretend Kith ATS agrees");
}

async function clientPitches({ page, phone, world }) {
  if (!world || phone) return;
  await page.click("Mark sent", "button");
  if ((await sentBy(page, world, "MarkPitchSent")).pitchPageId !== "pp_1") throw new Error("Mark sent did not name the pitch page pressed.");
  await page.click("Revoke link", "button");
  await page.click("Revoke link", "[role=alertdialog] button, [role=dialog] button");
  await sentBy(page, world, "RevokePitch");
  await page.click("Mark won", "button");
  await page.click("Create job", "[role=alertdialog] button, [role=dialog] button");
  await sentBy(page, world, "ConvertPitch");
  await page.waitFor(`location.pathname.startsWith("/jobs/")`);
  console.log("marked a pitch page sent, revoked one and turned one into a job, and the pretend Kith ATS agrees");
}

async function pitchEdit({ page, shot, phone, world }) {
  if (!world || phone) return;
  await page.type("#role-text", "Head of Revenue Operations at a logistics software company in London, reporting to the CRO.");
  await page.click("Read the role", "button");
  await sentBy(page, world, "ReadRoleText");
  await page.click("Draft for me", "button");
  await sentBy(page, world, "DraftPitchMessage");
  await page.click("Save changes", "button[type=submit]");
  const saved = await sentBy(page, world, "UpdatePitch");
  if (saved.role.title !== "Head of Revenue Operations (read)" || !saved.message.includes("people worth considering") || "candidateIds" in saved || "sourceCandidates" in saved) throw new Error(`The pitch page did not save as edited: ${JSON.stringify(saved)}.`);
  await page.waitForText("Pitch page updated");
  await shot("pitch-saved", { full: false });
  console.log("read a role, drafted a note and saved a pitch page, and the pretend Kith ATS agrees");
}

// The Rolodex (src/pages/rolodex/). Against a real workspace it only looks. With `--people` it also presses what the
// screen offers, once each, and reads what the pretend Kith ATS was sent: a signal chip, a signal snoozed, a person
// opened, and a contact added from a description.
async function rolodex({ page, shot, phone, world }) {
  if (!world || phone) return; // the presses run once, at desktop width
  const CARD = "[data-slot=candidate-relationship-card]";
  const cards = () => page.evaluate(`document.querySelectorAll("${CARD}").length`);
  const all = await cards();
  await page.click("Job moves", "[data-slot=candidate-filter-chips] button");
  await page.waitFor(`document.querySelector("[data-slot=empty-state]")`); // nobody in the pretend workspace has moved jobs
  await page.click("Has signals", "[data-slot=candidate-filter-chips] button");
  await page.waitFor(`document.querySelectorAll("${CARD}").length === 2`);
  await shot("rolodex-signals", { full: false });
  await page.click("Signal actions", "button");
  await page.click("Snooze 7 days", "[role=menuitem]");
  for (let i = 0; i < 40 && world.sent.at(-1)?.name !== "SnoozeSignal"; i++) await page.sleep(100);
  await page.sleep(600); // the list reads again
  const snoozed = world.sent.at(-1);
  if (snoozed?.name !== "SnoozeSignal" || !snoozed.input.relationshipSignalId || !(Date.parse(snoozed.input.until) > Date.now())) throw new Error(`Snoozing a signal did not reach Kith ATS as pressed: it was sent ${JSON.stringify(snoozed)}.`);
  await page.click("Everyone", "[data-slot=candidate-filter-chips] button");
  await page.waitFor(`document.querySelectorAll("${CARD}").length === ${all}`);
  await page.click("New contact", "button");
  await page.type("#contact-description", "Dana Whitlock, Head of Partnerships at Portside. Met at Multimodal.");
  await shot("rolodex-new-contact", { full: false });
  await page.click("Add contact", "button[type=submit]");
  await page.waitFor(`document.querySelector("[role=dialog] [role=tab]")`); // the new person, opened
  const added = world.sent.at(-1);
  if (added?.name !== "AddContact" || !added.input.description.startsWith("Dana Whitlock")) throw new Error(`The new contact did not reach Kith ATS as typed: it was sent ${JSON.stringify(added)}.`);
  await page.waitForText("Not on any jobs yet");
  await shot("rolodex-person", { full: false });
  console.log("narrowed the Rolodex to people with signals, snoozed one, added a contact and opened them, and the pretend Kith ATS agrees");
}

// `--people` only: the jobs screen opens on the open jobs, its chips show the closed and the archived one, and the menu counts the calls waiting.
async function jobChips({ page, shot, phone, world }) {
  if (!world || phone) return;
  const cards = () => page.evaluate(`document.querySelectorAll("[data-slot=job-summary-card]").length`);
  if ((await cards()) !== 1) throw new Error(`The jobs screen should open on the one open job, not ${await cards()} jobs.`);
  const waiting = await page.evaluate(`[...document.querySelectorAll("a[href='/calls']")].map(a => a.closest("li")?.innerText.replace(/\\s+/g, " ").trim()).join("|")`);
  if (!waiting.includes(String(world.unmatchedCalls.length))) throw new Error(`The menu should count the ${world.unmatchedCalls.length} calls waiting to be matched: it says "${waiting}".`);
  for (const [chip, count] of [["Archived", 1], ["Closed", 1], ["All", 2], ["Open", 1]]) {
    await page.click(chip, "button");
    await page.waitFor(`document.querySelectorAll("[data-slot=job-summary-card]").length === ${count}`);
    if (chip === "All") await shot("jobs-all", { full: false });
  }
}

// `--people` only: the live shortlist is made, set blind and paused; a shared profile is paused; the brief's earlier versions open.
async function present({ page, shot, phone, world }) {
  if (!world || phone) return;
  await page.click("Share shortlist", "button");
  await sentBy(page, world, "ConfigurePortal");
  await page.waitFor(`document.querySelector("[aria-label='Live shortlist link']")?.value.includes("/portal/")`);
  await page.click("Pause", "button");
  const paused = world.sent.filter(sent => sent.name === "ConfigurePortal" || sent.name === "PauseShare").at(-1);
  await page.sleep(600);
  await shot("job-present-shortlist", { full: false });
  if (!world.sent.some(sent => sent.name === "ConfigurePortal" && sent.input.isEnabled === false && sent.input.expectedVersion === "v1")) throw new Error(`Pausing the live shortlist did not reach Kith ATS with its version: ${JSON.stringify(paused)}.`);
  await page.click("earlier version", "button");
  await page.waitForText("Earlier versions of the brief");
  await page.sleep(500);
  await shot("job-brief-versions", { full: false });
  console.log("made the live shortlist and paused it, and opened the brief's earlier versions, and the pretend Kith ATS agrees");
}

// "Build with Claude Code" (src/StartInClaude.tsx). It is in the menu in both states, and it must stay there:
// building the app is never one prompt and done. While kith.config.json says "vanilla": true, the call-out on the
// first screen copies a prompt with nothing secret in it, hides, stays hidden after a reload, and comes back from
// the menu. Once "vanilla" is false there is no call-out, and the menu opens "Keep building in Claude Code" with
// the prompt for the next change. If you delete the file, delete this too.
async function startInClaude({ page, shot, phone }) {
  const CALL_OUT = "[data-start-in-claude]";
  const shown = () => page.evaluate(`Boolean(document.querySelector("${CALL_OUT}"))`);
  // Headless Chromium will not copy without being asked twice, so the check stands in for the clipboard and reads what it was given.
  const stubClipboard = () => page.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: text => { window.copiedPrompt = text; return Promise.resolve(); } } })`);
  const copied = async (where, ...needs) => {
    const prompt = await page.evaluate(`window.copiedPrompt || ""`);
    if (![...needs, new URL(base).origin].every(need => prompt.includes(need))) throw new Error(`${where} "Copy prompt" copied something unexpected: ${JSON.stringify(prompt)}`);
    if (/\b(oak|rbk|ksvc)_[A-Za-z0-9_-]{8,}|__Host-|password/i.test(prompt)) throw new Error(`${where} prompt holds something that looks like a key, a cookie or a password.`);
    console.log(`${where} copies this prompt:\n${prompt.replace(/^/gm, "    ")}`);
  };
  const fromMenu = async () => {
    if (phone) await page.click("", "header button"); // the menu is a sheet on a phone
    await page.click("Build with Claude Code", "button"); // fails if the menu has lost the entry
  };

  if (!loadConfig().vanilla) {
    if (await shown()) throw new Error(`kith.config.json says "vanilla": false, but the call-out is still on the first screen.`);
    await fromMenu();
    await page.waitForText("Keep building in Claude Code");
    await page.waitForText("Every change is one more prompt.");
    await page.sleep(500); // the phone's sheet slides up
    await stubClipboard();
    await page.click("Copy prompt", "[role=dialog] button");
    await copied("The \"Keep building\" dialog's", "CLAUDE.md", "BRIEF.md", "git log", "what I want to change next");
    await shot("keep-building", { full: false });
    await page.evaluate(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
    await page.sleep(500);
    return;
  }
  if (!(await shown())) { console.log("skipped the Claude Code call-out: this browser has hidden it"); return; }
  await stubClipboard();
  await page.click("Copy prompt", `${CALL_OUT} button`);
  await copied("The call-out's", "CLAUDE.md");
  await page.evaluate(`window.copiedPrompt = ""`);
  await page.click("Copy prompt", `${CALL_OUT} [role=group] button`); // the first idea's
  await copied("The first idea's", "CLAUDE.md", "My first change:");
  const ROW = `${CALL_OUT} [aria-roledescription=carousel]`;
  await page.evaluate(`document.querySelector("${ROW}").scrollLeft = 0`);
  await page.click("Next", `${CALL_OUT} button`); // the Pager's
  await page.waitFor(`document.querySelector("${ROW}").scrollLeft > 0`);
  if (!(await page.evaluate(`document.querySelector("${CALL_OUT}").innerText.includes("always in the menu")`))) throw new Error("The call-out does not say Build with Claude Code is always in the menu.");
  await page.click("Hide this", `${CALL_OUT} button`);
  if (await shown()) throw new Error(`"Hide this" left the call-out on screen.`);
  await page.goto(base + "/jobs");
  await page.waitFor(`document.querySelector("[data-slot=job-summary-card], [data-slot=empty-state]")`);
  if (await shown()) throw new Error("The call-out came back after a reload: hiding it was not remembered.");
  await shot("jobs-call-out-hidden", { full: false });
  await fromMenu();
  await page.waitFor(`document.querySelector("${CALL_OUT}")`);
}

async function newJobForm({ page, shot }) {
  await page.click("New job", "button");
  await page.waitFor(`document.querySelector("#job-title")`);
  await shot("new-job", { full: false });
}

async function boardAndPerson({ page, shot, phone }) {
  if (phone) { // a phone shows one stage at a time: press the first with someone in it
    await page.click("", "button:has([data-count-badge]):not([role=tab])"); // not the Review tab, which has a count too
    await shot("job-stage", { full: false });
  }
  await page.click("", "[data-slot=candidate-pipeline-card]");
  await page.waitFor(`document.querySelectorAll("[role=dialog] [role=tab]").length && document.querySelector("[role=dialog] [data-slot=candidate-pipeline-list]")`); // the person, read
  await shot("person", { full: false });
  for (const tab of ["Suggested roles", "Signals", "Career", "Contact", "Activity", "Outreach", "Calls", "Audit"]) { // the person's other tabs
    await page.click(tab, "[role=dialog] [role=tab]");
    await page.sleep(700); // the tab's own read
    await shot(`person-${tab.toLowerCase().replace(" ", "-")}`, { full: false });
  }
}

// `--people` only: the person with something in every tab (opened from the Review list), and each tab's action pressed once.
async function personTabs({ page, shot, job }, world) {
  const tab = name => page.click(name, "[role=dialog] [role=tab]");
  await page.goto(`${base}/jobs/${job.id}/board`);
  await page.click("Alexandra Whitfield-Montgomery", "[data-slot=candidate-pipeline-card]");
  await page.waitFor(`document.querySelector("[role=dialog] [data-slot=candidate-pipeline-list]")`);
  await tab("Suggested roles");
  await page.waitForText("she wants to run a team");
  await shot("person-rich-roles", { full: false });
  await tab("Signals");
  await page.waitForText("People often start to look around");
  await shot("person-rich-signals", { full: false });
  // Activity: what a connection brought in has no Undo; a call logged with one press reaches Kith ATS as theirs, about this job, and is taken back.
  await tab("Activity");
  await page.waitForText("Email from them");
  if (await page.evaluate(`document.querySelectorAll("[role=dialog] [data-slot=record-activity-undo]").length`)) throw new Error("A message this app did not log offers Undo.");
  await page.click("Called", "[role=dialog] button");
  const logged = await sentBy(page, world, "LogTouch");
  if (logged.candidateId !== "c_3" || logged.personId || logged.jobId !== job.id || logged.channel !== "CALL" || logged.direction !== "OUTGOING" || logged.authorId !== "user_1" || !logged.externalSource || !logged.externalId)
    throw new Error(`"Called" sent Kith ATS ${JSON.stringify(logged)}.`);
  await page.waitForText("Call to them");
  await shot("person-rich-activity", { full: false });
  await page.click("", "[role=dialog] [data-slot=record-activity-undo] button, [role=dialog] button[data-slot=record-activity-undo]");
  await sentBy(page, world, "UndoTouch");
  await page.waitFor(`!document.querySelector("[role=dialog]").innerText.includes("Call to them")`);
  if (world.touches.some(touch => touch.person.id === "person_c_3" && touch.channel === "CALL")) throw new Error("Undo left the call in Kith ATS.");
  // "They replied" opens the form on a LinkedIn message from them, with nobody to find.
  await page.click("They replied", "[role=dialog] button");
  await page.waitFor(`document.querySelector("#log-body") && !document.querySelector("#log-find")`);
  await page.type("#log-body", "Thanks, send me the brief.");
  await shot("person-rich-reply", { full: false });
  await page.click("Log it", "button[type=submit]");
  const reply = await sentBy(page, world, "LogTouch");
  if (reply.candidateId !== "c_3" || reply.channel !== "LINKEDIN" || reply.direction !== "INCOMING" || reply.body !== "Thanks, send me the brief." || reply.jobId !== job.id) throw new Error(`"They replied" sent Kith ATS ${JSON.stringify(reply)}.`);
  await page.waitForText("LinkedIn message from them");
  await page.click("", "[role=dialog] [data-slot=record-activity-undo] button");
  await sentBy(page, world, "UndoTouch");
  await page.waitFor(`!document.body.innerText.includes("LinkedIn message from them")`);
  await tab("Outreach");
  await page.click("Draft", "[role=dialog] button");
  await sentBy(page, world, "DraftOutreach");
  await page.waitFor(`document.querySelector("[role=dialog]").innerText.includes("Worth a short call?") || [...document.querySelectorAll("[role=dialog] textarea")].some(box => box.value.includes("Worth a short call?"))`);
  await shot("person-rich-outreach", { full: false });
  await tab("Calls");
  await page.waitForText("Intro call");
  await shot("person-rich-calls", { full: false });
  await tab("Audit");
  await page.waitForText("Approved");
  await shot("person-rich-audit", { full: false });
  if (CLIENTS) {
    await page.click("Share profile", "[role=dialog] button");
    await page.waitForText("Share Alexandra Whitfield-Montgomery");
    await shot("person-share", { full: false });
    await page.click("Create", "[role=dialog] button");
    const shared = await sentBy(page, world, "CreateShare");
    if (shared.candidateId !== "c_3" || shared.jobId !== job.id || shared.isAnonymised !== false) throw new Error(`The profile link was not made as chosen: ${JSON.stringify(shared)}.`);
  }
  console.log("opened each of a person's tabs, logged a call and took it back, drafted outreach and made a profile link, and the pretend Kith ATS agrees");
}

// `--people` only: the job's own actions (rename, a must-have added to the brief) and two people ruled out together.
async function jobLeftovers({ page, shot, job }, world) {
  await page.goto(`${base}/jobs/${job.id}`);
  await page.waitFor(`document.querySelector("[data-slot=candidate-review-card]")`);
  await page.click("Actions", "button");
  await page.click("Rename", "[role=menuitem]");
  await page.type("#rename-job", " (London)");
  await page.click("Save", "button[type=submit]");
  const renamed = await sentBy(page, world, "RenameJob");
  if (!renamed.title.endsWith("(London)") || renamed.baseRevision !== 3) throw new Error(`The job was not renamed as typed: ${JSON.stringify(renamed)}.`);
  await page.click("Actions", "button");
  await page.click("Change client", "[role=menuitem]");
  await page.waitFor(`document.querySelector("#job-client-pick") && document.querySelector("#job-client-pick").options.length > 1`);
  await page.select("#job-client-pick", "co_11");
  await page.click("Change client", "button[type=submit]");
  const client = await sentBy(page, world, "SetJobClient");
  if (client.companyId !== "co_11" || client.replacingClientId !== "co_10") throw new Error(`The client was not changed as picked: ${JSON.stringify(client)}.`);
  // Two faces ticked, then one reason for both.
  for (const name of ["Tom Okafor", "Alexandra Whitfield-Montgomery"]) await page.click(`Select ${name}`, "button");
  await shot("job-review-batch", { full: false });
  await page.click("Reject", "button");
  await page.sleep(400);
  await shot("job-review-batch-reason", { full: false });
  await page.type("[role=dialog] textarea", "Too junior");
  await page.click("Reject 2");
  await sentBy(page, world, "Decide");
  const rejected = world.sent.filter(sent => sent.name === "Decide").slice(-2);
  if (rejected.length !== 2 || rejected.some(sent => sent.input.decision !== "NO" || sent.input.reason !== "Too junior")) throw new Error(`The two were not rejected together: ${JSON.stringify(rejected)}.`);
  console.log("renamed the job, changed its client and rejected two people together, and the pretend Kith ATS agrees");
}

// `--people` only: a file dropped on a job's Documents tab and one on a person, through the built app, its page rules
// and POST /api/upload, to the pretend storage. (Sign-in, the refusals and what goes on the wire are `pnpm check:auth`'s.)
async function files({ page, shot, job }, { world, ats }) {
  /** Gives the first file picker on screen a file, as choosing one would. */
  const choose = (within, name, type, words) => page.evaluate(`(() => { const input = document.querySelector(${JSON.stringify(`${within} input[type=file]`)}); const files = new DataTransfer(); files.items.add(new File([${JSON.stringify(words)}], ${JSON.stringify(name)}, { type: ${JSON.stringify(type)} })); input.files = files.files; input.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await page.goto(`${base}/jobs/${job.id}/docs`);
  await page.waitForText("Senior AE job spec.pdf");
  await choose("", "Client call notes.txt", "text/plain", "They want someone who has sold to retailers.");
  const added = await sentBy(page, world, "AddJobDocument");
  const stored = ats.stored.at(-1);
  if (added.uploadKey !== "uploads/Client call notes.txt" || added.kind !== "INFO" || added.jobId !== job.id || stored?.bytes.toString() !== "They want someone who has sold to retailers." || stored.headers["content-type"] !== "text/plain" || stored.headers.cookie || stored.headers["x-api-key"]) throw new Error(`The job document did not arrive as dropped: ${JSON.stringify(added)} ${JSON.stringify(stored?.headers)}`);
  await page.waitForText("Client call notes.txt");
  await shot("job-documents", { full: false });
  await page.goto(`${base}/jobs/${job.id}/board`);
  await page.click("Alexandra Whitfield-Montgomery", "[data-slot=candidate-pipeline-card]");
  await page.waitFor(`document.querySelector("[role=dialog] [data-slot=candidate-pipeline-list]")`);
  await page.click("Career", "[role=dialog] [role=tab]");
  await page.waitFor(`document.querySelector("[role=dialog] input[type=file]")`);
  await choose("[role=dialog]", "Reference.md", "text/markdown", "# A reference");
  const attached = await sentBy(page, world, "AttachDocument");
  if (attached.candidateId !== "c_3" || attached.uploadKey !== "uploads/Reference.md" || attached.mimeType !== "text/markdown") throw new Error(`The person's document did not arrive as dropped: ${JSON.stringify(attached)}`);
  await page.waitForText("Reference.md");
  await shot("person-documents", { full: false });
  console.log("dropped a document on a job and one on a person, and the pretend storage and Kith ATS agree");
}

// ─── 2. THE WRITES ──────────────────────────────────────────────────────────
// Each runs at desktop width when its flag is given: it changes a record
// through the screen, then reads the change back from the API. Add yours here.
const WRITES = { "--move": move, "--new-job": newJob };

/** `--people` only: says No to someone through their card, with a reason, and reads what the pretend Kith ATS was sent. */
async function decide({ page, shot, job }, world) {
  const waiting = world.people.find(p => p.stage === "SOURCED" && !p.decision);
  const card = `[...document.querySelectorAll("[data-slot=candidate-review-card]")].find(e => e.innerText.includes(${JSON.stringify(waiting.candidate.name)}))`;
  await page.goto(`${base}/jobs/${job.id}`);
  await page.waitFor(card);
  await page.evaluate(`[...(${card}).querySelectorAll("button")].find(b => b.innerText.trim() === "No").click()`);
  await page.click("Too junior", "[role=dialog] button");
  await page.waitFor(`!(${card})`);
  await shot("job-review-decided", { full: false });
  const sent = world.sent.at(-1);
  if (sent?.name !== "Decide" || sent.input.decision !== "NO" || sent.input.reason !== "Too junior" || sent.input.jobCandidateId !== waiting.id) throw new Error(`The No did not reach Kith ATS as pressed: it was sent ${JSON.stringify(sent)}.`);
  console.log(`said No to ${waiting.candidate.name} with a reason, and the pretend Kith ATS agrees`);
}

async function move({ page, shot, job, place }) {
  /** A stage's label on the board, read from its column so this file needs no copy of the labels. */
  const labelOf = stage => page.evaluate(`document.querySelector("[data-slot=candidate-pipeline-board-column][data-stage=${stage}]").firstElementChild.textContent.trim()`);
  await page.goto(`${base}/jobs/${job.id}/board`);
  for (const to of [ORDER[ORDER.indexOf(place.stage) + 1], place.stage]) {
    await page.click(`Move ${place.candidate.name}`, "button");
    await page.sleep(300);
    if (to !== place.stage) await shot("job-move-menu", { full: false });
    await page.click(await labelOf(to), "[role=menuitem]");
    await page.sleep(1500);
    await shot(to === place.stage ? "job-moved-back" : "job-moved", { full: false });
    const { job: now } = await ask(page, `query Stages { job(id: "${job.id}") { candidates(first: 200) { edges { node { id stage } } } } }`);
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
  await page.waitFor(`/^\\/jobs\\/[^/]+$/.test(location.pathname) && document.querySelector("[data-slot=candidate-card-list]")`);
  await shot("new-job-opened", { full: false });
  const id = await page.evaluate(`location.pathname.split("/").pop()`);
  const { job } = await ask(page, `{ job(id: "${id}") { title location description status client { name } } }`);
  const saved = { title: job.title, location: job.location, description: job.description };
  if (JSON.stringify(saved) !== JSON.stringify(sent) || job.status !== "OPEN" || (job.client?.name ?? null) !== client) throw new Error(`The new job did not save as typed: the API says ${JSON.stringify(job)}.`);
  console.log(`opened "${sent.title}"${client ? ` for ${client}` : ""}, and the API agrees`);
  await ask(page, `mutation { setJobStatus(input: { jobId: "${id}", status: ARCHIVED }) { job { id } } }`); // put the test job away
}

// ─── 3. KITH SOURCING ───────────────────────────────────────────────────────
// `--sourcing` tries the "Connect Kith Sourcing" prompt (src/KithSourcing.tsx) in every state it has.
// A real workspace is in one state, so this starts its own copy of the built app against a pretend
// Kith ATS (the one `pnpm check:auth` uses) and changes what that says. It needs no account and
// changes nothing real. If you delete the prompt, delete this part and its line in part 4.
const PROMPT = ".kith-sourcing"; // large it is the kit's feature-empty-state, small its connect-prompt

async function kithSourcing() {
  const world = pretendWorkspace();
  const ats = await fakeAts({ apiKey: "pretend_key" });
  ats.answer = world.answer;
  world.storage = `${new URL(ats.endpoint).origin}/storage`; // a dropped brief's bytes go to the pretend Kith ATS, which keeps them in `stored`
  // Key mode with no password: the app answers this computer alone, and opens straight on its first screen.
  const app = await startApp({ KITH_ATS_API_KEY: "pretend_key", KITH_ATS_ENDPOINT: ats.endpoint, ALLOW_NO_PASSWORD: "1" });
  const link = `${new URL(ats.endpoint).origin}/integrations?connect=kith&from=app`; // what "Connect" must open, and nothing more
  const { modules, vanilla } = loadConfig();
  const admin = { status: "DISCONNECTED", isConfigured: true, viewerCanManage: true, error: null, workspaceName: null };
  const member = { ...admin, viewerCanManage: false };

  for (const size of SIZES) {
    const page = await launch(size);
    const shot = shooter(page, size, "sourcing-");
    const must = (passed, what) => { if (!passed) throw new Error(what); };
    /** Opens `path` afresh with the pretend workspace as `changes` leaves it, and waits for the screen and the prompt's own read. */
    const open = async (path, changes = {}) => {
      Object.assign(world, { hasJob: false, people: [], search: null, shortlists: [], startFails: false, kithDraft: false, brief: "works", connection: admin }, changes);
      const reads = ats.calls.length;
      await page.goto(app.url + path);
      await page.waitFor(`document.querySelector("[data-slot=empty-state], [data-slot=job-summary-card], [data-slot=candidate-pipeline-board]")`);
      for (let i = 0; i < 40 && !ats.calls.slice(reads).some(call => call.query.includes("kithIntegration")); i++) await page.sleep(100);
      await page.sleep(300);
    };
    const prompt = () => page.evaluate(`(() => { const e = document.querySelector("${PROMPT}"); return e ? { size: e.dataset.size ?? "feature", tone: e.dataset.tone, text: e.innerText, links: [...e.querySelectorAll("a")].map(a => ({ text: a.innerText.trim(), href: a.getAttribute("href") })), buttons: [...e.querySelectorAll("button")].map(b => b.innerText.trim()) } : null; })()`);
    const forget = () => page.evaluate(`localStorage.clear()`);
    try {
      // ── Not connected, no jobs ──
      await open("/jobs");
      let seen = await prompt();
      must(seen?.text.includes("Need people for a role?") && seen.tone === undefined, "With no jobs and no connection, the prompt did not show.");
      must(!(await page.evaluate(`Boolean(document.querySelector("[data-brief-drop], [data-start-search]"))`)), "Before Kith Sourcing is connected, the jobs screen offered to start a search.");
      const connect = seen.links.find(a => a.text === "Connect Kith and start searching");
      must(connect?.href === link, `"Connect Kith and start searching" opens ${connect?.href}, not ${link}.`);
      must(!connect.href.includes(new URL(app.url).host) && !/return|redirect|back=|pretend_key|token|oak_|rbk_/i.test(connect.href), "The link carries a return address or something secret.");
      must(seen.buttons.some(text => text.includes("Not now")), `An admin's prompt has no "Not now".`);
      must(seen.links.some(a => a.text === "How it works") && seen.links.some(a => a.text === "Use another sourcing partner"), "The prompt has no links to how it works and to other partners.");
      if (vanilla) {
        await shot("with-call-out");
        // Hidden the way this app hid it before it used the kit's hook: it must still read as hidden.
        await page.evaluate(`localStorage.setItem("ats-start-in-claude", "hidden")`);
        await open("/jobs");
        must(!(await page.evaluate(`Boolean(document.querySelector("[data-start-in-claude]"))`)), `A call-out hidden before this version ("hidden" in localStorage) came back.`);
        seen = await prompt();
      }
      must(await page.evaluate(`document.body.innerText.includes("No jobs yet.")`), `With no jobs the list does not say "No jobs yet."`);
      await shot("admin");

      // ── A member cannot connect: they get the link to pass on ──
      await open("/jobs", { connection: member });
      seen = await prompt();
      must(seen && !seen.links.some(a => a.href === link) && !seen.text.includes("Connect Kith and start searching"), "A member was offered Connect.");
      await shot("member");
      await page.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: text => { window.copiedLink = text; return Promise.resolve(); } } })`);
      await page.click("Copy link for your admin", `${PROMPT} button`);
      must((await page.evaluate(`window.copiedLink`)) === link, `"Copy link for your admin" copied ${await page.evaluate(`window.copiedLink`)}.`);

      // ── "Not now" is remembered ──
      await page.click("Not now", `${PROMPT} button`);
      must(!(await prompt()), `"Not now" left the prompt on screen.`);
      await open("/jobs");
      must(!(await prompt()), `The prompt came back after a reload: "Not now" was not remembered.`);

      // ── A broken connection: an admin is told whatever they dismissed, a member is told nothing ──
      const broken = { ...admin, status: "ERROR", error: "Kith no longer accepts this workspace's access.", workspaceName: "Acme Talent" };
      await open("/jobs", { connection: broken });
      seen = await prompt();
      must(seen?.tone === "warning" && seen.links.some(a => a.text === "Reconnect" && a.href === link) && !seen.buttons.includes("Not now"), `An admin with a broken connection should see "Reconnect", even after "Not now".`);
      await shot("error");
      await open("/jobs", { connection: { ...broken, viewerCanManage: false } });
      must(!(await prompt()), "A member was shown the broken connection.");
      await page.evaluate(`localStorage.removeItem("ats-kith-sourcing")`); // "Not now", taken back

      // ── Nothing to connect to ──
      await open("/jobs", { connection: { ...admin, isConfigured: false } });
      must(!(await prompt()), "The prompt showed although Kith ATS has no Kith Sourcing to connect.");

      // ── With jobs, it shows only in an app made to source ("sourcing" in kith.config.json) ──
      await open("/jobs", { hasJob: true });
      seen = await prompt();
      must(modules.includes("sourcing") ? !!seen : !seen, `With jobs on screen the prompt should be ${modules.includes("sourcing") ? "there" : "gone"}.`);
      await shot("with-jobs");

      // ── A job with nobody on it ──
      await open("/jobs/job_1", { hasJob: true });
      seen = await prompt();
      must(seen?.links.some(a => a.href === link), "A job with nobody on it did not show the prompt.");
      await shot("job-not-connected");

      // ── Coming back from Kith ATS connected: the page reads again by itself ──
      world.connection = { ...admin, status: "CONNECTED", workspaceName: "Acme Talent" };
      await page.evaluate(`window.dispatchEvent(new Event("focus"))`);
      await page.waitForText("Already have this job? Send it to Kith Sourcing.");
      must(!(await prompt()).links.length, "Once connected, the job still offered Connect.");
      await shot("job-connected");

      // ── Starting a search: a failure is said, then it works ──
      world.startFails = true;
      await page.click("Start a search", `${PROMPT} button`);
      await page.waitForText("Kith did not answer.");
      must((await prompt()).tone === "warning", "A search that failed to start was not marked as a problem.");
      await shot("job-search-failed");
      world.startFails = false;
      await page.click("Try again", `${PROMPT} button`);
      await page.waitFor(`document.querySelector("[data-kith-search]")`);
      must(world.started.at(-1) === "job_1" && ats.calls.at(-1).apiKey === "pretend_key", "startKithSearch did not reach the API for this job.");
      const view = await page.evaluate(`(() => { const a = [...document.querySelectorAll("[data-kith-search] a")].find(a => /Review in Kith/i.test(a.innerText)); return a ? a.getAttribute("href") : null; })()`);
      must(view === world.search.searchUrl, `"Review in Kith" opens ${view}, not the search's own address.`);
      await shot("job-search");

      // ── Connected: the jobs screen leads with the drop zone, and it cannot be hidden ──
      const start = "https://www.kith.contact/app"; // KITH_SOURCING_URL's default: Kith's own app, the fallback when a drop fails
      const zone = () => page.evaluate(`document.querySelector("[data-brief-drop]")?.dataset.briefDrop ?? null`);
      /** Gives the drop zone's file picker a file, as choosing one would. */
      const choose = (name, type, words) => page.evaluate(`(() => { const input = document.querySelector("[data-brief-drop] input[type=file]"); const files = new DataTransfer(); files.items.add(new File([${JSON.stringify(words)}], ${JSON.stringify(name)}, { type: ${JSON.stringify(type)} })); input.files = files.files; input.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      const fallback = () => page.evaluate(`(() => { const a = document.querySelector("[data-start-search]"); return a ? { href: a.getAttribute("href"), target: a.target } : null; })()`);
      await page.evaluate(`localStorage.setItem("ats-kith-sourcing", "true"); localStorage.setItem("ats-start-in-claude", "hidden")`); // "Not now", pressed before connecting, and the call-out hidden
      await open("/jobs", { connection: world.connection });
      must((await zone()) === "idle" && !(await fallback()), `Connected, the jobs screen should lead with the drop zone and no link: ${await zone()}.`);
      must(await page.evaluate(`document.body.innerText.includes("Drop a brief to start a search")`), "The drop zone does not say what to drop.");
      await shot("drop-waiting");
      // Kith ATS refuses this app the call (an older Kith ATS): it says so, and offers the plain link to Kith.
      await open("/jobs", { connection: world.connection, brief: "refused" });
      await choose("Founding GTM engineer.pdf", "application/pdf", "%PDF-1.7 brief");
      await page.waitFor(`document.querySelector("[data-start-search]")`);
      let offered = await fallback();
      must(offered?.href === start && offered.target === "_blank" && (await zone()) === "idle", `A refused drop should leave the zone usable and offer ${start}: ${JSON.stringify(offered)}.`);
      must(!/return|redirect|back=|pretend_key|token|oak_|rbk_|127\.0\.0\.1/i.test(offered.href), "The link to Kith carries a return address or something secret.");
      await shot("drop-refused");
      // Kith can't be reached: the same.
      await open("/jobs", { connection: world.connection, brief: "down" });
      await choose("Founding GTM engineer.pdf", "application/pdf", "%PDF-1.7 brief");
      await page.waitFor(`document.querySelector("[data-start-search]")`);
      must(await page.evaluate(`document.body.innerText.includes("Kith couldn't start the search from here.")`), "Kith being unreachable was not said.");
      await shot("drop-kith-down");
      // A file Kith can't read is refused before anything is sent.
      const asked = world.briefs.length;
      await choose("brief.zip", "application/zip", "zip");
      await page.waitForText("Kith can't read brief.zip.");
      must(world.briefs.length === asked, "A file Kith can't read was sent.");
      // It works: the file goes to storage through this app's server, Kith ATS hands it to Kith, and the search opens.
      await open("/jobs", { connection: world.connection });
      await choose("Founding GTM engineer.pdf", "application/pdf", "%PDF-1.7 brief");
      await page.waitFor(`document.querySelector("[data-brief-drop=done]")`);
      await shot("drop-sent");
      const sent = world.briefs.at(-1);
      const stored = ats.stored.at(-1);
      must(sent?.uploadKey === "uploads/Founding GTM engineer.pdf" && sent.mimeType === "application/pdf" && stored?.bytes.toString() === "%PDF-1.7 brief" && !stored.headers.cookie && !stored.headers["x-api-key"], `The brief did not arrive as dropped: ${JSON.stringify(sent)}.`);
      // A Kith search's draft is on the list, tagged, while Kith reads the brief.
      await open("/jobs", { hasJob: true, kithDraft: true, connection: world.connection });
      must(await page.evaluate(`[...document.querySelectorAll("[data-from-kith]")].map(e => e.innerText.trim().toLowerCase()).join() === "synced from kith"`), "A draft Kith made was not listed with its tag.");
      must(await page.evaluate(`document.body.innerText.includes("Untitled role")`), "A draft Kith made was not listed.");
      await shot("start-with-jobs");
      // Coming back from Kith: the jobs are read again by themselves.
      const reads = ats.calls.filter(call => call.query.includes("OpenJobs")).length;
      await page.evaluate(`window.dispatchEvent(new Event("focus"))`);
      for (let i = 0; i < 30 && ats.calls.filter(call => call.query.includes("OpenJobs")).length === reads; i++) await page.sleep(100);
      must(ats.calls.filter(call => call.query.includes("OpenJobs")).length > reads, "Coming back to the tab did not read the jobs again.");
      await forget();
    } catch (error) {
      failures.push(`${size.name}: ${error.message}`);
    } finally {
      for (const problem of new Set(page.problems)) failures.push(`${size.name}: the page reported ${problem}`);
      await page.close();
    }
  }
  await Promise.all([app.stop(), ats.close()]);
}

// ─── 4. THE CHECK ITSELF ────────────────────────────────────────────────────
// Nothing below names a screen of this app: it signs in, opens every screen in
// SCREENS at each size, and runs the writes asked for.
try { process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url))); } catch { /* no .env */ }
let base = process.env.APP_URL || `http://127.0.0.1:${process.env.PORT || 5700}`;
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
  const { jobs } = await ask(page, `query Cast { jobs(first: 20, filter: { statuses: [OPEN] }) { edges { node { id title candidates(first: 50) { edges { node { id stage candidate { id name } } } } } } } }`);
  const more = CLIENTS ? await ask(page, `query Cast { companies(first: 1, filter: { relationships: [CLIENT, LEAD], isArchived: false }) { edges { node { id } } } ${PITCHES ? "pitchPages(first: 1) { edges { node { id } } }" : ""} }`) : {};
  const others = { client: more.companies?.edges[0]?.node, pitch: more.pitchPages?.edges[0]?.node };
  for (const { node: job } of jobs.edges) {
    const place = job.candidates.edges.map(edge => edge.node).find(p => ORDER.indexOf(p.stage) > 0 && ORDER.indexOf(p.stage) < ORDER.length - 1);
    if (place) return { job, place, ...others };
  }
  return others;
}

/** Saves a picture of the page as it stands, and fails the run if the page scrolls sideways. */
function shooter(page, size, prefix = "") {
  return async (name, options) => {
    await page.shot(`${shots}/${prefix}${name}-${size.name}.png`, options);
    const wide = await page.evaluate(`document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth`);
    if (wide > 0) failures.push(`${prefix}${name} at ${size.width}px scrolls sideways by ${wide}px`);
  };
}

// ─── 3b. STARTER UPDATES ────────────────────────────────────────────────────
// `--update` tries the notice that a newer starter is out (src/StarterUpdate.tsx). The real starter
// has a newer release only now and then, so this starts its own copy of the built app against a
// pretend Kith ATS and a pretend releases.json two releases ahead of starter.json, then one with
// nothing newer. It needs no account and changes nothing real.
async function starterUpdate() {
  const { version } = JSON.parse(readFileSync(new URL("../starter.json", import.meta.url), "utf8"));
  const [major, minor] = version.split(".").map(Number);
  const [next, latest] = [`${major}.${minor + 1}.0`, `${major}.${minor + 2}.0`];
  const file = {
    releases: [
      { version: latest, date: "2026-12-20", title: "Interview notes on a person's page", changes: ["Notes from each interview sit on the person's page, newest first.", "A call's summary can be saved as a note in one click."] },
      { version: next, date: "2026-12-14", title: "Faster job boards", changes: ["A board with hundreds of people opens at once."] },
      { version, date: "2026-12-09", title: "Where this app is", changes: ["Not shown: this app has it."] },
      { version: "not-a-version", title: "Left out", changes: ["A release that does not read as one is never shown."] },
    ],
  };
  const releases = createServer((_req, res) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(releases.file)); });
  await new Promise(done => releases.listen(0, "127.0.0.1", done));
  releases.file = file;
  const ats = await fakeAts({ apiKey: "pretend_key" });
  ats.answer = pretendWorkspace().answer;
  const settings = { KITH_ATS_API_KEY: "pretend_key", KITH_ATS_ENDPOINT: ats.endpoint, ALLOW_NO_PASSWORD: "1", STARTER_RELEASES_URL: `http://127.0.0.1:${releases.address().port}/releases.json` };
  const app = await startApp(settings);
  const BAR = "[data-slot=context-bar]";
  const must = (passed, what) => { if (!passed) throw new Error(what); };

  for (const size of SIZES) {
    const page = await launch(size);
    const shot = shooter(page, size, "update-");
    const bar = () => page.evaluate(`document.querySelector("${BAR}")?.innerText ?? null`);
    try {
      await page.goto(app.url + "/jobs");
      await page.evaluate(`localStorage.clear()`);
      await page.goto(app.url + "/jobs");
      await page.waitFor(`document.querySelector("${BAR}")`);
      must((await bar()).includes(latest), `The notice does not name the newest release, ${latest}.`);
      await shot("notice", { full: false });
      // Headless Chromium will not copy without being asked twice, so the check stands in for the clipboard and reads what it was given.
      await page.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: text => { window.copiedPrompt = text; return Promise.resolve(); } } })`);
      const copied = async where => {
        const prompt = await page.evaluate(`window.copiedPrompt || ""`);
        must([`release ${version}`, `Release ${latest}`, `starter-v${version}`, `starter-v${latest}`, "starter.json", "kith-contact/ats-starter"].every(need => prompt.includes(need)), `${where} "Copy update prompt" copied something unexpected: ${JSON.stringify(prompt)}`);
        must(!/\b(oak|rbk|ksvc)_[A-Za-z0-9_-]{8,}|__Host-|password|pretend_key/i.test(prompt), `${where} update prompt holds something that looks like a key, a cookie or a password.`);
        await page.evaluate(`window.copiedPrompt = ""`);
        return prompt;
      };
      if (!size.mobile) { // a phone's notice has room for "What's new" alone: the prompt is copied from there
        await page.click("Copy update prompt", `${BAR} button`);
        console.log(`The notice copies this prompt:\n${(await copied("The notice's")).replace(/^/gm, "    ")}`);
      }
      await page.click("What's new", `${BAR} button`);
      await page.waitForText("What's new in the starter");
      await page.sleep(500); // the phone's sheet slides up
      const dialog = await page.evaluate(`document.querySelector("[role=dialog]").innerText`);
      must(dialog.includes("Interview notes on a person's page") && dialog.includes("Faster job boards") && dialog.includes("A board with hundreds of people opens at once."), "What's new does not list the releases this app has not had.");
      must(!dialog.includes("Where this app is") && !dialog.includes("Left out"), "What's new lists a release this app already has, or one that is not a release.");
      must(dialog.includes(`This app is on ${version}`), "What's new does not say which release the app is on.");
      await shot("whats-new", { full: false });
      await page.click("Copy update prompt", "[role=dialog] button");
      await copied("What's new's");
      await page.click("Hide until the next release", "[role=dialog] button");
      await page.sleep(400);
      must((await bar()) === null, "Hiding the notice left it on the page.");
      must(await page.evaluate(`localStorage.getItem("ats-starter-update-${latest}") === "1"`), "Hiding the notice was not remembered under this release's own name, so the next release would stay hidden too.");
      await page.goto(app.url + "/jobs");
      await page.waitFor(`document.querySelector("${FRAME}")`);
      await page.sleep(800);
      must((await bar()) === null, "A hidden notice came back on the next visit.");
    } catch (error) {
      failures.push(`update, ${size.name}: ${error.message}`);
    } finally {
      for (const problem of new Set(page.problems)) failures.push(`update, ${size.name}: the page reported ${problem}`);
      await page.close();
    }
  }
  await app.stop();

  // Nothing newer, and a releases file that cannot be read: no notice, and no error on the page.
  for (const [what, change] of [["with nothing newer", () => { releases.file = { releases: file.releases.slice(2) }; }], ["when the releases cannot be read", () => { releases.file = "not the file"; }]]) {
    change();
    const quiet = await startApp(settings);
    const page = await launch(SIZES[0]);
    try {
      await page.goto(quiet.url + "/jobs");
      await page.waitFor(`document.querySelector("${FRAME}")`);
      await page.sleep(1200);
      must((await page.evaluate(`document.querySelector("${BAR}")?.innerText ?? null`)) === null, `The notice showed ${what}.`);
    } catch (error) {
      failures.push(`update: ${error.message}`);
    } finally {
      for (const problem of new Set(page.problems)) failures.push(`update, ${what}: the page reported ${problem}`);
      await page.close();
      await quiet.stop();
    }
  }
  await ats.close();
  await new Promise(done => { releases.closeAllConnections(); releases.close(done); });
}

// ─── 3c. KITH ATS SAYS WAIT ─────────────────────────────────────────────────
// `--held` tries what happens when Kith ATS says the app has asked for too much in a minute (429, with how
// long to wait). A real workspace says so only after a hundred and more requests, so this starts its own copy
// of the built app against a pretend Kith ATS that refuses everything, then takes requests again. The screen
// must say it is waiting, show no error, and load by itself once it may (src/api.ts, "One gate for every request").
async function heldBack() {
  const ats = await fakeAts({ apiKey: "pretend_key" });
  ats.answer = pretendWorkspace().answer;
  const app = await startApp({ KITH_ATS_API_KEY: "pretend_key", KITH_ATS_ENDPOINT: ats.endpoint, ALLOW_NO_PASSWORD: "1", STARTER_RELEASES_URL: "http://127.0.0.1:9/none.json" });
  const BAR = "[data-slot=context-bar]";
  const must = (passed, what) => { if (!passed) throw new Error(what); };
  for (const size of SIZES) {
    const page = await launch(size);
    const shot = shooter(page, size, "held-");
    try {
      ats.status = 429;
      ats.wait = 6;
      await page.goto(app.url + "/jobs");
      await page.waitFor(`document.querySelector("${BAR}")?.innerText.toLowerCase().includes("carries on in")`);
      await shot("waiting", { full: false });
      must(!(await page.evaluate(`Boolean(document.querySelector("[role=alert], [data-slot=job-summary-card], [data-slot=empty-state]"))`)), "The screen showed an error, or an empty list, while Kith ATS only said to wait.");
      const refused = ats.calls.length;
      await page.sleep(2500);
      must(ats.calls.length === refused, `The app kept asking while it was told to wait: ${ats.calls.length - refused} more requests.`);
      ats.status = null; // Kith ATS takes requests again: nobody presses anything
      await page.waitFor(`document.querySelector("[data-slot=job-summary-card], [data-slot=empty-state]")`, 20_000);
      await page.sleep(1200);
      must((await page.evaluate(`document.querySelector("${BAR}")?.innerText ?? ""`)).toLowerCase().includes("carries on in") === false, "The waiting line stayed after the screen loaded.");
      must(!(await page.evaluate(`Boolean(document.querySelector("[role=alert]"))`)), "The screen showed an error after the wait.");
      await shot("loaded", { full: false });
    } catch (error) {
      failures.push(`held, ${size.name}: ${error.message}`);
    } finally {
      // The refusals themselves are in the browser's log, as any refused request is. Anything else is a problem.
      for (const problem of new Set(page.problems)) if (!/status of 429/.test(problem)) failures.push(`held, ${size.name}: the page reported ${problem}`);
      await page.close();
    }
  }
  await app.stop();
  await ats.close();
}

// `--apps` tries the way between Kith's apps (src/KithApps.tsx): the app's name at the top of the menu. It is there
// only when people sign in with Kith, which no other part of this check can do, so this starts its own copy of the
// built app against a pretend sign-in service and a pretend Kith ATS (the ones `pnpm check:auth` uses), signs in
// through the browser, opens the menu and reads where each app's link goes. Then, with a key and no password, it
// checks the name is not a menu. It needs no account and changes nothing real.
async function kithApps() {
  const SWITCH = `button[aria-label$="Switch app"]`;
  const ITEM = "[data-slot=product-switcher-item]";
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const client = { KITH_OAUTH_CLIENT_ID: "client_check", KITH_OAUTH_CLIENT_SECRET: "secret_check" };
  const issuer = await fakeIssuer({ clientId: client.KITH_OAUTH_CLIENT_ID, clientSecret: client.KITH_OAUTH_CLIENT_SECRET, redirectUris: [`${url}/api/auth/callback`] });
  const ats = await fakeAts({ issuer, apiKey: "pretend_key" });
  ats.answer = pretendWorkspace().answer;
  const quiet = { KITH_ATS_ENDPOINT: ats.endpoint, STARTER_RELEASES_URL: "http://127.0.0.1:9/none.json" };
  const app = await startApp({ ...quiet, ...client, PORT: port, APP_URL: url, KITH_OAUTH_ISSUER: issuer.url, SESSION_SECRET: "a pretend secret that is long enough: 0123456789abcdef" });
  const keyed = await startApp({ ...quiet, KITH_ATS_API_KEY: "pretend_key", ALLOW_NO_PASSWORD: "1" });
  // Kith's order, with this app last, set apart and ticked. Each link goes where the server says and nowhere else.
  const expected = [["Launchpad", "https://deploy.kith.contact/", null], ["Kith Sourcing", "https://www.kith.contact/app", null], ["Kith ATS", `${new URL(ats.endpoint).origin}/`, null], ["Your ATS", `${url}/`, "page"]];
  for (const size of SIZES) {
    const page = await launch(size);
    const shot = shooter(page, size, "apps-");
    try {
      await page.goto(app.url + "/");
      await page.click("", KITH_LINK); // to the pretend sign-in service, which signs its person in at once, and back
      await page.waitFor(`document.querySelector("${FRAME}")`);
      if (size.mobile) await page.click("", "header button"); // the menu is a sheet on a phone
      await page.waitFor(`document.querySelector(${JSON.stringify(SWITCH)})`);
      await shot("menu", { full: false }); // the name, now a button
      await page.click("", SWITCH);
      await page.waitFor(`document.querySelectorAll("${ITEM}").length`);
      await page.sleep(500);
      const items = JSON.parse(await page.evaluate(`JSON.stringify([...document.querySelectorAll("${ITEM}")].map(item => { const link = item.closest("a") ?? item.querySelector("a"); return [link.innerText.split("\\n")[0].trim(), link.href, link.getAttribute("aria-current")]; }))`));
      if (JSON.stringify(items) !== JSON.stringify(expected)) throw new Error(`The way between Kith's apps should offer ${JSON.stringify(expected)}, not ${JSON.stringify(items)}.`);
      await shot("open", { full: false });
      await page.click("Close", "[data-slot=product-switcher-bar] button");
      await page.waitFor(`!document.querySelector("${ITEM}")`);
      // With a key and a password there may be no Kith account behind the desk: the name is only a name.
      await page.goto(keyed.url + "/");
      await page.waitFor(`document.querySelector("${FRAME}")`);
      if (size.mobile) await page.click("", "header button");
      await page.sleep(500);
      if (await page.evaluate(`Boolean(document.querySelector(${JSON.stringify(SWITCH)}))`)) throw new Error("An app that signs in with a key and a password offers the way between Kith's apps.");
    } catch (error) {
      failures.push(`apps, ${size.name}: ${error.message}`);
    } finally {
      for (const problem of new Set(page.problems)) failures.push(`apps, ${size.name}: the page reported ${problem}`);
      await page.close();
    }
  }
  await Promise.all([app.stop(), keyed.stop(), ats.close(), issuer.close()]);
  if (!failures.length) console.log("signed in with a pretend Kith, opened the way between Kith's apps, and each link goes where the server says");
}

// `--people` starts its own copy of the built app against a pretend Kith ATS with people in it, and checks that instead of the running app.
let pretend = null;
if (process.argv.includes("--people")) {
  const world = pretendWorkspace({ withPeople: true });
  const ats = await fakeAts({ apiKey: "pretend_key" });
  ats.answer = world.answer;
  world.storage = `${new URL(ats.endpoint).origin}/storage`; // a file's bytes go to the pretend Kith ATS, which keeps them in `stored`
  const app = await startApp({ KITH_ATS_API_KEY: "pretend_key", KITH_ATS_ENDPOINT: ats.endpoint, ALLOW_NO_PASSWORD: "1" });
  pretend = { world, ats, stop: () => Promise.all([app.stop(), ats.close()]) };
  base = app.url;
}

// `--sourcing` runs by itself, against its own pretend Kith ATS: it needs no running app.
if (process.argv.includes("--sourcing")) await kithSourcing();
else if (process.argv.includes("--update")) await starterUpdate();
else if (process.argv.includes("--held")) await heldBack();
else if (process.argv.includes("--apps")) await kithApps();
else for (const size of SIZES) {
  const page = await launch(size);
  const shot = shooter(page, size);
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
      // A screen about one record is skipped when the workspace has no such record.
      let path = screen.path;
      if (typeof path === "function") try { path = path(people); } catch { path = null; }
      if (!path) { console.log(`skipped ${screen.name}: the workspace has no record to show it with`); continue; }
      await page.goto(base + path);
      await page.waitFor(`document.querySelector(${JSON.stringify(screen.ready)})`);
      await shot(screen.name);
      await screen.also?.({ page, shot, phone: !!size.mobile, world: pretend?.world, ...people });
    }
    if (size.mobile) { // the menu is a sheet behind the top-left button
      await page.goto(base + "/");
      await page.click("", "header button");
      await page.sleep(500);
      await shot("menu", { full: false });
    } else {
      for (const [flag, write] of Object.entries(WRITES)) if (process.argv.includes(flag)) await write({ page, shot, ...people });
      if (pretend) await personTabs({ page, shot, ...people }, pretend.world);
      if (pretend) await decide({ page, shot, ...people }, pretend.world);
      if (pretend) await jobLeftovers({ page, shot, ...people }, pretend.world);
      if (pretend) await files({ page, shot, ...people }, pretend);
    }
  } catch (error) {
    failures.push(`${size.name}: ${error.message}`);
  } finally {
    for (const problem of new Set(page.problems)) failures.push(`${size.name}: the page reported ${problem}`);
    await page.close();
  }
}
await pretend?.stop();
if (failures.length) console.log(`\nFAILED\n  ${[...new Set(failures)].join("\n  ")}`);
else console.log("\npassed: now look at the pictures");
process.exit(failures.length ? 1 : 0);
