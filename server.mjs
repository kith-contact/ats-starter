// The whole back end, in one file. Needs Node 22 or newer and no packages.
//
//   1. Settings          read from the environment (and from .env on your own computer) and kith.config.json
//   2. Password gate     key mode: /api/login, and one Kith ATS key for everyone who knows the password
//   3. Sign in with Kith OAuth mode: /api/auth/login, /api/auth/callback, and each person's own tokens
//   4. Kith ATS          POST /api/graphql is passed on with the key or the person's token added here
//   4b. Files            POST /api/upload: a file from a signed-in page, passed on to where Kith ATS says it goes
//   4c. Starter updates  POST /api/starter: the releases of the Kith ATS starter this app has not had
//   5. PUBLIC ROUTES     the one place for anything that works without signing in
//   6. Pages             the built app in ./dist
//
// The app runs in one of two modes, picked by the settings and never by a request:
//   key mode     no KITH_OAUTH_CLIENT_ID. One shared password in front of one API key.
//   OAuth mode   KITH_OAUTH_CLIENT_ID is set. Each person signs in with Kith and acts as themselves.
//                No password, and no key (bar the public apply route, if you switch it on).
//
// The API key, the client secret and every token are used in this file only.
// None of them is ever sent to a browser, except sealed inside the session cookie.
import { createServer } from "node:http";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "./config.mjs";

// ─── 1. Settings ────────────────────────────────────────────────────────────
try { process.loadEnvFile(fileURLToPath(new URL("./.env", import.meta.url))); } catch { /* no .env: fine on a host */ }

/** "https://acme.example" from any address on it, or "" if it is not an address. */
const originOf = address => (URL.canParse(address) ? new URL(address).origin : "");
/** True for an https address, and for a plain http one on this computer (for trying things out). */
const trusted = address => URL.canParse(address) && (new URL(address).protocol === "https:" || (new URL(address).protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(address).hostname)));

const PORT = Number(process.env.PORT || 5700);
const ENDPOINT = process.env.KITH_ATS_ENDPOINT || "https://ats.kith.contact/api/graphql";
const API_KEY = (process.env.KITH_ATS_API_KEY || "").trim();
const PUBLIC_APPLY = process.env.PUBLIC_APPLY === "1";
/**
 * Where Kith ATS itself is, such as "https://ats.kith.contact": the address of the API without its path.
 * A signed-in page is told it (GET /api/session) so it can link there, as "Connect Kith Sourcing" does. Not a secret.
 */
const KITH_ATS = trusted(ENDPOINT) ? originOf(ENDPOINT) : "";
// Where a search is started in Kith Sourcing: Kith's own app, which a signed-in page opens in a new tab. Not a secret.
// Kith then creates the job in Kith ATS by itself, and it shows on this app's jobs screen. Anything but an https address is ignored.
const KITH_SOURCING = (address => (trusted(address) ? address : ""))((process.env.KITH_SOURCING_URL || "").trim() || "https://www.kith.contact/app");
// Where Kith's launchpad is. Someone signed in with Kith is told it, with the two above, so the app's name in the menu can
// be the way to Kith's other apps and back (src/KithApps.tsx). Not a secret. Anything but an https address is ignored.
const KITH_LAUNCHPAD = (address => (trusted(address) ? address : ""))((process.env.KITH_LAUNCHPAD_URL || "").trim() || "https://deploy.kith.contact/");
/** The app's name, mode and modules, from kith.config.json. A missing or broken file reads as the defaults. */
const CONFIG = loadConfig();

// OAuth mode ("Sign in with Kith"). Kith's builder sets all of these on a hosted app.
const OAUTH_CLIENT_ID = (process.env.KITH_OAUTH_CLIENT_ID || "").trim();
const OAUTH = !!OAUTH_CLIENT_ID;
const OAUTH_CLIENT_SECRET = (process.env.KITH_OAUTH_CLIENT_SECRET || "").trim();
const OAUTH_ISSUER = (process.env.KITH_OAUTH_ISSUER || "").trim().replace(/\/+$/, "");
// `offline_access` is what asks for a refresh token, so a session outlives the day an access token lasts.
const OAUTH_SCOPES = (process.env.KITH_OAUTH_SCOPES || "").trim() || "openid profile email offline_access";
const SESSION_SECRET = process.env.SESSION_SECRET || "";
/** The app's public origin. The sign-in service sends people back to <APP_URL>/api/auth/callback. */
const APP_URL = originOf((process.env.APP_URL || "").trim());
/** Which API the person's token is for: sent as `resource` when sign-in starts. */
const AUDIENCE = (process.env.KITH_ATS_AUDIENCE || "").trim() || originOf(ENDPOINT);
/** What OAuth mode still needs before it can run. The names only: a value is never printed. */
const oauthMissing = !OAUTH ? [] : [
  !OAUTH_CLIENT_SECRET && "KITH_OAUTH_CLIENT_SECRET",
  !trusted(OAUTH_ISSUER) && "KITH_OAUTH_ISSUER (an https address)",
  SESSION_SECRET.length < 32 && "SESSION_SECRET (32 random characters or more)",
  (process.env.APP_URL || "").trim() && !APP_URL && "APP_URL (an address such as https://acme.example)",
].filter(Boolean);

