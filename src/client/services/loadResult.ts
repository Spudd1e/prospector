// How a page read ended, so a page can tell "it doesn't exist" (404) from "it couldn't be
// loaded" (network or server error) and show the right message.
export type LoadResult<T> =
  | { status: "ok"; data: T }
  | { status: "not-found" }
  | { status: "failed" };

// Eden returns `{ data, error }` and doesn't throw on HTTP errors; a network failure comes back
// as an error too (the services also catch a throw and answer `failed()`). The routes don't
// declare 404 in their schemas (their `{ error }` body is typed into the success type), so
// `data` is taken as unknown and the caller says what a successful read holds; the status is
// compared as a number.
export function toLoadResult<T>(res: {
  data: unknown;
  error: { status: unknown } | null;
}): LoadResult<T> {
  if (res.error) {
    return (res.error.status as number) === 404 ? { status: "not-found" } : { status: "failed" };
  }
  return res.data === null || res.data === undefined
    ? { status: "failed" }
    : { status: "ok", data: res.data as T };
}

// For a read that threw instead of returning an error.
export const failed = (): LoadResult<never> => ({ status: "failed" });

// A background refresh that fails must not wipe a page that was already showing good data:
// keep the earlier `ok` result and only take a new one that says something definite.
export function keepLastGood<T>(
  previous: LoadResult<T> | null | undefined,
  next: LoadResult<T>,
): LoadResult<T> {
  return next.status === "failed" && previous?.status === "ok" ? previous : next;
}
