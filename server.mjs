// The whole back end, in one file. Needs Node 22 or newer and no packages.
//
//   1. Settings        read from the environment (and from .env on your own computer)
//   2. Password gate   /api/session, /api/login, /api/logout
//   3. Kith ATS        POST /api/graphql is passed on with the API key added here
//   4. PUBLIC ROUTES   the one place for anything that works without the password
//   5. Pages           the built app in ./dist
//
// The API key is used in this file only. It is never sent to a browser.
import { createServer } from "node:http";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// ─── 1. Settings ────────────────────────────────────────────────────────────
try { process.loadEnvFile(fileURLToPath(new URL("./.env", import.meta.url))); } catch { /* no .env: fine on a host */ }

const PORT = Number(process.env.PORT || 5700);
const ENDPOINT = process.env.KITH_ATS_ENDPOINT || "https://ats.kith.contact/api/graphql";
const API_KEY = (process.env.KITH_ATS_API_KEY || "").trim();
const PASSWORD = process.env.APP_PASSWORD || "";
const NO_PASSWORD = !process.env.VERCEL && !PASSWORD && process.env.ALLOW_NO_PASSWORD === "1";
const PUBLIC_APPLY = process.env.PUBLIC_APPLY === "1";

const passwordReady = PASSWORD.length >= 10 || NO_PASSWORD;

// ─── Small helpers ──────────────────────────────────────────────────────────
function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}
/** Errors go out in the shape GraphQL uses, so the page reads every failure one way. */
const fail = (res, status, code, message) => send(res, status, { errors: [{ message, extensions: { code } }] });