// Key mode. In OAuth mode there is no password: APP_PASSWORD and ALLOW_NO_PASSWORD are ignored.
const PASSWORD = OAUTH ? "" : process.env.APP_PASSWORD || "";
const NO_PASSWORD = !OAUTH && !process.env.VERCEL && !PASSWORD && process.env.ALLOW_NO_PASSWORD === "1";
const passwordReady = PASSWORD.length >= 10 || NO_PASSWORD;

// ─── Small helpers ──────────────────────────────────────────────────────────
const MINUTES = 60_000;
/** How long a browser stays signed in without coming back. */
const SESSION_DAYS = 30;
function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}
/** Errors go out in the shape GraphQL uses, so the page reads every failure one way. */
const fail = (res, status, code, message, headers) => send(res, status, { errors: [{ message, extensions: { code } }] }, headers);
/** Sends the browser to another address. Never cached: the answer depends on who is asking. */
function redirect(res, location, cookies = []) {
  res.writeHead(302, { location, "cache-control": "no-store", ...(cookies.length ? { "set-cookie": cookies } : {}) });
  res.end();
}
/** A string, trimmed and cut to `max`. Anything else is "". */
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
/** Compares in constant time: both sides are hashed first, so they are the same length. */
const same = (a, b) => timingSafeEqual(createHash("sha256").update(String(a)).digest(), createHash("sha256").update(String(b)).digest());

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

// ─── 2. Password gate (key mode) ────────────────────────────────────────────
const COOKIE = "ats_session";
// Signed with a secret made from the password, so changing the password signs everyone out.
const secret = createHmac("sha256", PASSWORD || "no password").update("ats session v1").digest();
const sign = value => createHmac("sha256", secret).update(value).digest();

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

// ─── 3. Sign in with Kith (OAuth mode) ──────────────────────────────────────
// OAuth 2.0 with PKCE against the issuer in KITH_OAUTH_ISSUER. A person presses
// "Sign in with Kith", which is a link to GET /api/auth/login. That sends them
// to the sign-in service, which sends them back to GET /api/auth/callback with
// a code. The code is swapped for the person's own tokens, and the tokens are
// kept in an encrypted cookie on their browser. Nothing is stored on the server.
//
// Those two GET routes are the only ones a page on another site may open (see
// "The server" below). Do not add a third, and do not give either a second job.
const SESSION = "ats_session"; // on https it is __Host-ats_session, which no other site's app can set or read
const SIGN_IN = "ats_signin"; // the few minutes between leaving for the sign-in service and coming back
const CHUNK = 3_500; // a browser keeps about 4,000 characters in one cookie
const MAX_CHUNKS = 3;

