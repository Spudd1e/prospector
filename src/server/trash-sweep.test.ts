import { afterEach, describe, expect, setSystemTime, spyOn, test } from "bun:test";
import type { TrashRepository } from "./db/repository";
import { retentionCutoff, retentionDays, startTrashSweep } from "./trash-sweep";

describe("retentionDays", () => {
  test("defaults to 30 when unset or blank", () => {
    expect(retentionDays(undefined)).toBe(30);
    expect(retentionDays(" ")).toBe(30);
  });

  test("reads a positive number of days", () => {
    expect(retentionDays("7")).toBe(7);
    expect(retentionDays("0.5")).toBe(0.5);
  });

  test.each(["0", "-1", "abc", "Infinity", "1e9"])("rejects %p", (value) => {
    expect(() => retentionDays(value)).toThrow(/TRASH_RETENTION_DAYS/);
  });
});

describe("retentionCutoff", () => {
  test("is that many days before now", () => {
    expect(retentionCutoff(new Date("2026-03-31T12:00:00.000Z"), 30)).toEqual(
      new Date("2026-03-01T12:00:00.000Z"),
    );
  });
});

describe("startTrashSweep", () => {
  const stops: (() => void)[] = [];
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
    setSystemTime();
  });

  function fakeTrash(purgeExpired: (before: Date) => Promise<number>) {
    const calls: Date[] = [];
    const trash = {
      purgeExpired: (before: Date) => {
        calls.push(before);
        return purgeExpired(before);
      },
    } as TrashRepository;
    return { trash, calls };
  }

  test("purges right away with the configured cutoff", async () => {
    setSystemTime(new Date("2026-03-31T00:00:00.000Z"));
    const { trash, calls } = fakeTrash(async () => 0);

    stops.push(startTrashSweep(trash, { TRASH_RETENTION_DAYS: "7" }));

    expect(calls).toEqual([new Date("2026-03-24T00:00:00.000Z")]);
  });

  test("logs a failed sweep instead of throwing", async () => {
    const error = new Error("disk full");
    const log = spyOn(console, "error").mockImplementation(() => {});
    const { trash } = fakeTrash(() => Promise.reject(error));

    stops.push(startTrashSweep(trash, {}));
    await Bun.sleep(0);

    expect(log).toHaveBeenCalledWith("Trash sweep failed:", error);
    log.mockRestore();
  });

  test("an invalid TRASH_RETENTION_DAYS throws before sweeping", () => {
    const { trash, calls } = fakeTrash(async () => 0);

    expect(() => startTrashSweep(trash, { TRASH_RETENTION_DAYS: "-1" })).toThrow(
      /TRASH_RETENTION_DAYS/,
    );
    expect(calls).toEqual([]);
  });
});
