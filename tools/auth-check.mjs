// Tries sign-in from end to end with nothing real: a pretend sign-in service
// and a pretend Kith ATS on this computer, and server.mjs started against
// them. No browser, no packages, no account. It changes nothing anywhere.
//
//   pnpm check:auth        (or: node tools/auth-check.mjs)
//
// It signs in the way a browser would (following each redirect by hand and
// keeping its own cookie jar), then checks what server.mjs promises in both
// modes. It ends with "passed" or a list of what failed, and exits 1 on any
// failure. Run it after any change to server.mjs.
//
// The two pretend services are exported, so another script can start them and
// open the app against them (see fakeIssuer and fakeAts below).
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { DEFAULT_CONFIG, checkConfig, loadConfig } from "../config.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const random = (prefix, bytes = 24) => prefix + randomBytes(bytes).toString("base64url");

/** Starts a server on a free port of this computer. */
async function listen(handler) {
  const server = createServer((req, res) => handler(req, res).catch(error => { res.writeHead(500).end(String(error)); }));
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(done => { server.closeAllConnections(); server.close(done); }) };
}
const bodyOf = async req => { let text = ""; for await (const chunk of req) text += chunk; return text; };
const json = (res, status, body) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };

// ─── THE PRETEND SIGN-IN SERVICE ────────────────────────────────────────────
// An OpenID Connect issuer, as strict as a real one where it matters: the
// client's secret, the exact redirect address, PKCE, a code that works once,
// and refresh tokens that rotate (a spent one is refused). `authorize` signs
// `person` in at once, with no screen.
export async function fakeIssuer({ clientId, clientSecret, redirectUris }) {
  const issuer = {
    person: { sub: "user_1", name: "Ada Lovelace", email: "ada@example.com" },
    next: { expiresIn: 3600, padding: 0 }, // for the next tokens issued: seconds to live, and extra length for the access token
    refuseRefresh: false,
    authorizations: [], // what each sign-in asked for
    tokenCalls: [], // { grant, refreshToken, secretIn }
    revoked: [],
    accessTokens: new Set(),
    refreshTokens: new Set(), // the ones not yet spent
    codes: new Map(),
  };
  const client = req => { // the client id and secret, from the header or the form
    const [, basic] = /^Basic (.+)$/.exec(req.headers.authorization || "") || [];
    if (!basic) return null;
    const [id, secret] = Buffer.from(basic, "base64").toString().split(":").map(decodeURIComponent);
    return { id, secret, secretIn: "header" };
  };
  const issue = () => {
    const tokens = { access_token: random("at_") + "x".repeat(issuer.next.padding), refresh_token: random("rt_"), token_type: "Bearer", expires_in: issuer.next.expiresIn };
    issuer.accessTokens.add(tokens.access_token);
    issuer.refreshTokens.add(tokens.refresh_token);
    return tokens;
  };
  const server = await listen(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/.well-known/openid-configuration") {
      return json(res, 200, {
        issuer: server.url,
        authorization_endpoint: `${server.url}/oauth/authorize`,
        token_endpoint: `${server.url}/oauth/token`,
        userinfo_endpoint: `${server.url}/oauth/userinfo`,
        revocation_endpoint: `${server.url}/oauth/token/revoke`,
        token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post"],
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url.pathname === "/oauth/authorize") {
      const asked = Object.fromEntries(url.searchParams);
      issuer.authorizations.push(asked);
      if (asked.response_type !== "code" || asked.client_id !== clientId || !redirectUris.includes(asked.redirect_uri) || asked.code_challenge_method !== "S256" || !asked.code_challenge || !asked.state) {
        return json(res, 400, { error: "invalid_request" });
      }
      const code = random("code_");
      issuer.codes.set(code, { challenge: asked.code_challenge, redirectUri: asked.redirect_uri });
      const back = new URL(asked.redirect_uri);
      back.searchParams.set("code", code);
      back.searchParams.set("state", asked.state);
      res.writeHead(302, { location: back.href });
      return res.end();
    }
    if (url.pathname === "/oauth/userinfo") {
      const [, token] = /^Bearer (.+)$/.exec(req.headers.authorization || "") || [];
      return issuer.accessTokens.has(token) ? json(res, 200, issuer.person) : json(res, 401, { error: "invalid_token" });
    }
    if (req.method !== "POST") return json(res, 404, { error: "not_found" });
    const form = Object.fromEntries(new URLSearchParams(await bodyOf(req)));
    const who = client(req) || { id: form.client_id, secret: form.client_secret, secretIn: "form" };
    if (who.id !== clientId || who.secret !== clientSecret) return json(res, 401, { error: "invalid_client" });
    if (url.pathname === "/oauth/token/revoke") {
      issuer.revoked.push(form.token);
      issuer.refreshTokens.delete(form.token);
      return json(res, 200, {});
    }
    if (url.pathname !== "/oauth/token") return json(res, 404, { error: "not_found" });
    issuer.tokenCalls.push({ grant: form.grant_type, refreshToken: form.refresh_token, secretIn: who.secretIn });
    if (form.grant_type === "authorization_code") {
      const code = issuer.codes.get(form.code);
      issuer.codes.delete(form.code); // one use
      const challenge = createHash("sha256").update(form.code_verifier || "").digest("base64url");
      if (!code || code.redirectUri !== form.redirect_uri || code.challenge !== challenge) return json(res, 400, { error: "invalid_grant" });
      return json(res, 200, issue());
    }
    if (form.grant_type === "refresh_token") {
      await sleep(60); // long enough for requests sent together to overlap
      if (issuer.refuseRefresh || !issuer.refreshTokens.delete(form.refresh_token)) return json(res, 400, { error: "invalid_grant" });
      return json(res, 200, issue());
    }
    json(res, 400, { error: "unsupported_grant_type" });
  });
  return Object.assign(issuer, server);
}