/** True when the person's browser reached the app over https. */
const https = req => (APP_URL ? APP_URL.startsWith("https:") : String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https" || !!req.socket?.encrypted);
/** `__Host-` makes the browser refuse the cookie unless it is Secure, for this exact host and has no Domain. */
const cookieName = (req, name) => (https(req) ? `__Host-${name}` : name);
/** One Set-Cookie line. There is no Domain, ever: the cookie belongs to this host alone. */
const setCookie = (req, name, value, seconds) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${https(req) ? "; Secure" : ""}`;

/** The cookies a request carries, by name. */
function cookiesOf(req) {
  const jar = new Map();
  for (const pair of String(req.headers.cookie || "").split(";")) {
    const at = pair.indexOf("=");
    const name = pair.slice(0, at).trim();
    if (at > 0 && !jar.has(name)) jar.set(name, pair.slice(at + 1).trim());
  }
  return jar;
}

// One key for each kind of cookie, made from SESSION_SECRET: a sign-in cookie can never pass as a session.
const keys = new Map();
function keyFor(name) {
  if (!keys.has(name)) keys.set(name, Buffer.from(hkdfSync("sha256", SESSION_SECRET, "", `ats-starter ${name} v1`, 32)));
  return keys.get(name);
}

/** Encrypts `data` (AES-256-GCM, a new random IV every time) into Set-Cookie lines, split over numbered cookies if it is long. */
function seal(req, name, data, seconds) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(name), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify({ ...data, exp: Date.now() + seconds * 1000 }), "utf8"), cipher.final()]);
  const sealed = Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
  const parts = sealed.match(new RegExp(`.{1,${CHUNK}}`, "g"));
  if (parts.length > MAX_CHUNKS) throw new Error("the session is too large for a cookie");
  const base = cookieName(req, name);
  // The first cookie says how many there are: "2.<first part>", then <name>.1 holds the second.
  const lines = parts.map((part, i) => setCookie(req, i ? `${base}.${i}` : base, i ? part : `${parts.length}.${part}`, seconds));
  // A longer cookie from before may have left parts this one does not use.
  const had = cookiesOf(req);
  for (let i = parts.length; i < MAX_CHUNKS; i++) if (had.has(`${base}.${i}`)) lines.push(setCookie(req, `${base}.${i}`, "", 0));
  return lines;
}

/** What `seal` put in the cookie, or null if it is missing, cut short, changed by anyone, or out of date. */
function unseal(req, name) {
  try {
    const jar = cookiesOf(req);
    const base = cookieName(req, name);
    const [, parts, first] = /^(\d)\.([\w-]+)$/.exec(jar.get(base) || "") || [];
    if (!first || Number(parts) < 1 || Number(parts) > MAX_CHUNKS) return null;
    let sealed = first;
    for (let i = 1; i < Number(parts); i++) sealed += jar.get(`${base}.${i}`) ?? "!"; // "!" is not in the alphabet: a missing part fails below
    if (!/^[\w-]+$/.test(sealed)) return null;
    const raw = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", keyFor(name), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(raw.subarray(12, 28));
    const data = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8"));
    return data && typeof data === "object" && data.exp > Date.now() ? data : null;
  } catch {
    return null; // the wrong key, a changed byte, a missing part: all read as "no cookie"
  }
}

/** Set-Cookie lines that remove the cookie and every numbered part of it. */
const unset = (req, name) => Array.from({ length: MAX_CHUNKS }, (_, i) => setCookie(req, cookieName(req, name) + (i ? `.${i}` : ""), "", 0));

/** The signed-in person's session: { at, rt, atExp, name, email }, the tokens and who they are. Null if signed out. */
const sessionOf = req => unseal(req, SESSION);
const sessionCookies = (req, session) => seal(req, SESSION, session, SESSION_DAYS * 86_400);

// The sign-in service's own description of itself: where to send people, where to swap a code.
// Read once and kept in memory for an hour.
let discovered = null;
function discovery() {
  if (!discovered || Date.now() - discovered.at > 60 * MINUTES) {
    const found = { at: Date.now(), document: readDiscovery() };
    found.document.catch(() => { if (discovered === found) discovered = null; }); // it did not answer: the next request asks again
    discovered = found;
  }
  return discovered.document;
}
async function readDiscovery() {
  const response = await fetch(`${OAUTH_ISSUER}/.well-known/openid-configuration`, { headers: { accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(10_000) });
  const document = response.ok ? await response.json().catch(() => null) : null;
  for (const endpoint of ["authorization_endpoint", "token_endpoint", "userinfo_endpoint"]) {
    if (!trusted(document?.[endpoint])) throw new Error(`the sign-in service at KITH_OAUTH_ISSUER did not give a usable ${endpoint} (it answered ${response.status})`);
  }
  if (String(document.issuer || "").replace(/\/+$/, "") !== OAUTH_ISSUER) console.warn("The sign-in service names itself differently from KITH_OAUTH_ISSUER. Check that setting.");
  return {
    authorization_endpoint: document.authorization_endpoint,
    token_endpoint: document.token_endpoint,
    userinfo_endpoint: document.userinfo_endpoint,
    revocation_endpoint: trusted(document.revocation_endpoint) ? document.revocation_endpoint : null,
    secretInBody: Array.isArray(document.token_endpoint_auth_methods_supported) && document.token_endpoint_auth_methods_supported.includes("client_secret_post"),
  };
}

/** A POST to the sign-in service as this app: the client id and secret go with it, and nowhere else. */
async function asClient(endpoint, fields, timeout = 15_000) {
  const { secretInBody } = await discovery();
  const body = new URLSearchParams({ ...fields, client_id: OAUTH_CLIENT_ID });
  const headers = { "content-type": "application/x-www-form-urlencoded", accept: "application/json" };
  if (secretInBody) body.set("client_secret", OAUTH_CLIENT_SECRET);
  else headers.authorization = `Basic ${Buffer.from(`${encodeURIComponent(OAUTH_CLIENT_ID)}:${encodeURIComponent(OAUTH_CLIENT_SECRET)}`).toString("base64")}`;
  return fetch(endpoint, { method: "POST", headers, body, redirect: "error", signal: AbortSignal.timeout(timeout) });
}

/**
 * Asks the token endpoint for tokens. Null means it said no (the code or the
 * refresh token is spent or revoked). Trouble reaching it throws instead, so
 * nobody is signed out because the sign-in service was slow.
 */
async function tokens(fields) {
  const { token_endpoint } = await discovery();
  const response = await asClient(token_endpoint, fields);
  const body = await response.json().catch(() => null);
  if (response.ok && typeof body?.access_token === "string" && body.access_token) {
    const seconds = Number(body.expires_in) > 0 ? Number(body.expires_in) : 3600;
    return { at: body.access_token, rt: typeof body.refresh_token === "string" ? body.refresh_token : "", atExp: Date.now() + seconds * 1000 };
  }
  // The reason is a short code such as "invalid_grant". Nothing else from the answer is logged: it could hold a token.
  const reason = /^[\w.-]{1,60}$/.test(body?.error) ? body.error : `HTTP ${response.status}`;
  if ([400, 401, 403].includes(response.status)) {
    console.error(`The sign-in service refused a ${fields.grant_type} request: ${reason}`);
    return null;
  }
  throw new Error(`the sign-in service answered ${response.status} to a ${fields.grant_type} request`);
}

// A refresh token works once: the sign-in service gives a new one each time, and
// treats a second use of an old one as theft. A page asks for several things at
// once, so every request that arrives with the same refresh token shares one
// renewal, and for a minute afterwards a request still carrying the old cookie
// is given the renewed session rather than spending the old token again.
// This holds within one running copy of the server. See the README for what can
// still happen on a host that runs several copies.
const renewals = new Map(); // a hash of the refresh token → { at, session: a promise }
function renew(session) {
  if (!session.rt) return Promise.resolve(null);
  const now = Date.now();
  for (const [id, renewal] of renewals) if (now - renewal.at > MINUTES) renewals.delete(id);
  const id = createHash("sha256").update(session.rt).digest("base64url");
  let renewal = renewals.get(id);
  if (!renewal) {
    renewal = {
      at: now,
      session: tokens({ grant_type: "refresh_token", refresh_token: session.rt }).then(fresh => fresh && { name: session.name, email: session.email, ...fresh, rt: fresh.rt || session.rt }),
    };
    renewal.session.catch(() => renewals.delete(id)); // could not reach the sign-in service: let the next request try
    renewals.set(id, renewal);
  }
  return renewal.session;
}
/** True when the token has under a minute left, so it could run out while Kith ATS is still reading it. */
const stale = session => session.atExp - Date.now() < MINUTES;

/** The path to open after sign-in. Only a path on this app: never another site, never an /api address. */
function returnPath(value) {
  const path = typeof value === "string" ? value : "";
  // One leading slash, then no backslash and nothing unprintable: "//other.site" and "/\other.site" are other sites.
  const local = /^\/(?![/\\])[^\\\u0000-\u001f\u007f]*$/;
  if (path.length > 2000 || !local.test(path) || !URL.canParse(path, "http://app.invalid")) return "/";
  const url = new URL(path, "http://app.invalid");
  const tidy = url.pathname + url.search + url.hash; // "/..//other.site" has become "//other.site" by now: check again
  return url.origin === "http://app.invalid" && local.test(tidy) && !url.pathname.startsWith("/api/") ? tidy : "/";
}

/** This app's own origin, as the person's browser sees it. */
function appOrigin(req) {
  if (APP_URL) return APP_URL;
  // No APP_URL: fine on your own computer. On a host, set it, so this never depends on a header.
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!/^(?:[a-z0-9.-]+|\[[0-9a-f:]+\])(?::\d{1,5})?$/i.test(host)) throw new Error("the request named no usable host: set APP_URL");
  return `${https(req) ? "https" : "http"}://${host}`;
}

