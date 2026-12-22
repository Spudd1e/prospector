import { describe, expect, test } from "bun:test";
import { failed, keepLastGood, toLoadResult, type LoadResult } from "./loadResult";

describe("toLoadResult", () => {
  test("a response with data is ok", () => {
    expect(toLoadResult({ data: [1, 2], error: null })).toEqual({ status: "ok", data: [1, 2] });
    // An empty list is still a successful load.
    expect(toLoadResult({ data: [], error: null })).toEqual({ status: "ok", data: [] });
  });

  test("a 404 is not-found", () => {
    expect(toLoadResult({ data: null, error: { status: 404 } })).toEqual({ status: "not-found" });
  });

  test("any other error, including a network failure (503), is failed", () => {
    expect(toLoadResult({ data: null, error: { status: 500 } })).toEqual({ status: "failed" });
    expect(toLoadResult({ data: null, error: { status: 503 } })).toEqual({ status: "failed" });
    expect(toLoadResult({ data: null, error: { status: 422 } })).toEqual({ status: "failed" });
  });

  test("no data and no error is failed rather than an empty page", () => {
    expect(toLoadResult({ data: null, error: null })).toEqual({ status: "failed" });
  });

});

describe("keepLastGood", () => {
  const ok: LoadResult<number[]> = { status: "ok", data: [1] };

  test("a failed refresh keeps the earlier good data", () => {
    expect(keepLastGood(ok, failed())).toBe(ok);
  });

  test("a definite new answer replaces it, including an empty list and a 404", () => {
    const empty: LoadResult<number[]> = { status: "ok", data: [] };
    expect(keepLastGood(ok, empty)).toBe(empty);
    expect(keepLastGood(ok, { status: "not-found" })).toEqual({ status: "not-found" });
  });

  test("with nothing good before, a failure is shown", () => {
    expect(keepLastGood(null, failed())).toEqual({ status: "failed" });
    expect(keepLastGood(failed(), failed())).toEqual({ status: "failed" });
  });
});