/** The JSON a request carries. Anything else (not JSON, too large) reads as {}. */
async function readJson(req, limit = 1_000_000) {
  // A Vercel Function can receive JSON already parsed by the runtime.
  if (req.body !== undefined) {
    if (!req.body || typeof req.body !== "object") return {};
    return Buffer.byteLength(JSON.stringify(req.body)) <= limit ? req.body : {};
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) return {};
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

/** The caller's address. Behind a host's proxy it comes from a header, which can be faked: every limit also has a total. */
const address = req => String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();

/** Counts events by name. `count` says how many in the window; `add` records one more. */
const events = new Map();
function count(name, windowMs) {
  if (events.size > 10_000) events.clear();
  const now = Date.now();
  const recent = (events.get(name) || []).filter(at => now - at < windowMs);
  events.set(name, recent);
  return recent.length;
}
const add = name => events.get(name)?.push(Date.now());

// ─── 2. Password gate ───────────────────────────────────────────────────────
const COOKIE = "ats_session";
const SESSION_DAYS = 30;
const MINUTES = 60_000;
// Signed with a secret made from the password, so changing the password signs everyone out.
const secret = createHmac("sha256", PASSWORD || "no password").update("ats session v1").digest();
const sign = text => createHmac("sha256", secret).update(text).digest();
/** Compares in constant time: both sides are hashed first, so they are the same length. */
const same = (a, b) => timingSafeEqual(sign(String(a)), sign(String(b)));

function signedIn(req) {
  if (NO_PASSWORD) return true;
  const [, expires, signature] = /(?:^|;\s*)ats_session=(\d+)\.([\w-]+)/.exec(req.headers.cookie || "") || [];
  return !!expires && Number(expires) > Date.now() && same(signature, sign(expires).toString("base64url"));
}

function sessionCookie(req, days) {
  const expires = String(Date.now() + days * 86_400_000);
  const value = days > 0 ? `${expires}.${sign(expires).toString("base64url")}` : "";
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(0, days) * 86_400}${secure}`;
}

async function login(req, res) {
  // Five wrong tries from one address, or fifty in all, close the door for fifteen minutes.
  const mine = `login:${address(req)}`;
  if (count(mine, 15 * MINUTES) >= 5 || count("login", 15 * MINUTES) >= 50) {
    return fail(res, 429, "APP_TOO_MANY_TRIES", "Too many wrong tries. Wait fifteen minutes and try again.");
  }
  const { password } = await readJson(req, 10_000);
  if (NO_PASSWORD || (typeof password === "string" && same(password, PASSWORD))) {
    return send(res, 200, { signedIn: true }, NO_PASSWORD ? {} : { "set-cookie": sessionCookie(req, SESSION_DAYS) });
  }
  add(mine);
  add("login");
  fail(res, 401, "APP_WRONG_PASSWORD", "That password is not right.");
}

// ─── 3. Kith ATS ────────────────────────────────────────────────────────────
// Calls that hand out a new key or sign-in. The page never needs one, and a
// key that reached the browser would undo the point of this server.
const NEVER = /\b(createApiKey|approveCliLogin)\b/;

async function kith(query, variables) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": API_KEY },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000),
  });
  let body = null;
  try { body = await response.json(); } catch { /* not JSON: handled by the caller */ }
  return { status: response.status, body };
}

async function graphql(req, res) {
  if (!signedIn(req)) return fail(res, 401, "APP_SIGNED_OUT", "Sign in first.");
  if (!API_KEY) return fail(res, 503, "APP_NO_KEY", "This app has no Kith ATS key yet.");
  const { query, variables } = await readJson(req);
  if (typeof query !== "string") return fail(res, 400, "APP_BAD_REQUEST", "Send { query, variables }.");
  if (NEVER.test(query)) return fail(res, 403, "APP_NOT_ALLOWED", "This app does not make keys or sign-in links.");
  const answer = await kith(query, variables);
  if (answer.status === 401 || answer.status === 403) {
    return fail(res, 502, "APP_KEY_REFUSED", "Kith ATS did not accept this app's key. It may have been deleted: make a new one and set KITH_ATS_API_KEY again.");
  }
  if (!answer.body) return fail(res, 502, "APP_UPSTREAM", `Kith ATS answered ${answer.status} with something this app could not read.`);
  send(res, answer.status, answer.body);
}

/** For this file's own calls: the data, or an error. */
async function ask(query, variables) {
  const { status, body } = await kith(query, variables);
  if (!body?.data || body.errors?.length) throw new Error(body?.errors?.[0]?.message || `Kith ATS answered ${status}.`);
  return body.data;
}

// ─── 4. PUBLIC ROUTES ───────────────────────────────────────────────────────
// Everything else needs the password. A route in this section is open to the
// whole internet, and the key behind it can read and change every record, so:
//   · each route does ONE narrow thing, and builds its own query (never pass on a query a stranger sent)
//   · check and trim every field; give every route a limit per address and in total
//   · answer with as little as you can (never a list, never another person's details)
// Off unless PUBLIC_APPLY=1.
//
// POST /api/public/apply   { jobId, name, email, linkedinUrl?, website }
//   Adds one person to one open job as newly applied. `website` is a bot trap:
//   put it in the form as a field people cannot see (hidden with CSS,
//   tabindex -1, autocomplete off). A person leaves it empty; a bot fills it in.
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function apply(req, res) {
  const mine = `apply:${address(req)}`;
  if (count(mine, 10 * MINUTES) >= 5 || count("apply", 60 * MINUTES) >= 100) {
    return fail(res, 429, "APP_TOO_MANY_TRIES", "Too many applications from here. Try again in a few minutes.");
  }
  add(mine);
  add("apply");
  const form = await readJson(req, 20_000);
  if (text(form.website, 200)) return send(res, 200, { ok: true }); // a bot: say thanks, save nothing

  const jobId = text(form.jobId, 40);
  const name = text(form.name, 200);
  const email = text(form.email, 200);
  const linkedinUrl = text(form.linkedinUrl, 300) || undefined;
  if (!/^[\w-]+$/.test(jobId)) return fail(res, 400, "APP_BAD_REQUEST", "Which job is this for?");
  if (!name) return fail(res, 400, "APP_BAD_REQUEST", "Please give your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, "APP_BAD_REQUEST", "Please give an email address we can reply to.");
  if (linkedinUrl && !/^https?:\/\/\S+$/.test(linkedinUrl)) return fail(res, 400, "APP_BAD_REQUEST", "The LinkedIn link should start with https://");

  const { job } = await ask(`query ($id: ID!) { job(id: $id) { id status } }`, { id: jobId });
  if (job?.status !== "OPEN") return fail(res, 404, "APP_NOT_FOUND", "This job is no longer open.");
  const added = await ask(
    `mutation ($input: AddCandidatesInput!) { addCandidates(input: $input) { results { candidate { id } } } }`,
    { input: { candidates: [{ name, email, linkedinUrl, source: "Apply form" }] } },
  );
  await ask(
    `mutation ($input: AddCandidatesToJobInput!) { addCandidatesToJob(input: $input) { results { wasAdded } } }`,
    { input: { jobId: job.id, candidates: [{ candidateId: added.addCandidates.results[0].candidate.id, stage: "SOURCED" }] } },
  );
  send(res, 200, { ok: true });
}

async function publicRoute(req, res, path) {
  if (PUBLIC_APPLY && req.method === "POST" && path === "/api/public/apply") return apply(req, res);
  // Add another public route here, and nowhere else.
  fail(res, 404, "APP_NOT_FOUND", "Not found.");
}

// ─── 5. Pages ───────────────────────────────────────────────────────────────
const DIST = fileURLToPath(new URL("./dist/", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
// What a page may load and where it may send data: this app and nowhere else
// (pictures from any https address, for people's photos). Loosen it here, and
// only as far as a new feature needs.
const PAGE_RULES = "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

async function page(req, res, path) {
  if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();
  // An address with no file ending is a screen of the app: the app's one page draws it.
  let file = join(DIST, extname(path) ? normalize(path) : "index.html");
  if (!file.startsWith(DIST)) file = join(DIST, "index.html");
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      "content-type": TYPES[extname(file)] || "application/octet-stream",
      "cache-control": file.startsWith(join(DIST, "assets")) ? "public, max-age=31536000, immutable" : "no-cache",
      "content-security-policy": PAGE_RULES,
      "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin",
      "x-robots-tag": "noindex",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    const built = extname(file) !== ".html";
    res.writeHead(built ? 404 : 503, { "content-type": "text/plain; charset=utf-8" });
    res.end(built ? "Not found." : "The pages have not been built yet. Run: pnpm build");
  }
}

// ─── The server ─────────────────────────────────────────────────────────────
/** True unless a browser says the request came from a page on another site. */
function ownPage(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // not a browser page: curl, a script, the host's health check
  const host = URL.canParse(origin) ? new URL(origin).host : "";
  return host === req.headers.host || host === req.headers["x-forwarded-host"];
}

export async function handleRequest(req, res) {
  let path = "/";
  try {
    path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (!passwordReady) return fail(res, 503, "APP_PASSWORD_REQUIRED", "Set APP_PASSWORD to at least 10 characters in the host's settings and redeploy.");
    if (!path.startsWith("/api/")) return await page(req, res, path);

    if (req.method === "GET" && path === "/api/session") {
      return send(res, 200, { signedIn: signedIn(req), needsPassword: !NO_PASSWORD, hasKey: !!API_KEY });
    }
    // Everything else is a JSON POST from this app's own pages, which a page on another site cannot send.
    if (req.method !== "POST" || !String(req.headers["content-type"]).startsWith("application/json") || !ownPage(req)) {
      return fail(res, 403, "APP_NOT_ALLOWED", "Only this app's own pages can do that.");
    }
    if (path === "/api/login") return await login(req, res);
    if (path === "/api/logout") return send(res, 200, { signedIn: false }, { "set-cookie": sessionCookie(req, 0) });
    if (path === "/api/graphql") return await graphql(req, res);
    if (path.startsWith("/api/public/")) return await publicRoute(req, res, path);
    fail(res, 404, "APP_NOT_FOUND", "Not found.");
  } catch (error) {
    console.error(`${req.method} ${path}: ${error.message}`);
    if (!res.headersSent) fail(res, 502, "APP_UPSTREAM", "Something went wrong reaching Kith ATS. Try again in a moment.");
    else res.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!passwordReady) {
    console.error("Set APP_PASSWORD to at least 10 characters in .env or your host's settings. For loopback development only, you can set ALLOW_NO_PASSWORD=1.");
    process.exit(1);
  }
  const host = NO_PASSWORD ? "127.0.0.1" : process.env.HOST || "0.0.0.0";
  createServer(handleRequest).listen(PORT, host, () => {
    console.log(process.env.BEHIND_VITE ? `The app's server is ready on port ${PORT}. Open the address Vite prints.` : `Your ATS is running at http://localhost:${PORT}`);
    if (!API_KEY) console.log("Open the app for instructions on getting a Kith ATS key.");
  });
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
}