/** GET /api/auth/login?return=/jobs/abc : leaves for the sign-in service. */
async function oauthLogin(req, res) {
  try {
    const { authorization_endpoint } = await discovery();
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(48).toString("base64url"); // PKCE: only its hash leaves now, and the code is useless without it
    const callback = `${appOrigin(req)}/api/auth/callback`;
    const to = new URL(authorization_endpoint);
    for (const [name, value] of Object.entries({
      response_type: "code",
      client_id: OAUTH_CLIENT_ID,
      redirect_uri: callback,
      scope: OAUTH_SCOPES,
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      resource: AUDIENCE,
    })) to.searchParams.set(name, value);
    const back = returnPath(new URL(req.url, "http://localhost").searchParams.get("return"));
    redirect(res, to.href, seal(req, SIGN_IN, { state, verifier, callback, back }, 600));
  } catch (error) {
    console.error(`Sign-in could not start: ${error.message}`);
    redirect(res, "/?signin=failed");
  }
}

/** GET /api/auth/callback?code=…&state=… : back from the sign-in service. */
async function oauthCallback(req, res) {
  const params = new URL(req.url, "http://localhost").searchParams;
  const started = unseal(req, SIGN_IN);
  // The state must be the one this browser was sent away with. Without that, a link on
  // another site could finish a sign-in the person never began. Nothing else is read first.
  if (!started || !same(params.get("state") ?? "", started.state)) {
    console.error("Sign-in failed: the answer did not match a sign-in this browser started.");
    return redirect(res, "/?signin=failed");
  }
  const done = unset(req, SIGN_IN); // one use
  try {
    const code = params.get("code");
    if (!code) throw new Error(`the sign-in service sent no code (${/^[\w.-]{1,60}$/.test(params.get("error")) ? params.get("error") : "no reason given"})`);
    const granted = await tokens({ grant_type: "authorization_code", code, redirect_uri: started.callback, code_verifier: started.verifier });
    if (!granted) throw new Error("the code was refused");
    const person = await whoIs(granted.at);
    redirect(res, returnPath(started.back), [...done, ...sessionCookies(req, { ...granted, ...person })]);
  } catch (error) {
    // The reason goes to the log. The person sees the sign-in screen with one plain line.
    console.error(`Sign-in failed: ${error.message}`);
    redirect(res, "/?signin=failed", done);
  }
}

/** The person's name and email, from the sign-in service. */
async function whoIs(accessToken) {
  const { userinfo_endpoint } = await discovery();
  const response = await fetch(userinfo_endpoint, { headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(15_000) });
  const body = response.ok ? await response.json().catch(() => null) : null;
  if (!body || typeof body !== "object") throw new Error(`the sign-in service answered ${response.status} when asked who signed in`);
  const email = text(body.email, 200);
  const name = text(body.name, 200) || text(`${text(body.given_name, 100)} ${text(body.family_name, 100)}`, 200) || text(body.preferred_username, 200) || email || "Signed in";
  return { name, email };
}

/** GET /api/session in OAuth mode. Still answers 200 to anyone, and says nothing to someone with no session. */
async function oauthSession(req, res) {
  let session = sessionOf(req);
  let cookies = [];
  // The page asks this first, alone, before anything else. Renewing a nearly spent token
  // here means the requests that follow do not each try to renew it themselves.
  if (session && stale(session)) {
    try {
      session = await renew(session);
      cookies = session ? sessionCookies(req, session) : unset(req, SESSION);
    } catch (error) {
      console.error(`GET /api/session: ${error.message}`); // the sign-in service did not answer: say what the cookie says
    }
  }
  send(res, 200, {
    signedIn: !!session, mode: "oauth", needsPassword: false, hasKey: !!API_KEY,
    ...(session ? { user: { name: session.name, email: session.email }, kithAts: KITH_ATS, kithSourcing: KITH_SOURCING, kithLaunchpad: KITH_LAUNCHPAD } : {}),
  }, cookies.length ? { "set-cookie": cookies } : {});
}

