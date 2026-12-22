import { expect, test } from "bun:test";
import { findHeading, findHeadings } from "./headings";

const slugs = (markdown: string) => findHeadings(markdown).map((h) => h.slug);

test.each([
  ["# Rate limits", "rate-limits"],
  ["## What's new? (v2)", "whats-new-v2"],
  ["### **Bold** and `code`", "bold-and-code"],
  ["# [Named](https://example.com) link ##", "named-link"],
  ["# snake_case - dashed", "snake_case---dashed"],
  ["# Café déjà vu", "café-déjà-vu"],
  ["# a \\* b", "a-b"],
  ["Setext title\n===", "setext-title"],
  ["> ## Quoted", "quoted"],
])("%p has the slug %p", (markdown, slug) => {
  expect(slugs(markdown)).toEqual([slug]);
});

test("numbers repeats in document order, without reusing a written slug", () => {
  expect(slugs("# Intro\n## Intro 2\n## Intro\n## Intro")).toEqual([
    "intro",
    "intro-2",
    "intro-3",
    "intro-4",
  ]);
});

test("ignores headings in code and headings with nothing to name them", () => {
  expect(slugs("```\n# not one\n```\n\n    # nor this\n\n# ???\n\n#\n\n#nospace")).toEqual([]);
});

test("finds a heading by an encoded or differently cased fragment", () => {
  const markdown = "text\n\n# Café menu";

  expect(findHeading(markdown, "caf%C3%A9-menu")?.from).toBe(6);
  expect(findHeading(markdown, "Café-Menu")?.text).toBe("Café menu");
  expect(findHeading(markdown, "gone")).toBeNull();
  expect(findHeading(markdown, "%")).toBeNull();
});
