import { describe, expect, test } from "bun:test";
import { formatLink, isOpenableUrl, parseLink } from "./linkMarkdown";

describe("parseLink", () => {
  test("splits text and url", () => {
    expect(parseLink("[a **b**](https://x.io/p)")).toEqual({
      text: "a **b**",
      url: "https://x.io/p",
      title: null,
    });
  });
  test("keeps a title and unwraps <url>", () => {
    expect(parseLink('[a](<x y> "t")')).toEqual({ text: "a", url: "x y", title: '"t"' });
  });
  test("rejects reference links and plain text", () => {
    expect(parseLink("[a][ref]")).toBeNull();
    expect(parseLink("hello")).toBeNull();
  });
});

describe("formatLink", () => {
  test("a trailing backslash in the text or URL doesn't break the link", () => {
    expect(parseLink(formatLink({ text: "C:\\", url: "u", title: null }))).not.toBeNull();
    expect(formatLink({ text: "a\\\\", url: "u", title: null })).toBe("[a\\\\](u)");
    expect(formatLink({ text: "a", url: "x\\", title: null })).toBe("[a](x%5C)");
  });
  test("round-trips", () => {
    const src = '[a \\[b\\]](https://x.io "t")';
    expect(formatLink(parseLink(src)!)).toBe(src);
  });
  test("escapes brackets in new text and wraps urls with spaces", () => {
    expect(formatLink({ text: "a]b", url: "my file", title: null })).toBe("[a\\]b](<my file>)");
  });
  test("an empty url gives an empty destination", () => {
    expect(formatLink({ text: "a", url: "", title: null })).toBe("[a]()");
  });
});

describe("isOpenableUrl", () => {
  test("allows web and mail links only", () => {
    expect(isOpenableUrl("https://x.io")).toBe(true);
    expect(isOpenableUrl("mailto:a@b.c")).toBe(true);
    expect(isOpenableUrl("javascript:alert(1)")).toBe(false);
    expect(isOpenableUrl("/relative")).toBe(false);
  });
});