/** POST /api/logout in OAuth mode. Removes the cookies, and asks the sign-in service to cancel the refresh token. */
async function oauthLogout(req, res) {
  const session = sessionOf(req);
  if (session?.rt) {
    try {
      const { revocation_endpoint } = await discovery();
      if (revocation_endpoint) await asClient(revocation_endpoint, { token: session.rt, token_type_hint: "refresh_token" }, 5_000);
    } catch { /* best effort: the person is signed out of this app either way */ }
  }
  send(res, 200, { signedIn: false }, { "set-cookie": [...unset(req, SESSION), ...unset(req, SIGN_IN)] });
}

// ─── 4. Kith ATS ────────────────────────────────────────────────────────────
// Calls that hand out a new key or sign-in. The page never needs one, and a
// key that reached the browser would undo the point of this server. In force
// in both modes.
const NEVER = /\b(createApiKey|approveCliLogin)\b/;

/** One request to Kith ATS, as `who`: this app's key, or a signed-in person's token. Never both. */
async function kith(query, variables, who = { "x-api-key": API_KEY }) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", ...who },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000),
  });
  let body = null;
  try { body = await response.json(); } catch { /* not JSON: handled by the caller */ }
  // How long Kith ATS says to wait, when it says (with a 429). Five seconds when it gives no number, two minutes at most.
  const seconds = Number(response.headers.get("retry-after"));
  return { status: response.status, body, wait: seconds >= 1 ? Math.min(Math.ceil(seconds), 120) : 5 };
}

/**
 * Kith ATS allows each person, and each app, so many requests a minute. Past
 * that it runs nothing and answers 429 with how long to wait. The page is
 * told the same way, with `retry-after`, and its one request function
 * (`post` in src/api.ts) holds every request until then and sends this one
 * again. Waiting here instead would hold a server open for up to a minute.
 */
const slowDown = (res, answer, headers = {}) =>
  fail(res, 429, "APP_SLOW_DOWN", "This app has asked Kith ATS for a lot in the last minute, and is being held back. Wait a minute and try again.", { ...headers, "retry-after": String(answer.wait) });

async function graphql(req, res) {
  const session = OAUTH ? sessionOf(req) : null;
  if (OAUTH ? !session : !signedIn(req)) return fail(res, 401, "APP_SIGNED_OUT", "Sign in first.", OAUTH ? { "set-cookie": unset(req, SESSION) } : {});
  if (!OAUTH && !API_KEY) return fail(res, 503, "APP_NO_KEY", "This app has no Kith ATS key yet.");
  const { query, variables } = await readJson(req);
  if (typeof query !== "string") return fail(res, 400, "APP_BAD_REQUEST", "Send { query, variables }.");
  if (NEVER.test(query)) return fail(res, 403, "APP_NOT_ALLOWED", "This app does not make keys or sign-in links.");
  if (OAUTH) return graphqlAs(session, req, res, query, variables);
  const answer = await kith(query, variables);
  if (answer.status === 401 || answer.status === 403) {
    return fail(res, 502, "APP_KEY_REFUSED", "Kith ATS did not accept this app's key. It may have been deleted: make a new one and set KITH_ATS_API_KEY again.");
  }
  if (answer.status === 429) return slowDown(res, answer);
  if (!answer.body) return fail(res, 502, "APP_UPSTREAM", `Kith ATS answered ${answer.status} with something this app could not read.`);
  send(res, answer.status, answer.body);
}

/** OAuth mode: the request goes to Kith ATS as the signed-in person, with their token and no key. */
async function graphqlAs(session, req, res, query, variables) {
  let cookies = []; // a renewed session to send back with the answer
  const renewed = async () => {
    session = await renew(session);
    if (session) cookies = sessionCookies(req, session);
    return session;
  };
  const headers = () => (cookies.length ? { "set-cookie": cookies } : {});
  const signedOut = () => fail(res, 401, "APP_SIGNED_OUT", "You have been signed out. Sign in again.", { "set-cookie": unset(req, SESSION) });
  const asPerson = () => kith(query, variables, { authorization: `Bearer ${session.at}` });

  try {
    if (stale(session) && !(await renewed())) return signedOut();
    let answer = await asPerson();
    if (answer.status === 401) {
      // Kith ATS no longer takes the token. Renew it once and ask once more.
      if (!(await renewed())) return signedOut();
      answer = await asPerson();
      if (answer.status === 401) return signedOut();
    }
    // Signed in with Kith, but not a member of the workspace this app is for. The session is kept: an invite fixes it.
    if (answer.status === 403) return fail(res, 403, "APP_NOT_A_MEMBER", "You're signed in, but you're not in this workspace. Ask an admin to invite you.", headers());
    if (answer.status === 429) return slowDown(res, answer, headers());
    if (!answer.body) return fail(res, 502, "APP_UPSTREAM", `Kith ATS answered ${answer.status} with something this app could not read.`, headers());
    send(res, answer.status, answer.body, headers());
  } catch (error) {
    // Kith ATS or the sign-in service could not be reached. A session renewed on the way still goes
    // back to the browser: its refresh token has replaced the one in the cookie the browser holds.
    console.error(`POST /api/graphql: ${error.message}`);
    fail(res, 502, "APP_UPSTREAM", "Something went wrong reaching Kith ATS. Try again in a moment.", headers());
  }
}

