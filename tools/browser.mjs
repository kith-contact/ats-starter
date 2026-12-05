// A small driver for headless Chromium, so a screen can be opened, clicked
// through and photographed the way a person would use it. No packages: it
// speaks Chromium's DevTools protocol over a WebSocket (Node 22 has one built in).
//
//   import { launch } from "./browser.mjs";
//   const page = await launch({ width: 393, height: 852, mobile: true });
//   await page.goto("http://localhost:5700/"); await page.shot("shots/jobs-phone.png"); await page.close();
//
// CHROME is the command that starts Chromium (default: chromium). CHROME_PORT is
// the port it is driven through (default: 5719): change it if that one is taken.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export async function launch({ width = 1440, height = 900, mobile = false, port = Number(process.env.CHROME_PORT || 5719) } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "ats-chrome-"));
  const chrome = spawn(process.env.CHROME || "chromium", [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`, "about:blank",
  ], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page"); } catch { /* not up yet */ }
  }
  if (!target) { chrome.kill(); throw new Error("Chromium did not start."); }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  let lastId = 0;
  const waiting = new Map();
  const problems = []; // console errors and uncaught exceptions, to print at the end
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && waiting.has(message.id)) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    } else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      problems.push(`console: ${message.params.args.map(a => a.value ?? a.description ?? "").join(" ").slice(0, 400)}`);
    } else if (message.method === "Runtime.exceptionThrown") {
      problems.push(`exception: ${(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text).slice(0, 400)}`);
    } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      problems.push(`browser: ${message.params.entry.text.slice(0, 400)}`);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++lastId;
    waiting.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });

  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const waitFor = async (expression, timeout = 15_000) => {
    for (const start = Date.now(); ; await sleep(150)) {
      if (await evaluate(`Boolean(${expression})`).catch(() => false)) return;
      if (Date.now() - start > timeout) throw new Error(`Timed out waiting for: ${expression}`);
    }
  };
  // The first control on screen whose text, aria-label or title includes `text`.
  const find = (text, selector = "button, a, [role=button], [role=menuitem], [role=option], [role=tab]") =>
    `[...document.querySelectorAll(${JSON.stringify(selector)})].filter(e => e.getClientRects().length).find(e => [e.innerText, e.getAttribute("aria-label"), e.title].filter(Boolean).join(" ").replace(/\\s+/g, " ").includes(${JSON.stringify(text)}))`;

  return {
    problems, evaluate, waitFor, sleep,
    async goto(url) { await send("Page.navigate", { url }); await sleep(400); await waitFor(`document.readyState === "complete"`); },
    /** Waits until the page shows `text` anywhere. */
    waitForText: (text, timeout) => waitFor(`document.body.innerText.includes(${JSON.stringify(text)})`, timeout),
    /** Clicks the first visible control that says `text`, with real mouse events. */
    async click(text, selector) {
      await waitFor(find(text, selector));
      const at = await evaluate(`(() => { const e = ${find(text, selector)}; e.scrollIntoView({ block: "center", inline: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await sleep(100);
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
      await sleep(250);
    },
    /** Types into the field `selector` matches. */
    async type(selector, text) {
      await waitFor(`document.querySelector(${JSON.stringify(selector)})`);
      await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
      await send("Input.insertText", { text });
    },
    /** Gives the browser the cookies in `header` ("name=value; other=value") for the app at `url`, as a signed-in browser holds them. */
    async setCookies(url, header) {
      for (const pair of header.split(";")) {
        const at = pair.indexOf("=");
        if (at < 1) continue;
        const { success } = await send("Network.setCookie", { url, name: pair.slice(0, at).trim(), value: pair.slice(at + 1).trim(), path: "/", httpOnly: true, secure: url.startsWith("https:"), sameSite: "Lax" });
        if (!success) throw new Error(`Chromium would not take the cookie ${pair.slice(0, at).trim()}.`);
      }
    },
    /** Picks the option with `value` in the plain select `selector` matches. */
    select: (selector, value) => evaluate(`(() => { const s = document.querySelector(${JSON.stringify(selector)}); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`),
    /** Saves a PNG. `full: false` photographs just what the screen shows; `clip` ({ x, y, width, height }) just that part of it. */
    async shot(file, { full = true, clip } = {}) {
      await sleep(400);
      mkdirSync(dirname(file), { recursive: true });
      const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full && !clip, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      writeFileSync(file, Buffer.from(data, "base64"));
      console.log("saved", file);
    },
    async close() {
      await Promise.race([send("Browser.close").catch(() => null), sleep(1500)]);
      try { socket.close(); } catch { /* already closed */ }
      chrome.kill();
      await sleep(300);
      rmSync(profile, { recursive: true, force: true });
    },
  };
}
