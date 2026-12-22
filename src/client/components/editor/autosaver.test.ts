import { describe, expect, test } from "bun:test";
import { createAutosaver, type SaveStatus } from "./autosaver";

// A manual clock so tests control when the debounce fires.
function setup(save: (value: string) => Promise<void>) {
  const timers = new Map<number, () => void>();
  let next = 1;
  const statuses: SaveStatus[] = [];
  const saver = createAutosaver({
    save,
    delay: 800,
    onStatus: (s) => statuses.push(s),
    setTimer: (fn) => {
      const id = next++;
      timers.set(id, fn);
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (t) => void timers.delete(t as unknown as number),
  });
  const fire = () => {
    const fns = [...timers.values()];
    timers.clear();
    fns.forEach((fn) => fn());
  };
  return { saver, statuses, fire, pendingTimers: () => timers.size };
}

describe("createAutosaver", () => {
  test("a burst of changes saves once, with the latest value", async () => {
    const saved: string[] = [];
    const { saver, fire, pendingTimers } = setup(async (v) => void saved.push(v));
    saver.change("a");
    saver.change("ab");
    saver.change("abc");
    expect(pendingTimers()).toBe(1);
    fire();
    await saver.flush();
    expect(saved).toEqual(["abc"]);
  });

  test("flush saves immediately, without waiting for the delay", async () => {
    const saved: string[] = [];
    const { saver, pendingTimers } = setup(async (v) => void saved.push(v));
    saver.change("draft");
    await saver.flush();
    expect(saved).toEqual(["draft"]);
    expect(pendingTimers()).toBe(0);
  });

  test("flush with nothing pending does not save", async () => {
    const saved: string[] = [];
    const { saver } = setup(async (v) => void saved.push(v));
    await saver.flush();
    expect(saved).toEqual([]);
  });

  test("status goes saving then saved", async () => {
    const { saver, statuses } = setup(async () => {});
    saver.change("x");
    await saver.flush();
    expect(statuses).toEqual(["unsaved", "saving", "saved"]);
  });

  test("a change made during a save is saved right after it", async () => {
    const saved: string[] = [];
    let release!: () => void;
    const { saver } = setup(async (v) => {
      saved.push(v);
      if (v === "one") await new Promise<void>((r) => (release = r));
    });
    saver.change("one");
    const first = saver.flush();
    saver.change("two"); // arrives while "one" is in flight
    release();
    await first;
    await saver.flush();
    expect(saved).toEqual(["one", "two"]);
  });

  test("a change after a completed save is not reported as saved", async () => {
    const { saver, statuses } = setup(async () => {});
    saver.change("one");
    await saver.flush();
    expect(statuses.at(-1)).toBe("saved");
    saver.change("one more");
    expect(statuses.at(-1)).toBe("unsaved");
    expect(saver.hasUnsaved()).toBe(true);
  });

  test("a newer change arriving during a failed save is still attempted", async () => {
    const attempts: string[] = [];
    let release!: () => void;
    const { saver, statuses } = setup(async (v) => {
      attempts.push(v);
      if (v === "a") {
        await new Promise<void>((r) => (release = r));
        throw new Error("offline");
      }
    });
    saver.change("a");
    const first = saver.flush();
    saver.change("ab"); // arrives while "a" is in flight
    release();
    await first;
    expect(attempts).toEqual(["a", "ab"]);
    expect(statuses.at(-1)).toBe("saved");
  });

  test("a failed save reports an error and retries on the next flush", async () => {
    let fail = true;
    const saved: string[] = [];
    const { saver, statuses } = setup(async (v) => {
      if (fail) throw new Error("offline");
      saved.push(v);
    });
    saver.change("keep me");
    await saver.flush();
    expect(statuses.at(-1)).toBe("error");

    fail = false;
    await saver.flush();
    expect(saved).toEqual(["keep me"]);
    expect(statuses.at(-1)).toBe("saved");
  });
});