// ─── 4b. Files ──────────────────────────────────────────────────────────────
// POST /api/upload?purpose=…&filename=…&ownerId=… with the file as the request's
// body and its type as `content-type`. A page cannot send a file to storage
// itself (the page rules let it talk to this app only), so this route does it:
// it asks Kith ATS, as the signed-in person, where the file goes
// (`createUploadUrl`), sends the bytes there, and answers the file's key. The
// page then names that key in the call the file is for (`attachCandidateDocument`,
// `addCandidateFromCv`, `addJobDocument`), through POST /api/graphql as usual.
//
// The rules that keep it from becoming a way to send anything anywhere:
//   - signed-in people only, from this app's own pages, exactly as POST /api/graphql
//   - the address the bytes go to comes from Kith ATS and nowhere else: never from the request
//   - nothing but that one PUT is sent, with no cookie, key or token on it
//   - the purposes, the file types and the size are fixed below
// There is no route that reads a file back: a document is opened from the link
// Kith ATS gives for it (`cvUrl`, `downloadUrl`), in a new tab.
const UPLOAD_PURPOSES = ["CANDIDATE_DOCUMENT", "CV", "JOB_DOCUMENT"];
// The images and CSV are for a brief dropped on the jobs screen (screenshots of a spec, call notes), which Kith reads itself.
const UPLOAD_TYPES = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/markdown", "text/plain", "text/html", "text/csv", "image/png", "image/jpeg", "image/webp"];
const UPLOAD_LIMIT = 15_000_000; // bytes. A host may allow less: Vercel stops a request at 4.5 MB.
const CREATE_UPLOAD_URL = `mutation AppUpload($input: CreateUploadUrlInput!) { createUploadUrl(input: $input) { key uploadUrl } }`;