// ─── THE PRETEND KITH ATS ───────────────────────────────────────────────────
// Takes a GraphQL POST with a token the pretend sign-in service issued, or
// with `apiKey`. `status` forces an answer (403: not a member; 429: over its
// limit, with `wait` as the seconds it says to wait). `rejected`
// holds tokens it no longer takes. `answer` is what a good request gets back.
//
// It also stands in for file storage: a `createUploadUrl` call is answered with
// an address on this same server, and a PUT there is kept in `stored`, with
// the headers it came with, so a check can see exactly what the app sent.
export async function fakeAts({ issuer, apiKey = "" }) {
  const ats = {
    calls: [], status: null, wait: 42, rejected: new Set(), stored: [],
    answer: (query, variables) => (query.includes("createUploadUrl")
      ? { data: { createUploadUrl: { key: `uploads/${variables.input.filename}`, uploadUrl: `${ats.url}/storage/${encodeURIComponent(variables.input.filename)}?signed=1` } } }
      : { data: { viewer: { workspace: { name: "Pretend Workspace" } } } }),
  };
  const server = await listen(async (req, res) => {
    if (req.method === "PUT") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      ats.stored.push({ path: req.url, headers: req.headers, bytes: Buffer.concat(chunks) });
      return json(res, 200, {});
    }
    const { query, variables } = JSON.parse((await bodyOf(req)) || "{}");
    const [, token] = /^Bearer (.+)$/.exec(req.headers.authorization || "") || [];
    ats.calls.push({ token, apiKey: req.headers["x-api-key"], query, variables });
    // Over its limit, Kith ATS answers like this: how long to wait in `Retry-After`, and a body that is not GraphQL's.
    if (ats.status === 429) { res.writeHead(429, { "content-type": "application/json", "retry-after": String(ats.wait) }); return res.end(JSON.stringify({ error: `Too many requests. Try again in ${ats.wait} seconds.`, code: "RATE_LIMITED" })); }
    if (ats.status) return json(res, ats.status, { error: `Forced ${ats.status}` });
    const known = token ? issuer?.accessTokens.has(token) && !ats.rejected.has(token) : !!apiKey && req.headers["x-api-key"] === apiKey;
    if (!known) return json(res, 401, { error: "Invalid API key" });
    json(res, 200, ats.answer(query, variables));
  });
  return Object.assign(ats, server, { endpoint: `${server.url}/api/graphql` });
}

// ─── THE APP ────────────────────────────────────────────────────────────────
/** A free port, for a copy of server.mjs. */
export async function freePort() {
  const probe = await listen(async () => {});
  await probe.close();
  return Number(new URL(probe.url).port);
}

// Every setting server.mjs reads, emptied, so nothing from a .env file or this shell leaks into a run.
const NO_SETTINGS = Object.fromEntries(["KITH_OAUTH_CLIENT_ID", "KITH_OAUTH_CLIENT_SECRET", "KITH_OAUTH_ISSUER", "KITH_OAUTH_SCOPES", "SESSION_SECRET", "APP_URL", "KITH_ATS_AUDIENCE", "KITH_ATS_API_KEY", "KITH_ATS_ENDPOINT", "KITH_SOURCING_URL", "KITH_LAUNCHPAD_URL", "APP_PASSWORD", "ALLOW_NO_PASSWORD", "PUBLIC_APPLY", "VERCEL", "BEHIND_VITE"].map(name => [name, ""]));

/** Starts server.mjs with `settings`. Resolves once it answers, or with `exited` set if it stopped instead. */
export async function startApp(settings) {
  const port = settings.PORT || (await freePort());
  const child = spawn(process.execPath, [join(ROOT, "server.mjs")], { env: { PATH: process.env.PATH, ...NO_SETTINGS, ...settings, PORT: String(port), HOST: "127.0.0.1" }, stdio: ["ignore", "pipe", "pipe"] });
  const app = { url: `http://127.0.0.1:${port}`, log: "", exited: null, stop: () => new Promise(done => { if (app.exited !== null) return done(); child.once("exit", done); child.kill(); }) };
  for (const stream of [child.stdout, child.stderr]) stream.on("data", chunk => { app.log += chunk; });
  child.on("exit", code => { app.exited = code ?? 0; });
  for (let i = 0; i < 100 && app.exited === null; i++) {
    try { if ((await fetch(`${app.url}/api/session`)).status) return app; } catch { /* not up yet */ }
    await sleep(100);
  }
  return app;
}

