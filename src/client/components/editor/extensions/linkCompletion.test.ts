import { expect, test } from "bun:test";
import { CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import { findNuggetIds, type SearchResult } from "@/types";
import { nuggetCompletionSource, nuggetLink, ownHeadingLink } from "./linkCompletion";

const ID = "3f2b8c1a-9d4e-4a7b-8c2d-1e5f6a7b8c9d";
const result = (title: string): SearchResult => ({
  kind: "nugget",
  id: ID,
  title,
  snippet: "",
  shaftId: "s",
  shaftTitle: "Shaft",
  veinId: "v",
  veinTitle: "Vein",
});

// Completes at the `|` in `doc`.
async function complete(doc: string, readOnly = false, content = "") {
  const pos = doc.indexOf("|");
  const state = EditorState.create({
    doc: doc.replace("|", ""),
    extensions: [markdown({ base: markdownLanguage }), EditorState.readOnly.of(readOnly)],
  });
  const source = nuggetCompletionSource(
    async (query) => [result(query)],
    async () => ({ title: "Policy", content }),
  );
  return source(new CompletionContext(state, pos, false));
}

// What picking the first option puts into `doc`.
async function inserted(found: CompletionResult, doc: string) {
  let insert = "";
  const view = {
    state: EditorState.create({ doc }),
    dispatch: (spec: { changes: { insert: string } }) => void (insert = spec.changes.insert),
  };
  const apply = found.options[0]!.apply as (...args: unknown[]) => void;
  apply(view, found.options[0], found.from, found.from);
  return insert;
}

test("searches for what follows `[[`", async () => {
  const found = await complete("see [[atomic no|]] there");

  expect(found?.from).toBe(4);
  expect(found?.options.map((o) => [o.label, o.detail])).toEqual([["atomic no", "Shaft › Vein"]]);
});

test.each([
  "[[|",
  "[[   |",
  "![[atomic|",
  "\\[[atomic|",
  "[atomic|",
  "`[[atomic|`",
  "```\n[[atomic|\n```",
  "```js\n[[atomic|",
  "text\n\n    [[atomic|",
])("suggests nothing for %p", async (doc) => {
  expect(await complete(doc)).toBeNull();
});

test("suggests nothing when read only", async () => {
  expect(await complete("[[atomic|", true)).toBeNull();
});

test.each(["Plain", "a ] b [ c", "ends with \\", "one ` tick", "<b> tags", "[x](y)"])(
  "the link for a Nugget titled %p is still read as a link to it",
  (title) => {
    expect(findNuggetIds(`${nuggetLink(result(title))} then \`code\``)).toEqual([ID]);
  },
);

test("`[[#` lists the headings of the document, but not the line being typed on", async () => {
  const found = await complete("# Rate limits\n\n## Retries\n\n# Now [[#|");

  expect(found?.options.map((o) => [o.label, o.detail])).toEqual([
    ["Rate limits", "This Nugget"],
    ["Retries", "This Nugget"],
  ]);
});

test("`[[#` narrows by what follows, and suggests nothing in a document with no headings", async () => {
  expect((await complete("# Rate limits\n# Retries\n\n[[#retr|"))?.options.map((o) => o.label)).toEqual([
    "Retries",
  ]);
  expect(await complete("no headings [[#|")).toBeNull();
});

// The stub finds a Nugget titled with whatever is asked for, the whole of `policy#lim` included.
test("`[[Title#` lists that Nugget's headings, after any title holding the whole text", async () => {
  const found = await complete("[[policy#lim|", false, "# Rate limits\n# Retries");

  expect(found?.options.map((o) => [o.label, o.detail])).toEqual([
    ["policy#lim", "Shaft › Vein"],
    ["Rate limits", "policy · Shaft › Vein"],
  ]);
});

test("a heading link names the heading and is still read as a link to the Nugget", () => {
  const link = nuggetLink(result("Policy"), { text: "Rate limits", slug: "rate-limits", from: 0 });

  expect(link).toBe(`[Policy › Rate limits](/shafts/s/veins/v/nuggets/${ID}#rate-limits)`);
  expect(findNuggetIds(link)).toEqual([ID]);
  expect(ownHeadingLink({ text: "a ] b", slug: "a-b", from: 0 })).toBe("[a \\] b](#a-b)");
});

test("`[[#` with no matching heading looks for a title starting with `#`", async () => {
  const found = await complete("# Rate limits\n\n[[#todo|");

  expect(found?.options.map((o) => o.label)).toEqual(["#todo"]);
});

test("a heading being typed on doesn't count towards the numbering of the others", async () => {
  const found = await complete("# Intro [[#|\n\n# Intro");

  expect(found?.options.map((o) => o.label)).toEqual(["Intro"]);
  expect(await inserted(found!, "# Intro [[#\n\n# Intro")).toContain("[Intro](#intro)");
});

const PAGE = `/shafts/s/veins/v/nuggets/${ID}`;
const SECTIONS = "# Rate limits\n# Retries";

// The document after picking the first heading offered at the `|`.
async function picked(doc: string) {
  const found = await complete(doc, false, SECTIONS);
  const pos = doc.indexOf("|");
  let state = EditorState.create({ doc: doc.replace("|", "") });
  const view = {
    get state() {
      return state;
    },
    dispatch: (spec: TransactionSpec) => void (state = state.update(spec).state),
  };
  const apply = found!.options[0]!.apply as (...args: unknown[]) => void;
  apply(view, found!.options[0], found!.from, pos);
  return state.doc.toString();
}

test.each([
  [`see [Policy](${PAGE})#rate|`, `see [Policy › Rate limits](${PAGE}#rate-limits)`],
  [`see [Policy#rate|](${PAGE}) now`, `see [Policy › Rate limits](${PAGE}#rate-limits) now`],
  [`[Policy › Retries](${PAGE}#retries)#rate|`, `[Policy › Rate limits](${PAGE}#rate-limits)`],
  [`[my words](${PAGE})#rate|`, `[my words](${PAGE}#rate-limits)`],
])("a `#` against a link points it at a heading: %p", async (doc, expected) => {
  expect(await picked(doc)).toBe(expected);
});

test.each([
  `[Policy](${PAGE}) #rate|`,
  `![Policy](${PAGE})#rate|`,
  "[web](https://example.com/page)#rate|",
  `\`[Policy](${PAGE})#rate|\``,
])("suggests no heading for %p", async (doc) => {
  expect(await complete(doc, false, SECTIONS)).toBeNull();
});
