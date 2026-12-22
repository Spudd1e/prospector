import { afterEach, expect, test } from "bun:test";
import { createAutosaver } from "@/client/components/editor/autosaver";
import { checkBeforeClose, registerUnsavedWork, type UnsavedWork } from "./unsavedWork";

const cleanups: (() => void)[] = [];
const register = (work: UnsavedWork) => cleanups.push(registerUnsavedWork(work));
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

// An auto-saver whose timer never fires, so only the check can save.
function autosaver(save: (value: string) => Promise<void>) {
  const saver = createAutosaver({ save, delay: 800, onStatus: () => {}, setTimer: () => 0 as never });
  register(saver);
  return saver;
}

test("is clean with nothing registered, or nothing changed", async () => {
  expect(await checkBeforeClose()).toBe("clean");
  register({ hasUnsaved: () => false });
  expect(await checkBeforeClose()).toBe("clean");
});

test("saves a pending edit before answering", async () => {
  const saved: string[] = [];
  autosaver(async (value) => void saved.push(value)).change("typed");

  expect(await checkBeforeClose()).toBe("clean");
  expect(saved).toEqual(["typed"]);
});

test("reports changes that need a Save button, until they are gone", async () => {
  let dirty = true;
  register({ hasUnsaved: () => dirty });

  expect(await checkBeforeClose()).toBe("unsaved");
  dirty = false;
  expect(await checkBeforeClose()).toBe("clean");
});

test("reports a save that fails, over anything waiting on a button", async () => {
  register({ hasUnsaved: () => true });
  autosaver(async () => {
    throw new Error("offline");
  }).change("typed");

  expect(await checkBeforeClose()).toBe("failed");
});

test("gives up on a save that hangs", async () => {
  autosaver(() => new Promise(() => {})).change("typed");

  expect(await checkBeforeClose(10)).toBe("failed");
});

test("forgets what is unregistered", async () => {
  registerUnsavedWork({ hasUnsaved: () => true })();

  expect(await checkBeforeClose()).toBe("clean");
});
