import { describe, expect, test } from "bun:test";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { formatAt } from "./formatAtCursor";

// `|` marks the cursor and is removed from the document.
function at(marked: string): string[] {
  const pos = marked.indexOf("|");
  const doc = marked.replace("|", "");
  return formatAt(markdownLanguage.parser.parse(doc), pos);
}

describe("formatAt", () => {
  test("plain text has no formatting", () => {
    expect(at("plain| text")).toEqual([]);
    expect(at("|")).toEqual([]);
  });

  test("a heading reports its level", () => {
    expect(at("## Ti|tle")).toEqual(["Heading 2"]);
    expect(at("###### Ti|tle")).toEqual(["Heading 6"]);
    expect(at("Ti|tle\n===")).toEqual(["Heading 1"]);
    expect(at("|## Title")).toEqual(["Heading 2"]);
    expect(at("a\n\n|# Title")).toEqual(["Heading 1"]);
  });

  test("inline styles are listed", () => {
    expect(at("a **bo|ld** b")).toEqual(["Bold"]);
    expect(at("a *it|* b")).toEqual(["Italic"]);
    expect(at("a `co|de` b")).toEqual(["Code"]);
    expect(at("a [si|te](https://example.com) b")).toEqual(["Link"]);
  });

  test("nested formats are listed innermost first", () => {
    expect(at("**a *b|* c**")).toEqual(["Italic", "Bold"]);
    expect(at("## A **b|**")).toEqual(["Bold", "Heading 2"]);
  });

  test("the end of a span counts, the start does not", () => {
    expect(at("**bold**|")).toEqual(["Bold"]);
    expect(at("|**bold**")).toEqual([]);
  });

  test("text outside the span does not count", () => {
    expect(at("**bold** pl|ain")).toEqual([]);
    expect(at("# Title\npl|ain")).toEqual([]);
  });
});
