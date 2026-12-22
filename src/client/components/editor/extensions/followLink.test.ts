import { expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { canFollow, followLink, openAppPage } from "./followLink";

const PATH = "/shafts/s/veins/v/nuggets/3f2b8c1a-9d4e-4a7b-8c2d-1e5f6a7b8c9d";

function opened(url: string) {
  const paths: string[] = [];
  const state = EditorState.create({ extensions: openAppPage.of((path) => void paths.push(path)) });
  followLink({ state } as EditorView, url);
  return paths;
}

test("a Nugget page link keeps its heading and drops its host and query", () => {
  expect(opened(`https://host.test${PATH}?x=1#rate-limits`)).toEqual([`${PATH}#rate-limits`]);
  expect(opened(PATH)).toEqual([PATH]);
});

test("a bare heading link can be followed, but a lone `#` cannot", () => {
  expect(canFollow("#rate-limits")).toBe(true);
  expect(canFollow("#")).toBe(false);
});
