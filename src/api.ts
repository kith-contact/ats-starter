// Every read and write goes to Kith ATS through this app's own server
// (POST /api/graphql), which adds the API key or, under Sign in with Kith, the
// signed-in person's token. Neither is ever in page code, and no record is
// kept anywhere but Kith ATS.
import { useCallback, useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  /** Kith ATS's code (`STALE_VERSION`, `NOT_FOUND`, …) or this app's own (`APP_…`, from server.mjs). */
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

// ─── One gate for every request ─────────────────────────────────────────────
// Kith ATS allows each person, and each app, so many requests a minute. Past
// that it runs nothing and says how long to wait, which this app's server
// passes on (429 APP_SLOW_DOWN, with `retry-after`). Every request the pages
// make that reaches Kith ATS comes through `inTurn`, so the limit is met here,
// once, for all of them:
//   · a few requests are out at a time, and the rest wait their turn
//   · when one is told to wait, every request holds until then, and that one
//     is sent again. Nothing ran for it, so that is safe for a write too.
// A screen that reads a long list a page at a time then takes longer; it does
// not fail. `useHeldBack` says when the app is waiting (the line in App.tsx).
// Never send a request to Kith ATS around this, and never retry one elsewhere.
const AT_ONCE = 6;
/** How long one request keeps being sent again before it gives up and says so. */
const LONGEST_WAIT = 120_000;
let out = 0;
const turns: (() => void)[] = [];
let heldUntil = 0;
const watching = new Set<() => void>();
const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));

/**
 * Sends a request to this app's server when its turn comes, and again each
 * time Kith ATS says to wait. Answers the response with its JSON (null when
 * it has none). `send` is called once a try, so it must build the request
 * afresh each time.
 */
export async function inTurn(send: () => Promise<Response>): Promise<{ response: Response; answer: any }> {
  if (out < AT_ONCE) out++;
  else await new Promise<void>(go => turns.push(go)); // the one that finishes hands its place on
  try {
    for (const from = Date.now(); ; ) {
      while (heldUntil > Date.now()) await pause(heldUntil - Date.now());
      let response: Response;
      try {
        response = await send();
      } catch {
        throw new ApiError("Could not reach the app. Check your connection and try again.");
      }
      const answer = await response.json().catch(() => null);
      if (response.status !== 429 || answer?.errors?.[0]?.extensions?.code !== "APP_SLOW_DOWN" || Date.now() - from > LONGEST_WAIT) return { response, answer };
      // A moment more than asked, so the request is not back a hair too soon.
      heldUntil = Math.max(heldUntil, Date.now() + (Number(response.headers.get("retry-after")) || 5) * 1000 + 250);
      for (const tell of watching) tell();
    }
  } finally {
    const next = turns.shift();
    if (next) next();
    else out--;
  }
}

/** How many seconds until the app carries on, while Kith ATS has it waiting. 0 the rest of the time. */
export function useHeldBack() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      const left = Math.max(0, Math.ceil((heldUntil - Date.now()) / 1000));
      setSeconds(left);
      if (left) timer = setTimeout(look, 1000);
    };
    watching.add(look);
    look();
    return () => { watching.delete(look); clearTimeout(timer); };
  }, []);
  return seconds;
}

/** POSTs JSON to this app's server and returns the answer, or throws an ApiError in plain words. */
export async function post<T>(path: string, body: unknown): Promise<T> {
  const { response, answer } = await inTurn(() => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  const error = answer?.errors?.[0];
  if (error) {
    const code: string | undefined = error.extensions?.code;
    // App.tsx listens for this and shows the sign-in, the set-up or the "not in this workspace" screen.
    if (code === "APP_SIGNED_OUT" || code === "APP_NO_KEY" || code === "APP_KEY_REFUSED" || code === "APP_NOT_A_MEMBER") window.dispatchEvent(new CustomEvent("app:session", { detail: code }));
    throw new ApiError(plain(error.message, code), code);
  }
  if (!response.ok || !answer) throw new ApiError("The app did not answer. Try again in a moment.");
  return answer as T;
}

/** One GraphQL request. `Data` is the shape of what the query asks for. */
export async function gql<Data>(query: string, variables?: Record<string, unknown>): Promise<Data> {
  return (await post<{ data: Data }>("/api/graphql", { query, variables })).data;
}

function plain(message: string, code?: string) {
  if (code === "STALE_VERSION") return "Someone changed this a moment ago. It has been read again: check it and try once more.";
  return message || "Kith ATS could not do that.";
}

/** A page of a list, as Kith ATS returns every list. */
export interface Connection<Node> {
  edges: { node: Node }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

/** Reads every page of a list (Kith ATS gives 200 rows a page at most), up to `max` rows. */
export async function allPages<Node>(page: (after: string | null) => Promise<Connection<Node> | null | undefined>, max = 2000): Promise<Node[]> {
  const rows: Node[] = [];
  for (let after: string | null = null; ; ) {
    const list = await page(after);
    rows.push(...(list?.edges ?? []).map(edge => edge.node));
    if (!list?.pageInfo.hasNextPage || !list.pageInfo.endCursor || rows.length >= max) return rows;
    after = list.pageInfo.endCursor;
  }
}

/** Loads on mount and again from nothing whenever `deps` change. `reload` reads again and keeps what is on screen meanwhile. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const result = await load();
      if (turn === latest.current) { setData(result); setError(null); }
    } catch (caught) {
      if (turn === latest.current) setError(caught instanceof Error ? caught.message : "Could not load this.");
    } finally {
      if (turn === latest.current) setLoading(false);
    }
  }, deps);

  useEffect(() => { setData(undefined); setLoading(true); void reload(); }, [reload]);
  return { data, setData, error, loading, reload };
}
