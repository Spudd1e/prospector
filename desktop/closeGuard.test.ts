import { expect, test } from "bun:test";
import { createCloseGuard } from "./closeGuard";

const later = () => new Promise((done) => setTimeout(done, 20));

function setup(closeAnyway = false, stop = async () => {}) {
  const calls: string[] = [];
  const guard = createCloseGuard({
    askPage: () => void calls.push("ask"),
    confirmUnresponsive: async () => {
      calls.push("prompt");
      return closeAnyway;
    },
    stop,
    quit: () => void calls.push("close"),
    answerMs: 5,
  });
  return { guard, calls };
}

test("holds the close and asks the page, then closes when it says so", async () => {
  const { guard, calls } = setup();

  expect(guard.allow()).toBe(false);
  guard.answer("asked");
  guard.answer("close");
  await later();

  expect(calls).toEqual(["ask", "close"]);
  // The quit that follows is let through.
  expect(guard.allow()).toBe(true);
});

test("stays open when the person keeps editing, and asks again next time", async () => {
  const { guard, calls } = setup();

  guard.allow();
  guard.answer("asked");
  guard.answer("stay");
  await later();
  expect(guard.allow()).toBe(false);
  guard.answer("asked");

  expect(calls).toEqual(["ask", "ask"]);
});

test("a page that doesn't answer gets a prompt, which can keep the app open", async () => {
  const { guard, calls } = setup(false);

  guard.allow();
  await later();

  expect(calls).toEqual(["ask", "prompt"]);
});

test("closes from the prompt", async () => {
  const { guard, calls } = setup(true);

  guard.allow();
  await later();

  expect(calls).toEqual(["ask", "prompt", "close"]);
});

test("ignores anything that isn't an answer, and closes only once", async () => {
  const { guard, calls } = setup();

  guard.allow();
  guard.answer("asked");
  guard.answer({ close: true });
  guard.answer("close");
  guard.answer("close");
  await later();

  expect(calls).toEqual(["ask", "close"]);
});

test("holds another quit until the server has stopped", async () => {
  let stopped = () => {};
  const { guard, calls } = setup(false, () => new Promise<void>((done) => (stopped = done)));

  guard.allow();
  guard.answer("close");
  expect(guard.allow()).toBe(false);
  expect(calls).toEqual(["ask"]);
  stopped();
  await later();

  expect(calls).toEqual(["ask", "close"]);
  expect(guard.allow()).toBe(true);
});

test("quits even when stopping fails", async () => {
  const { guard, calls } = setup(false, async () => {
    throw new Error("busy");
  });

  guard.allow();
  guard.answer("close");
  await later();

  expect(calls).toEqual(["ask", "close"]);
});

test("asks nothing more while the prompt is showing, and a late answer closes once", async () => {
  const calls: string[] = [];
  let reply = (_: boolean) => {};
  const guard = createCloseGuard({
    askPage: () => void calls.push("ask"),
    confirmUnresponsive: () => {
      calls.push("prompt");
      return new Promise((done) => (reply = done));
    },
    stop: async () => {},
    quit: () => void calls.push("close"),
    answerMs: 5,
  });

  guard.allow();
  await later();
  expect(guard.allow()).toBe(false);
  guard.answer("close");
  reply(true);
  await later();

  expect(calls).toEqual(["ask", "prompt", "close"]);
});
