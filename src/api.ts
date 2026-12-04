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

/** POSTs JSON to this app's server and returns the answer, or throws an ApiError in plain words. */
export async function post<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError("Could not reach the app. Check your connection and try again.");
  }
  const answer = await response.json().catch(() => null);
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