/** The bytes a request carries, or null when there are more than `limit`. */
async function readBytes(req, limit) {
  if (Buffer.isBuffer(req.body)) return req.body.length <= limit ? req.body : null; // a Vercel Function may have read it already
  if (typeof req.body === "string") return Buffer.byteLength(req.body) <= limit ? Buffer.from(req.body) : null;
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function upload(req, res) {
  let session = OAUTH ? sessionOf(req) : null;
  if (OAUTH ? !session : !signedIn(req)) return fail(res, 401, "APP_SIGNED_OUT", "Sign in first.", OAUTH ? { "set-cookie": unset(req, SESSION) } : {});
  if (!OAUTH && !API_KEY) return fail(res, 503, "APP_NO_KEY", "This app has no Kith ATS key yet.");
  const asked = new URL(req.url, "http://localhost").searchParams;
  const purpose = asked.get("purpose");
  const filename = text(asked.get("filename"), 300);
  const ownerId = text(asked.get("ownerId"), 120);
  const mimeType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
  if (!UPLOAD_PURPOSES.includes(purpose) || !filename || /[\u0000-\u001f\/\\]/.test(filename)) return fail(res, 400, "APP_BAD_REQUEST", "Say what the file is for and what it is called.");
  if (!UPLOAD_TYPES.includes(mimeType)) return fail(res, 415, "APP_FILE_TYPE", "That kind of file can't be uploaded. Use a PDF, a Word document (DOCX), Markdown, plain text, HTML, CSV or a PNG, JPEG or WebP image.");
  if (Number(req.headers["content-length"]) > UPLOAD_LIMIT) return fail(res, 413, "APP_FILE_TOO_LARGE", "That file is too large. 15 MB at most.");
  const bytes = await readBytes(req, UPLOAD_LIMIT);
  if (!bytes) return fail(res, 413, "APP_FILE_TOO_LARGE", "That file is too large. 15 MB at most.");
  if (!bytes.length) return fail(res, 400, "APP_BAD_REQUEST", "The file is empty.");

  let cookies = []; // a renewed session to send back with the answer
  const headers = () => (cookies.length ? { "set-cookie": cookies } : {});
  if (OAUTH && stale(session)) {
    session = await renew(session);
    if (!session) return fail(res, 401, "APP_SIGNED_OUT", "You have been signed out. Sign in again.", { "set-cookie": unset(req, SESSION) });
    cookies = sessionCookies(req, session);
  }
  const answer = await kith(CREATE_UPLOAD_URL, { input: { purpose, filename, mimeType, ...(ownerId ? { ownerId } : {}) } }, OAUTH ? { authorization: `Bearer ${session.at}` } : undefined);
  if (answer.status === 401) return OAUTH ? fail(res, 401, "APP_SIGNED_OUT", "You have been signed out. Sign in again.", { "set-cookie": unset(req, SESSION) }) : fail(res, 502, "APP_KEY_REFUSED", "Kith ATS did not accept this app's key.");
  if (answer.status === 403) return fail(res, 403, OAUTH ? "APP_NOT_A_MEMBER" : "APP_KEY_REFUSED", OAUTH ? "You're signed in, but you're not in this workspace. Ask an admin to invite you." : "Kith ATS did not accept this app's key.", headers());
  if (answer.status === 429) return slowDown(res, answer, headers());
  const made = answer.body?.data?.createUploadUrl;
  if (!made?.key || !trusted(made.uploadUrl)) {
    const refusal = answer.body?.errors?.[0];
    return fail(res, 502, "APP_UPLOAD_REFUSED", refusal?.extensions?.code === "NOT_CONFIGURED" ? "Kith ATS has no file storage set up." : refusal?.message || "Kith ATS did not say where to put the file.", headers());
  }
  // The one request this route makes on the file's behalf: the bytes, their type, and nothing that says who sent them.
  const stored = await fetch(made.uploadUrl, { method: "PUT", headers: { "content-type": mimeType }, body: bytes, redirect: "error", signal: AbortSignal.timeout(60_000) });
  if (!stored.ok) return fail(res, 502, "APP_UPLOAD_FAILED", `The file did not reach storage (HTTP ${stored.status}). Try again.`, headers());
  send(res, 200, { key: made.key, filename, mimeType }, headers());
}

/** For this file's own calls, which have no signed-in person: made with the key. The data, or an error. */
async function ask(query, variables) {
  const { status, body } = await kith(query, variables);
  if (!body?.data || body.errors?.length) throw new Error(body?.errors?.[0]?.message || `Kith ATS answered ${status}.`);
  return body.data;
}

// ─── 4c. Starter updates ────────────────────────────────────────────────────
// This app was made from the Kith ATS starter, a public repository that keeps
// changing. starter.json (at the top of the project) says which release of it
// this app is up to date with, and the starter's own releases.json lists every
// release. POST /api/starter answers the releases this app has not had, which
// the app shows as a thin notice with a prompt for Claude Code
// (src/StarterUpdate.tsx). It is read here because a page may talk to this
// server only (the page rules, below).
//
// Nothing about this app is sent: it is a plain GET of a public file, at most
// once an hour, whoever asks. Whatever goes wrong (no starter.json, the file
// can't be reached or read), the answer is "nothing new", never an error.
const STARTER_RELEASES = (address => (trusted(address) ? address : ""))((process.env.STARTER_RELEASES_URL || "").trim() || "https://raw.githubusercontent.com/kith-contact/ats-starter/main/releases.json");
const RELEASE_VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
/** 1 when release `a` is newer than `b`, -1 when older, 0 when the same. */
const compareVersions = (a, b) => {
  const [x, y] = [a, b].map(version => version.split(".").map(Number));
  return Math.sign(x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
};
/** The release in starter.json, or null for an app with none (one made before releases, or a file that doesn't read). */
const STARTER_VERSION = (() => {
  try {
    const { version } = JSON.parse(readFileSync(new URL("./starter.json", import.meta.url), "utf8"));
    return typeof version === "string" && RELEASE_VERSION.test(version) ? version : null;
  } catch {
    return null;
  }
})();

const short = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
/** releases.json as this app shows it: each release that reads as one, newest first. Anything else in the file is left out. */
export function readReleases(file) {
  const list = Array.isArray(file?.releases) ? file.releases.slice(0, 200) : [];
  return list
    .filter(release => release && typeof release.version === "string" && RELEASE_VERSION.test(release.version))
    .map(release => ({
      version: release.version,
      date: /^\d{4}-\d{2}-\d{2}$/.test(release.date) ? release.date : null,
      title: short(release.title, 120),
      changes: (Array.isArray(release.changes) ? release.changes : []).map(change => short(change, 240)).filter(Boolean).slice(0, 8),
    }))
    .sort((a, b) => compareVersions(b.version, a.version));
}

let starterRead = { at: 0, releases: [] };
/** The starter's releases, read at most once an hour (a failed read is tried again after five minutes). */
async function starterReleases() {
  if (Date.now() < starterRead.at) return starterRead.releases;
  try {
    const response = await fetch(STARTER_RELEASES, { signal: AbortSignal.timeout(5000), headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    const text = await response.text();
    if (text.length > 200_000) throw new Error("is too large");
    starterRead = { at: Date.now() + 60 * MINUTES, releases: readReleases(JSON.parse(text)) };
  } catch (error) {
    console.error(`The starter's releases could not be read: ${error.message}`);
    starterRead = { at: Date.now() + 5 * MINUTES, releases: starterRead.releases };
  }
  return starterRead.releases;
}

/** POST /api/starter: this app's release, and the newer ones (newest first, twenty at most). */
async function starterUpdates(res) {
  if (!STARTER_VERSION || !STARTER_RELEASES) return send(res, 200, { version: STARTER_VERSION, latest: null, releases: [] });
  const releases = (await starterReleases()).filter(release => compareVersions(release.version, STARTER_VERSION) > 0).slice(0, 20);
  send(res, 200, { version: STARTER_VERSION, latest: releases[0]?.version ?? null, releases });
}

// ─── 5. PUBLIC ROUTES ───────────────────────────────────────────────────────
// Everything else needs a signed-in person (the password, or Sign in with Kith).
// A route in this section is open to the whole internet, and the key behind it
// can read and change every record, so:
//   · each route does ONE narrow thing, and builds its own query (never pass on a query a stranger sent)
//   · check and trim every field; give every route a limit per address and in total
//   · answer with as little as you can (never a list, never another person's details)
// Off unless PUBLIC_APPLY=1.
//
// A public route has no signed-in person, so it has no token to act with: it
// needs the key. In OAuth mode there is normally no key, and these routes
// answer 404 until KITH_ATS_API_KEY is set as well. Never lend a public route
// a signed-in person's token.
//
// POST /api/public/apply   { jobId, name, email, linkedinUrl?, website }
//   Adds one person to one open job as newly applied. `website` is a bot trap:
//   put it in the form as a field people cannot see (hidden with CSS,
//   tabindex -1, autocomplete off). A person leaves it empty; a bot fills it in.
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
  const open = PUBLIC_APPLY && (!OAUTH || !!API_KEY);
  if (open && req.method === "POST" && path === "/api/public/apply") return apply(req, res);
  // Add another public route here, and nowhere else.
  fail(res, 404, "APP_NOT_FOUND", "Not found.");
}

// ─── 6. Pages ───────────────────────────────────────────────────────────────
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
  // No Origin is not a browser page: curl, a script. Key mode lets it try (it still needs the password's cookie).
  // In OAuth mode only a browser holds a session, and a browser names its origin on every POST, so it is refused.
  if (!origin) return !OAUTH;
  const host = URL.canParse(origin) ? new URL(origin).host : "";
  return host === req.headers.host || host === req.headers["x-forwarded-host"] || (!!APP_URL && origin === APP_URL);
}

export async function handleRequest(req, res) {
  let path = "/";
  try {
    path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (OAUTH && oauthMissing.length) return fail(res, 503, "APP_SIGN_IN_NOT_SET_UP", `Sign in with Kith is switched on but not finished. Set ${oauthMissing.join(", ")} in the host's settings and redeploy.`);
    if (!OAUTH && !passwordReady) return fail(res, 503, "APP_PASSWORD_REQUIRED", "Set APP_PASSWORD to at least 10 characters in the host's settings and redeploy.");
    if (!path.startsWith("/api/")) return await page(req, res, path);

    if (req.method === "GET" && path === "/api/session") {
      if (OAUTH) return await oauthSession(req, res);
      return send(res, 200, { signedIn: signedIn(req), mode: "key", needsPassword: !NO_PASSWORD, hasKey: !!API_KEY, ...(signedIn(req) ? { kithAts: KITH_ATS, kithSourcing: KITH_SOURCING } : {}) });
    }
    // The two addresses a person's browser is sent to, and sent back to, when they sign in with Kith.
    // They are plain links, so they arrive as GETs with no Origin. These two, and no others.
    if (OAUTH && req.method === "GET" && path === "/api/auth/login") return await oauthLogin(req, res);
    if (OAUTH && req.method === "GET" && path === "/api/auth/callback") return await oauthCallback(req, res);
    // A file, sent by one of this app's own pages as the request's body (see "Files" above). Not JSON, so it is routed before the rule below.
    if (req.method === "POST" && path === "/api/upload") return ownPage(req) ? await upload(req, res) : fail(res, 403, "APP_NOT_ALLOWED", "Only this app's own pages can do that.");
    // Everything else is a JSON POST from this app's own pages, which a page on another site cannot send.
    if (req.method !== "POST" || !String(req.headers["content-type"]).startsWith("application/json") || !ownPage(req)) {
      return fail(res, 403, "APP_NOT_ALLOWED", "Only this app's own pages can do that.");
    }
    if (path === "/api/login" && !OAUTH) return await login(req, res);
    if (path === "/api/logout") return OAUTH ? await oauthLogout(req, res) : send(res, 200, { signedIn: false }, { "set-cookie": sessionCookie(req, 0) });
    if (path === "/api/graphql") return await graphql(req, res);
    if (path === "/api/starter") return await starterUpdates(res);
    if (path.startsWith("/api/public/")) return await publicRoute(req, res, path);
    fail(res, 404, "APP_NOT_FOUND", "Not found.");
  } catch (error) {
    console.error(`${req.method} ${path}: ${error.message}`);
    if (!res.headersSent) fail(res, 502, "APP_UPSTREAM", "Something went wrong reaching Kith ATS. Try again in a moment.");
    else res.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (OAUTH && oauthMissing.length) {
    console.error(`Sign in with Kith is switched on (KITH_OAUTH_CLIENT_ID is set) but not finished. Set ${oauthMissing.join(", ")} in .env or your host's settings.`);
    process.exit(1);
  }
  if (!OAUTH && !passwordReady) {
    console.error("Set APP_PASSWORD to at least 10 characters in .env or your host's settings. For loopback development only, you can set ALLOW_NO_PASSWORD=1.");
    process.exit(1);
  }
  const host = NO_PASSWORD ? "127.0.0.1" : process.env.HOST || "0.0.0.0";
  createServer(handleRequest).listen(PORT, host, () => {
    console.log(process.env.BEHIND_VITE ? `The app's server is ready on port ${PORT}. Open the address Vite prints.` : `${CONFIG.brand.name} is running at http://localhost:${PORT}`);
    if (OAUTH) console.log(`People sign in with Kith.${APP_URL ? "" : " APP_URL is not set: fine on your own computer, but set it on a host."}`);
    else if (!API_KEY) console.log("Open the app for instructions on getting a Kith ATS key.");
  });
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
}
