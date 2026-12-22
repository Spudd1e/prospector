import { describe, expect, test } from "bun:test";
import { nuggetSnippet, searchSnippet } from "./snippet";

describe("searchSnippet", () => {
  const filler = "lorem ipsum dolor ".repeat(100);
  const cut = (content: string, ...terms: string[]) => searchSnippet(content, terms);

  test("cuts around a match in the middle, on whole words", () => {
    const out = cut(`${filler}the needle here ${filler}`, "needle");
    expect(out).toMatch(/^…(lorem|ipsum|dolor|the) .*the needle here.* (lorem|ipsum|dolor)…$/);
    expect(out.length).toBeLessThanOrEqual(162);
  });

  test("has no leading ellipsis for a match near the start", () => {
    const out = cut(`# Needle\n\n${filler}`, "needle");
    expect(out.startsWith("Needle lorem")).toBe(true);
    expect(out.endsWith("…")).toBe(true);
  });

  test("adds no ellipsis for leading or trailing blank lines", () => {
    expect(cut(`\nthe needle here${"\n".repeat(1200)}`, "needle")).toBe("the needle here");
  });

  test("keeps a full-length snippet for a match near the end", () => {
    const out = cut(`${filler}final needle`, "needle");
    expect(out.startsWith("…")).toBe(true);
    expect(out.endsWith("final needle")).toBe(true);
    expect(out.length).toBeGreaterThan(130);
  });

  test("ignores case and accents, and matches the last word as a prefix", () => {
    expect(cut(`${filler}a CAFÉ visit`, "cafe")).toContain("CAFÉ");
    expect(cut(`${filler}about ownership`, "owner")).toContain("ownership");
  });

  test("an earlier word is not matched as a prefix", () => {
    const out = cut(`ownership ${filler}the owner of a needle`, "owner", "needle");
    expect(out).toContain("the owner of a needle");
  });

  test("falls back to the list preview when only the title or tags match", () => {
    expect(cut(filler, "needle")).toBe(nuggetSnippet(filler));
    expect(cut("[docs](https://needle.example)", "needle")).toBe("docs");
  });

  test("stays fast on huge or hostile content", () => {
    const started = performance.now();
    for (const hostile of ["[".repeat(300_000), "[](".repeat(100_000)]) {
      cut(`${hostile} needle ${hostile}`, "needle");
    }
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("nuggetSnippet", () => {
  test("is empty for empty content", () => {
    expect(nuggetSnippet("")).toBe("");
    expect(nuggetSnippet("\n  \n")).toBe("");
  });

  test("drops block markers and joins lines", () => {
    const md = "## Title\n\n> quoted\n\n- [x] done\n- [ ] todo\n1. first\n\n---\nend";
    expect(nuggetSnippet(md)).toBe("Title quoted done todo first end");
  });

  test("drops inline markers and keeps link and image text", () => {
    expect(nuggetSnippet("A **bold** and *italic* `code` ~~gone~~, see [the docs](https://x.io) ![alt](a.png)")).toBe(
      "A bold and italic code gone, see the docs alt",
    );
  });

  test("keeps code content but not its fences", () => {
    expect(nuggetSnippet("```js\nconst a = 1;\n```")).toBe("const a = 1;");
  });

  test("leaves short text alone and cuts long text at a word with an ellipsis", () => {
    expect(nuggetSnippet("short text")).toBe("short text");
    const long = "word ".repeat(100);
    const out = nuggetSnippet(long, 40);
    expect(out.endsWith("…")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(41);
    expect(out).not.toMatch(/\bwor…$/);
  });

  test("stays fast and short on huge or hostile content", () => {
    const started = performance.now();
    for (const hostile of ["[".repeat(300_000), "[](".repeat(100_000), "a ".repeat(300_000)]) {
      expect(Array.from(nuggetSnippet(hostile)).length).toBeLessThanOrEqual(161);
    }
    expect(performance.now() - started).toBeLessThan(500);
  });

  test("doesn't split an emoji at the cut", () => {
    const out = nuggetSnippet("😀".repeat(50), 20);
    expect(out).toBe(`${"😀".repeat(20)}…`);
  });

  test("cuts mid-word when there is no usable space", () => {
    expect(nuggetSnippet("x".repeat(50), 20)).toBe(`${"x".repeat(20)}…`);
  });
});