/** A browser's cookie jar, kept by hand: it sends back what it was given and drops what was removed. */
class Jar {
  cookies = new Map();
  lines = []; // every Set-Cookie line seen, for checking their flags
  take(response) {
    for (const line of response.headers.getSetCookie()) {
      this.lines.push(line);
      const [pair, ...flags] = line.split(";").map(part => part.trim());
      const name = pair.slice(0, pair.indexOf("="));
      const value = pair.slice(pair.indexOf("=") + 1);
      if (!value || flags.some(flag => /^max-age=0$/i.test(flag))) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  header() { return [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "); }
  copy() { const jar = new Jar(); jar.cookies = new Map(this.cookies); return jar; }
  /** The Set-Cookie lines for `name`, newest last. */
  linesFor(name) { return this.lines.filter(line => line.startsWith(`${name}=`)); }
}

/** One request to the app, as a page of the app would send it. Redirects are returned, not followed. */
async function call(app, jar, path, { method = "GET", body, headers = {}, origin = app.url } = {}) {
  const response = await fetch(app.url + path, {
    method,
    redirect: "manual",
    headers: { ...(jar?.header() ? { cookie: jar.header() } : {}), ...(method === "POST" ? { "content-type": "application/json", ...(origin ? { origin } : {}) } : {}), ...headers },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  jar?.take(response);
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* a redirect or a page */ }
  return { status: response.status, location: response.headers.get("location"), wait: response.headers.get("retry-after"), data, text, code: data?.errors?.[0]?.extensions?.code };
}
const gql = (app, jar, query = "{ viewer { workspace { name } } }", options) => call(app, jar, "/api/graphql", { method: "POST", body: { query }, ...options });

/** A file sent to POST /api/upload, as a page of the app would send it: the bytes as the body, their type as the content type. */
async function upload(app, jar, asked, { type = "application/pdf", bytes = Buffer.from("%PDF-1.4 a pretend CV"), origin = app.url } = {}) {
  const response = await fetch(`${app.url}/api/upload?${asked}`, { method: "POST", headers: { ...(jar?.header() ? { cookie: jar.header() } : {}), "content-type": type, ...(origin ? { origin } : {}) }, body: bytes });
  jar?.take(response);
  const data = await response.json().catch(() => null);
  return { status: response.status, data, code: data?.errors?.[0]?.extensions?.code };
}

/** Signs in as a browser would: to the app, to the sign-in service, and back. Returns each step. */
async function signIn(app, jar, { returnTo, headers } = {}) {
  const start = await call(app, jar, `/api/auth/login${returnTo === undefined ? "" : `?return=${encodeURIComponent(returnTo)}`}`, { headers });
  const approved = await fetch(start.location, { redirect: "manual" });
  const back = new URL(approved.headers.get("location"));
  const finish = await call(app, jar, back.pathname + back.search, { headers });
  return { start, asked: Object.fromEntries(new URL(start.location).searchParams), back, finish };
}

// ─── THE CHECKS ─────────────────────────────────────────────────────────────
const failures = [];
function check(what, passed, detail = "") {
  console.log(`${passed ? "  ok  " : "  FAIL"}  ${what}${passed || !detail ? "" : `\n          ${detail}`}`);
  if (!passed) failures.push(what);
}
const section = title => console.log(`\n${title}`);
const flags = line => line.split(";").slice(1).map(part => part.trim().toLowerCase());

async function run() {
  const clientId = "client_test";
  const clientSecret = random("secret_");
  const sessionSecret = random("", 32);
  const portA = await freePort();
  const appUrl = `http://127.0.0.1:${portA}`;
  const issuer = await fakeIssuer({ clientId, clientSecret, redirectUris: [`${appUrl}/api/auth/callback`, "https://acme.example/api/auth/callback"] });
  const ats = await fakeAts({ issuer, apiKey: "kith_test_key" });
  const oauth = { KITH_OAUTH_CLIENT_ID: clientId, KITH_OAUTH_CLIENT_SECRET: clientSecret, KITH_OAUTH_ISSUER: issuer.url, SESSION_SECRET: sessionSecret, KITH_ATS_ENDPOINT: ats.endpoint };
  const apps = [];
  const start = async settings => { const app = await startApp(settings); apps.push(app); return app; };

  try {
    // ── OAuth mode ──
    // APP_PASSWORD is set on purpose: OAuth mode must ignore it. PUBLIC_APPLY is on with no key: it must stay shut.
    const app = await start({ ...oauth, PORT: portA, APP_URL: appUrl, APP_PASSWORD: "a password nobody should need", PUBLIC_APPLY: "1" });
    if (app.exited !== null) throw new Error(`server.mjs did not start in OAuth mode:\n${app.log}`);

    section("Signed out");
    const nobody = await call(app, null, "/api/session");
    check("GET /api/session answers 200 to anyone and says OAuth mode", nobody.status === 200 && nobody.data.signedIn === false && nobody.data.mode === "oauth" && !("user" in nobody.data), JSON.stringify(nobody.data));
    check("OAuth mode asks for no password", nobody.data.needsPassword === false && (await call(app, null, "/api/login", { method: "POST", body: { password: "a password nobody should need" } })).status === 404);
    const refused = await gql(app, new Jar());
    check("POST /api/graphql signed out is 401 APP_SIGNED_OUT", refused.status === 401 && refused.code === "APP_SIGNED_OUT" && ats.calls.length === 0, `${refused.status} ${refused.code}`);
    check("a POST with no Origin is refused in OAuth mode", (await gql(app, new Jar(), undefined, { origin: null })).code === "APP_NOT_ALLOWED");
    check("a POST from another site's page is refused", (await gql(app, new Jar(), undefined, { origin: "https://elsewhere.example" })).code === "APP_NOT_ALLOWED");
    check("a GET to any other /api address is still refused", (await call(app, null, "/api/graphql")).code === "APP_NOT_ALLOWED" && (await call(app, null, "/api/auth/other")).code === "APP_NOT_ALLOWED");
    check("the public apply route is shut in OAuth mode with no key", (await call(app, null, "/api/public/apply", { method: "POST", body: { jobId: "job_1", name: "A", email: "a@example.com" } })).status === 404);

    section("Signing in");
    const jar = new Jar();
    const login = await call(app, jar, "/api/auth/login?return=" + encodeURIComponent("/jobs/abc?tab=1"));
    const asked = Object.fromEntries(new URL(login.location || "http://none").searchParams);
    check("GET /api/auth/login redirects to the issuer's authorize endpoint", login.status === 302 && login.location.startsWith(`${issuer.url}/oauth/authorize?`), login.location);
    check("with a PKCE S256 challenge", asked.code_challenge_method === "S256" && /^[\w-]{43}$/.test(asked.code_challenge), asked.code_challenge);
    check("with an unguessable state", /^[\w-]{40,}$/.test(asked.state), asked.state);
    check("with `resource` set to the Kith ATS origin", asked.resource === new URL(ats.endpoint).origin, asked.resource);
    check("with the client id, the callback address and scope `openid profile email offline_access`", asked.response_type === "code" && asked.client_id === clientId && asked.redirect_uri === `${appUrl}/api/auth/callback` && asked.scope === "openid profile email offline_access", JSON.stringify(asked));
    const stateLine = jar.linesFor("ats_signin").at(-1) || "";
    check("the state cookie is short-lived, HttpOnly, SameSite=Lax, Path=/ and has no Domain", flags(stateLine).includes("httponly") && flags(stateLine).includes("samesite=lax") && flags(stateLine).includes("path=/") && flags(stateLine).includes("max-age=600") && !/domain/i.test(stateLine), stateLine);
    check("the state cookie does not show the state or the client secret", !stateLine.includes(asked.state) && !stateLine.includes(clientSecret));
    check("nothing in the redirect carries the client secret", !login.location.includes(clientSecret));

    const approved = await fetch(login.location, { redirect: "manual" });
    const back = new URL(approved.headers.get("location"));
    const tokenCallsBefore = issuer.tokenCalls.length;
    const wrongState = await call(app, jar.copy(), `/api/auth/callback?code=${back.searchParams.get("code")}&state=${"x".repeat(43)}`);
    check("a callback with the wrong state is refused, and the code is never spent", wrongState.status === 302 && wrongState.location === "/?signin=failed" && issuer.tokenCalls.length === tokenCallsBefore, `${wrongState.status} ${wrongState.location}`);
    const noCookie = new Jar();
    const strangerCallback = await call(app, noCookie, back.pathname + back.search);
    check("a callback in a browser that never started a sign-in is refused", strangerCallback.location === "/?signin=failed" && !noCookie.cookies.size && issuer.tokenCalls.length === tokenCallsBefore);
    check("a refused callback says nothing about why", !/state|code|token/i.test(wrongState.location + wrongState.text));

    const callback = await call(app, jar, back.pathname + back.search);
    check("a good callback redirects to the `return` path", callback.status === 302 && callback.location === "/jobs/abc?tab=1", `${callback.status} ${callback.location}`);
    const sessionLine = jar.linesFor("ats_session").at(-1) || "";
    check("and sets a session cookie that is HttpOnly, SameSite=Lax, Path=/", jar.cookies.has("ats_session") && flags(sessionLine).includes("httponly") && flags(sessionLine).includes("samesite=lax") && flags(sessionLine).includes("path=/"), sessionLine);
    check("with no Domain attribute", !!sessionLine && !/domain/i.test(sessionLine), sessionLine);
    check("and removes the state cookie", !jar.cookies.has("ats_signin"));
    const first = issuer.tokenCalls.at(-1);
    check("the code was exchanged once, with the client's secret and the PKCE verifier", issuer.tokenCalls.length === tokenCallsBefore + 1 && first.grant === "authorization_code" && issuer.accessTokens.size === 1);
    const [accessToken] = issuer.accessTokens;
    const [refreshToken] = issuer.refreshTokens;
    check("the session cookie is encrypted: no token can be read from it", !jar.header().includes(accessToken) && !jar.header().includes(refreshToken) && !Buffer.from((jar.cookies.get("ats_session") || "").split(".")[1] || "", "base64url").toString("latin1").includes("at_"));
    const replay = await call(app, jar.copy(), back.pathname + back.search);
    check("the same callback address does not work twice", replay.location === "/?signin=failed");

    section("Signed in");
    const me = await call(app, jar, "/api/session");
    check("GET /api/session reports the person's name and email", me.data.signedIn === true && me.data.mode === "oauth" && me.data.user?.name === "Ada Lovelace" && me.data.user?.email === "ada@example.com", JSON.stringify(me.data));
    check("and no token", !me.text.includes(accessToken) && !me.text.includes(refreshToken));
    check("and where Kith's launchpad is, for the way between Kith's apps, which a stranger is not told", me.data.kithLaunchpad === "https://deploy.kith.contact/" && !("kithLaunchpad" in nobody.data), `${me.data.kithLaunchpad} / ${JSON.stringify(nobody.data)}`);
    check("and where Kith ATS is (the API's address without its path), which a stranger is not told", me.data.kithAts === new URL(ats.endpoint).origin && !("kithAts" in nobody.data), `${me.data.kithAts} / ${JSON.stringify(nobody.data)}`);
    const answered = await gql(app, jar);
    check("a GraphQL call reaches Kith ATS with the person's bearer token", answered.status === 200 && answered.data.data.viewer.workspace.name === "Pretend Workspace" && ats.calls.at(-1).token === accessToken, `${answered.status} ${answered.text.slice(0, 200)}`);
    check("and without x-api-key", ats.calls.at(-1).apiKey === undefined, String(ats.calls.at(-1).apiKey));
    const atsCalls = ats.calls.length;
    const makeKey = await gql(app, jar, "mutation { createApiKey(input: { name: \"x\" }) { key } }");
    const cliLogin = await gql(app, jar, "mutation { approveCliLogin(code: \"x\") { ok } }");
    check("createApiKey and approveCliLogin are still refused, and never sent on", makeKey.status === 403 && makeKey.code === "APP_NOT_ALLOWED" && cliLogin.code === "APP_NOT_ALLOWED" && ats.calls.length === atsCalls);

    section("A token that runs out");
    const expiring = new Jar();
    issuer.next.expiresIn = 30; // under a minute: the app must renew it before using it
    await signIn(app, expiring);
    issuer.next.expiresIn = 3600;
    const firstRefreshToken = [...issuer.refreshTokens].at(-1);
    const staleAccessToken = [...issuer.accessTokens].at(-1);
    const before = expiring.copy(); // what a request sent a moment too early would still carry
    const refreshes = () => issuer.tokenCalls.filter(c => c.grant === "refresh_token");
    const together = await Promise.all([gql(app, expiring), gql(app, expiring), gql(app, expiring)]);
    check("three requests sent together with an expiring token all succeed", together.every(answer => answer.status === 200), together.map(answer => answer.status).join(" "));
    check("and the token was refreshed once, not three times", refreshes().length === 1, `${refreshes().length} refreshes`);
    check("with the refresh token from sign-in", refreshes()[0]?.refreshToken === firstRefreshToken);
    const renewedAccessToken = [...issuer.accessTokens].at(-1);
    const rotatedRefreshToken = [...issuer.refreshTokens].at(-1);
    check("Kith ATS was sent the new token, never the expiring one", ats.calls.slice(-3).every(c => c.token === renewedAccessToken) && renewedAccessToken !== staleAccessToken);
    check("the renewed session came back as a new cookie", expiring.cookies.get("ats_session") !== before.cookies.get("ats_session"));
    const late = await gql(app, before);
    check("a request still carrying the old cookie is served without spending the old refresh token again", late.status === 200 && refreshes().length === 1, `${late.status}, ${refreshes().length} refreshes`);
    ats.rejected.add(renewedAccessToken); // Kith ATS stops taking the token before its time is up
    const retried = await gql(app, expiring);
    check("an upstream 401 is answered by one refresh and one retry", retried.status === 200 && refreshes().length === 2, `${retried.status}, ${refreshes().length} refreshes`);
    check("and that refresh used the rotated refresh token, not the first one", refreshes()[1]?.refreshToken === rotatedRefreshToken && rotatedRefreshToken !== firstRefreshToken);
    check("the session report renews an expiring token too, so the page's first requests need not", await (async () => {
      const fresh = new Jar();
      issuer.next.expiresIn = 30;
      await signIn(app, fresh);
      issuer.next.expiresIn = 3600;
      const count = refreshes().length;
      const report = await call(app, fresh, "/api/session");
      const after = await gql(app, fresh);
      return report.data.signedIn && after.status === 200 && refreshes().length === count + 1;
    })());

    check("a renewed session still reaches the browser when Kith ATS then fails", await (async () => {
      const unlucky = new Jar();
      issuer.next.expiresIn = 30;
      await signIn(app, unlucky);
      issuer.next.expiresIn = 3600;
      const sealed = unlucky.cookies.get("ats_session");
      const count = refreshes().length;
      ats.status = 500;
      const broken = await gql(app, unlucky);
      ats.status = null;
      const after = await gql(app, unlucky);
      return broken.status === 500 && unlucky.cookies.get("ats_session") !== sealed && after.status === 200 && refreshes().length === count + 1;
    })());

    section("Kith ATS says no");
    ats.status = 403;
    const outsider = await gql(app, expiring);
    check("an upstream 403 surfaces as 403 APP_NOT_A_MEMBER", outsider.status === 403 && outsider.code === "APP_NOT_A_MEMBER", `${outsider.status} ${outsider.code}`);
    check("and the person stays signed in", (await call(app, expiring, "/api/session")).data.signedIn === true);
    ats.status = 429;
    const count429 = ats.calls.length;
    const held = await gql(app, expiring);
    check("an upstream 429 reaches the page as 429 APP_SLOW_DOWN, with how long Kith ATS said to wait", held.status === 429 && held.code === "APP_SLOW_DOWN" && held.wait === "42", `${held.status} ${held.code} ${held.wait}`);
    check("and this server asked Kith ATS once: the page is the one that waits and asks again", ats.calls.length === count429 + 1, `${ats.calls.length - count429} calls`);
    check("and the person stays signed in", (await call(app, expiring, "/api/session")).data.signedIn === true);
    ats.status = 401;
    const count401 = refreshes().length;
    const dropped = await gql(app, expiring);
    check("an upstream 401 that a refresh does not cure is 401 APP_SIGNED_OUT", dropped.status === 401 && dropped.code === "APP_SIGNED_OUT" && refreshes().length === count401 + 1, `${dropped.status} ${dropped.code}`);
    check("and clears the session", !expiring.cookies.has("ats_session") && (await call(app, expiring, "/api/session")).data.signedIn === false);
    ats.status = null;
    const revoked = new Jar();
    issuer.next.expiresIn = 30;
    await signIn(app, revoked);
    issuer.next.expiresIn = 3600;
    issuer.refuseRefresh = true;
    const ended = await gql(app, revoked);
    issuer.refuseRefresh = false;
    check("a refresh the sign-in service refuses signs the person out", ended.status === 401 && ended.code === "APP_SIGNED_OUT" && !revoked.cookies.has("ats_session"), `${ended.status} ${ended.code}`);

    section("A cookie someone has changed");
    const good = new Jar();
    await signIn(app, good);
    const value = good.cookies.get("ats_session");
    const withCookie = async (name, changed) => { const bad = new Jar(); bad.cookies.set(name, changed); return { session: (await call(app, bad, "/api/session")).data, graphql: await gql(app, bad) }; };
    const flipped = await withCookie("ats_session", value.slice(0, 40) + (value[40] === "A" ? "B" : "A") + value.slice(41));
    check("one changed character reads as signed out", flipped.session.signedIn === false && flipped.graphql.status === 401 && flipped.graphql.code === "APP_SIGNED_OUT");
    const cut = await withCookie("ats_session", value.slice(0, -12));
    check("a cookie cut short reads as signed out", cut.session.signedIn === false && cut.graphql.status === 401);
    const junk = await withCookie("ats_session", "1.not-a-session");
    check("rubbish reads as signed out, with no error", junk.session.signedIn === false && junk.graphql.status === 401);
    const stateJar = new Jar();
    await call(app, stateJar, "/api/auth/login");
    const swapped = await withCookie("ats_session", stateJar.cookies.get("ats_signin"));
    check("a sign-in cookie cannot pass as a session cookie", swapped.session.signedIn === false);
    check("the untouched cookie still works", (await gql(app, good)).status === 200);

    section("A session too long for one cookie");
    const long = new Jar();
    issuer.next.padding = 5000;
    const longSignIn = await signIn(app, long);
    const chunks = [...long.cookies.keys()].filter(name => name.startsWith("ats_session"));
    check("is split over numbered cookies", longSignIn.finish.status === 302 && chunks.length >= 2 && chunks.includes("ats_session.1"), chunks.join(", "));
    check("each small enough for a browser to keep", long.lines.every(line => Buffer.byteLength(line) < 4096), String(Math.max(...long.lines.map(line => Buffer.byteLength(line)))));
    check("each HttpOnly with no Domain", chunks.every(name => { const line = long.linesFor(name).at(-1); return flags(line).includes("httponly") && !/domain/i.test(line); }));
    check("and is put back together", (await gql(app, long)).status === 200 && (await call(app, long, "/api/session")).data.signedIn === true);
    const missing = long.copy();
    missing.cookies.delete("ats_session.1");
    check("a missing part reads as signed out", (await call(app, missing, "/api/session")).data.signedIn === false);
    issuer.next.padding = 0;
    await signIn(app, long); // signing in again with a short token must not leave the old second part behind
    check("a shorter session clears the parts it no longer uses", long.cookies.has("ats_session") && !long.cookies.has("ats_session.1"), [...long.cookies.keys()].join(", "));
    issuer.next.padding = 5000;
    await signIn(app, long);
    issuer.next.padding = 0;
    const longRefreshToken = [...issuer.refreshTokens].at(-1);
    const out = await call(app, long, "/api/logout", { method: "POST" });
    check("logout clears every cookie part", out.status === 200 && out.data.signedIn === false && long.cookies.size === 0, [...long.cookies.keys()].join(", "));
    check("and asks the sign-in service to revoke the refresh token", issuer.revoked.includes(longRefreshToken));
    check("after logout the person is signed out", (await call(app, long, "/api/session")).data.signedIn === false && (await gql(app, long)).status === 401);
    check("logout from another site's page is refused", (await call(app, good, "/api/logout", { method: "POST", origin: "https://elsewhere.example" })).code === "APP_NOT_ALLOWED" && (await call(app, good, "/api/session")).data.signedIn === true);

    section("Where sign-in sends you back to");
    for (const [returnTo, expected] of [
      ["/jobs/abc", "/jobs/abc"],
      ["//evil.example", "/"],
      ["https://evil.example/", "/"],
      ["/\\evil.example", "/"],
      ["/..//evil.example", "/"],
      ["/.//evil.example", "/"],
      ["/%09/evil.example", "/%09/evil.example"],
      ["javascript:alert(1)", "/"],
      ["/api/logout", "/"],
      [undefined, "/"],
    ]) {
      const { finish } = await signIn(app, new Jar(), { returnTo });
      check(`return=${returnTo} goes to ${expected}`, finish.status === 302 && finish.location === expected, String(finish.location));
    }

    section("Files (POST /api/upload), signed in with Kith");
    {
      const fileJar = new Jar();
      await signIn(app, fileJar);
      const cv = "purpose=CV&filename=cv.pdf";
      check("signed out, a file is refused", (await upload(app, new Jar(), cv)).code === "APP_SIGNED_OUT" && ats.stored.length === 0);
      check("a file from another site's page is refused", (await upload(app, fileJar, cv, { origin: "https://elsewhere.example" })).code === "APP_NOT_ALLOWED" && (await upload(app, fileJar, cv, { origin: null })).code === "APP_NOT_ALLOWED" && ats.stored.length === 0);
      check("a purpose that is not on the list is refused", (await upload(app, fileJar, "purpose=PROSPECT_VIDEO&filename=cv.pdf")).code === "APP_BAD_REQUEST" && (await upload(app, fileJar, "filename=cv.pdf")).code === "APP_BAD_REQUEST");
      check("a kind of file that is not on the list is refused", (await upload(app, fileJar, "purpose=CV&filename=run.sh", { type: "application/x-sh" })).code === "APP_FILE_TYPE" && (await upload(app, fileJar, cv, { type: "application/json" })).code === "APP_FILE_TYPE");
      check("a file over 15 MB is refused", (await upload(app, fileJar, cv, { bytes: Buffer.alloc(15_000_001) })).code === "APP_FILE_TOO_LARGE" && ats.stored.length === 0);
      const sent = await upload(app, fileJar, "purpose=CANDIDATE_DOCUMENT&ownerId=c_1&filename=cv.pdf&uploadUrl=https%3A%2F%2Felsewhere.example%2Fput");
      const asked = ats.calls.at(-1);
      const put = ats.stored.at(-1);
      check("a good file is stored and its key answered", sent.status === 200 && sent.data.key === "uploads/cv.pdf" && sent.data.mimeType === "application/pdf" && put?.bytes.toString() === "%PDF-1.4 a pretend CV", JSON.stringify(sent.data));
      check("Kith ATS is asked where it goes as the person, with what was said and nothing more", !!asked.token && asked.apiKey === undefined && JSON.stringify(asked.variables.input) === JSON.stringify({ purpose: "CANDIDATE_DOCUMENT", filename: "cv.pdf", mimeType: "application/pdf", ownerId: "c_1" }), JSON.stringify(asked.variables));
      check("the bytes go only where Kith ATS said, with their type and no token, key or cookie", put?.path === "/storage/cv.pdf?signed=1" && put.headers["content-type"] === "application/pdf" && !put.headers.authorization && !put.headers.cookie && !put.headers["x-api-key"], JSON.stringify(put?.headers));
      const answer = ats.answer;
      ats.answer = () => ({ data: { createUploadUrl: { key: "k", uploadUrl: "ftp://elsewhere.example/put" } } });
      check("an address that is not https is not sent to", (await upload(app, fileJar, cv)).code === "APP_UPLOAD_REFUSED");
      ats.answer = () => ({ data: null, errors: [{ message: "File storage is not configured.", extensions: { code: "NOT_CONFIGURED" } }] });
      check("a refusal from Kith ATS is said in plain words", (await upload(app, fileJar, cv)).code === "APP_UPLOAD_REFUSED");
      ats.answer = answer;
    }

    section("What the app wrote to its log");
    const secrets = [clientSecret, sessionSecret, ...issuer.accessTokens, ...issuer.refreshTokens, ...issuer.revoked, ...issuer.tokenCalls.map(c => c.refreshToken).filter(Boolean)];
    check("no token, code or secret", !secrets.some(secret => app.log.includes(secret.slice(0, 20))) && !/code_[\w-]{8}/.test(app.log), app.log.slice(0, 400));
    check("but it did say that sign-ins failed", /Sign-in failed/.test(app.log));

    // ── OAuth mode behind https, with a key for the public route ──
    section("On https");
    const hosted = await start({ ...oauth, KITH_ATS_API_KEY: "kith_test_key", PUBLIC_APPLY: "1" }); // no APP_URL: the address comes from the proxy's headers
    const proxy = { "x-forwarded-proto": "https", "x-forwarded-host": "acme.example" };
    const secure = new Jar();
    const hostedSignIn = await signIn(hosted, secure, { headers: proxy });
    check("with no APP_URL the callback address comes from the forwarded host", hostedSignIn.asked.redirect_uri === "https://acme.example/api/auth/callback", hostedSignIn.asked.redirect_uri);
    const hostLine = secure.linesFor("__Host-ats_session").at(-1) || "";
    check("the session cookie is __Host-ats_session: Secure, HttpOnly, Path=/, no Domain", flags(hostLine).includes("secure") && flags(hostLine).includes("httponly") && flags(hostLine).includes("path=/") && !/domain/i.test(hostLine), hostLine || secure.lines.join(" | "));
    check("the state cookie was __Host-ats_signin, Secure", flags(secure.linesFor("__Host-ats_signin")[0] || "").includes("secure"));
    check("it signs the person in", (await call(hosted, secure, "/api/session", { headers: proxy })).data.signedIn === true);
    const plain = new Jar();
    plain.cookies.set("ats_session", secure.cookies.get("__Host-ats_session"));
    check("on https a cookie without the __Host- prefix is ignored", (await call(hosted, plain, "/api/session", { headers: proxy })).data.signedIn === false);
    const applied = await call(hosted, null, "/api/public/apply", { method: "POST", body: { jobId: "", name: "A", email: "a@example.com" } });
    check("the public apply route opens in OAuth mode once a key is set too", applied.status === 400, String(applied.status));

    // ── OAuth mode switched on but not finished ──
    section("Settings");
    const unfinished = await start({ ...oauth, SESSION_SECRET: "too short" });
    check("OAuth mode will not start with a short SESSION_SECRET, and names it", unfinished.exited === 1 && unfinished.log.includes("SESSION_SECRET") && !unfinished.log.includes("too short"), unfinished.log);
    const noSecret = await start({ ...oauth, KITH_OAUTH_CLIENT_SECRET: "" });
    check("nor without the client secret", noSecret.exited === 1 && noSecret.log.includes("KITH_OAUTH_CLIENT_SECRET"), noSecret.log);

    // ── Key mode: exactly as before ──
    section("Key mode (no KITH_OAUTH_CLIENT_ID)");
    const keyed = await start({ KITH_ATS_API_KEY: "kith_test_key", KITH_ATS_ENDPOINT: ats.endpoint, APP_PASSWORD: "correct horse battery" });
    const keyJar = new Jar();
    const keySession = await call(keyed, keyJar, "/api/session");
    check("GET /api/session says key mode and asks for the password", keySession.data.mode === "key" && keySession.data.needsPassword === true && keySession.data.hasKey === true && keySession.data.signedIn === false && !("user" in keySession.data), JSON.stringify(keySession.data));
    check("POST /api/graphql without the password is 401", (await gql(keyed, keyJar)).code === "APP_SIGNED_OUT");
    check("the Sign in with Kith routes do not exist", (await call(keyed, null, "/api/auth/login")).code === "APP_NOT_ALLOWED" && (await call(keyed, null, "/api/auth/callback?code=x&state=y")).code === "APP_NOT_ALLOWED");
    check("a wrong password is refused", (await call(keyed, keyJar, "/api/login", { method: "POST", body: { password: "wrong" } })).code === "APP_WRONG_PASSWORD");
    const passed = await call(keyed, keyJar, "/api/login", { method: "POST", body: { password: "correct horse battery" }, origin: null });
    const keyLine = keyJar.linesFor("ats_session").at(-1) || "";
    check("the right password signs in, with the same cookie as before", passed.status === 200 && passed.data.signedIn === true && /^ats_session=\d+\.[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000$/.test(keyLine), keyLine);
    const keyedSession = await call(keyed, keyJar, "/api/session");
    check("and where a search is started in Kith Sourcing, to someone signed in only", keyedSession.data.kithSourcing === "https://www.kith.contact/app" && !("kithSourcing" in keySession.data), JSON.stringify(keyedSession.data));
    const elsewhere = await start({ KITH_ATS_API_KEY: "kith_test_key", KITH_ATS_ENDPOINT: ats.endpoint, ALLOW_NO_PASSWORD: "1", KITH_SOURCING_URL: "javascript:alert(1)" });
    check("an address for Kith Sourcing that is not https is ignored", (await call(elsewhere, null, "/api/session")).data.kithSourcing === "", JSON.stringify((await call(elsewhere, null, "/api/session")).data));
    check("GET /api/session then says where Kith ATS is, and did not before", keyedSession.data.kithAts === new URL(ats.endpoint).origin && !("kithAts" in keySession.data), JSON.stringify(keyedSession.data));
    const keyCalls = ats.calls.length;
    const keyAnswer = await gql(keyed, keyJar);
    check("a GraphQL call is sent with x-api-key and no bearer token", keyAnswer.status === 200 && ats.calls.length === keyCalls + 1 && ats.calls.at(-1).apiKey === "kith_test_key" && ats.calls.at(-1).token === undefined, JSON.stringify(ats.calls.at(-1)));
    check("createApiKey is refused", (await gql(keyed, keyJar, "mutation { createApiKey { key } }")).code === "APP_NOT_ALLOWED");
    const keyStored = ats.stored.length;
    const keyFile = await upload(keyed, keyJar, "purpose=JOB_DOCUMENT&ownerId=job_1&filename=brief.txt", { type: "text/plain; charset=utf-8", bytes: Buffer.from("A brief.") });
    check("a file is stored with the key asking where, and no key on the file itself", keyFile.status === 200 && ats.stored.length === keyStored + 1 && ats.calls.at(-1).apiKey === "kith_test_key" && !ats.stored.at(-1).headers["x-api-key"] && ats.stored.at(-1).headers["content-type"] === "text/plain", JSON.stringify(keyFile));
    check("without the password a file is refused", (await upload(keyed, new Jar(), "purpose=CV&filename=cv.pdf")).code === "APP_SIGNED_OUT");
    ats.status = 403;
    check("a refused key is still APP_KEY_REFUSED", (await gql(keyed, keyJar)).code === "APP_KEY_REFUSED");
    ats.status = null;
    await call(keyed, keyJar, "/api/logout", { method: "POST" });
    check("logout signs out", !keyJar.cookies.has("ats_session") && (await gql(keyed, keyJar)).code === "APP_SIGNED_OUT");
    const noPassword = await start({ KITH_ATS_API_KEY: "kith_test_key" });
    check("key mode will not start without a password", noPassword.exited === 1 && noPassword.log.includes("APP_PASSWORD"), noPassword.log);
  } finally {
    await Promise.all(apps.map(app => app.stop()));
    await Promise.all([issuer.close(), ats.close()]);
  }

  // ── kith.config.json ──
  section("kith.config.json");
  const folder = mkdtempSync(join(tmpdir(), "ats-config-"));
  try {
    check("a missing file reads as the defaults", JSON.stringify(loadConfig(join(folder, "none.json"))) === JSON.stringify(DEFAULT_CONFIG));
    writeFileSync(join(folder, "broken.json"), "{ not json");
    check("a file that is not JSON reads as the defaults", JSON.stringify(loadConfig(join(folder, "broken.json"))) === JSON.stringify(DEFAULT_CONFIG));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  check("values of the wrong kind read as the defaults", [null, [], "x", 7, { mode: "other", modules: "hiring", brand: [], stages: [] }, { modules: ["nope"], brand: { name: "  ", colour: "red", logoUrl: "javascript:alert(1)" }, repo: "not a repo", vanilla: "no" }, { repo: "https://example.com/acme/ats" }, { repo: "acme/ats/extra" }, { repo: ["acme/ats"] }].every(value => JSON.stringify(checkConfig(value)) === JSON.stringify(DEFAULT_CONFIG)));
  const set = checkConfig({ version: 1, mode: "in-house", modules: ["gtm", "hiring", "nope", "gtm"], brand: { name: " Acme Talent ", colour: "#ABC", logoUrl: "/logo.svg" }, stages: { SHORTLISTED: "Put forward", HIRED: "", MADE_UP: "Kept but never used", "not an id": "x", OFFERED: 3 }, repo: " https://github.com/acme/talent-ats.git ", vanilla: false });
  check("good values are kept, tidied", JSON.stringify(set) === JSON.stringify({ version: 1, mode: "in-house", modules: ["hiring", "gtm"], brand: { name: "Acme Talent", colour: "#aabbcc", logoUrl: "/logo.svg" }, companyLogoLookup: false, stages: { SHORTLISTED: "Put forward", MADE_UP: "Kept but never used" }, repo: "acme/talent-ats", vanilla: false }), JSON.stringify(set));
  check("a repository is kept as owner/name, however it was written", ["acme/talent-ats", "https://github.com/acme/talent-ats", "https://github.com/acme/talent-ats/"].every(repo => checkConfig({ repo }).repo === "acme/talent-ats"));
  check("only `false` says the app is no longer vanilla", checkConfig({ vanilla: false }).vanilla === false && [true, null, 0, "false", undefined].every(vanilla => checkConfig({ vanilla }).vanilla === true));
  check("company logo lookup requires an explicit true", checkConfig({ companyLogoLookup: true }).companyLogoLookup && [undefined, false, null, 1, "true"].every(value => !checkConfig({ companyLogoLookup: value }).companyLogoLookup));
  check("the file in this project is the default", JSON.stringify(loadConfig()) === JSON.stringify(DEFAULT_CONFIG));

  // ── The page rules are written twice and must not drift ──
  section("Page rules");
  const inServer = /const PAGE_RULES = "([^"]+)"/.exec(readFileSync(join(ROOT, "server.mjs"), "utf8"))?.[1];
  const inVercel = JSON.parse(readFileSync(join(ROOT, "vercel.json"), "utf8")).headers.flatMap(rule => rule.headers).find(header => header.key === "Content-Security-Policy")?.value;
  check("server.mjs and vercel.json send the same content security policy", !!inServer && inServer === inVercel, `${inServer}\n          ${inVercel}`);
  check("and it still keeps forms and requests inside the app", /form-action 'self'/.test(inServer) && /default-src 'self'/.test(inServer));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await run();
  } catch (error) {
    failures.push(`the check itself stopped: ${error.stack || error}`);
  }
  if (failures.length) console.log(`\nFAILED\n  ${failures.join("\n  ")}`);
  else console.log("\npassed");
  process.exit(failures.length ? 1 : 0);
}
