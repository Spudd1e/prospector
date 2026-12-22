import { describe, expect, test } from "bun:test";
import { findNuggetIds, nuggetPageId, nuggetPagePath } from "./links";

const ID = "01890a5d-ac96-774b-bcce-b302099a8057";
const OTHER = "01890a5d-ac96-774b-bcce-b302099a8058";
const path = (id: string) => `/shafts/s1/veins/v1/nuggets/${id}`;
const url = `http://localhost:3000${path(ID)}`;
const link = `[Rate limits](${url})`;

test("nuggetPagePath gives the in-app path of a Nugget page only", () => {
  expect(nuggetPagePath(`${url}?a=1#top`)).toBe(path(ID));
  expect(nuggetPagePath(path(ID))).toBe(path(ID));
  for (const other of ["https://example.com", `see ${url}`, `javascript:${path(ID)}`]) {
    expect(nuggetPagePath(other)).toBeNull();
  }
});

test("nuggetPageId gives the id of a Nugget page URL, lowercased", () => {
  expect(nuggetPageId(`${url.replace(ID, ID.toUpperCase())}/#top`)).toBe(ID);
  expect(nuggetPageId("https://example.com")).toBeNull();
});

describe("findNuggetIds", () => {
  test.each([
    ["a Markdown link", link],
    ["a relative link", `[x](${path(ID)})`],
    ["a link with a title", `[x](${url} "title")`],
    ["an angle-bracket destination", `[x](<${url}>)`],
    ["a bare URL ending a sentence", `See ${url}.`],
    ["an autolink on another host", `<https://notes.example:8443${path(ID)}>`],
    ["a URL with a query and fragment", `${url}?a=1#top`],
    ["an uppercase id", url.replace(ID, ID.toUpperCase())],
    ["a URL ending in a slash", `[x](${url}/)`],
  ])("finds %s", (_, text) => {
    expect(findNuggetIds(text)).toEqual([ID]);
  });

  test("lists each target once, in the order first written", () => {
    const text = `${link}\n\n- [b](${path(OTHER)})\n- ${url}`;
    expect(findNuggetIds(text)).toEqual([ID, OTHER]);
  });

  test.each([
    ["another web link", "[x](https://example.com/nuggets/1)"],
    ["a path in prose", `The page is ${path(ID)}`],
    ["an escaped bracket", `\\[x](${path(ID)})`],
    ["a destination with no link text", `see foo](${path(ID)})`],
    ["a longer address", `${url}/edit`],
    ["the old wiki syntax", `[[${ID}|Rate limits]]`],
    ["a code span", `\`${link}\``],
    ["a double-backtick span", `\`\` a \` ${link} \`\``],
    ["a span over two lines", `\`start\n${link}\``],
    ["a fenced block", `\`\`\`md\n${link}\n\`\`\``],
    ["a tilde fence", `~~~\n\`\`\`\n${link}\n~~~`],
    ["an unclosed fence", `\`\`\`\n\n${link}`],
    ["a fence in a list item", `- item\n\n  \`\`\`\n  ${link}\n  \`\`\``],
    ["a fence in a quote", `> \`\`\`\n> ${link}\n> \`\`\``],
  ])("ignores %s", (_, text) => {
    expect(findNuggetIds(text)).toEqual([]);
  });

  test.each([
    ["after a closed fence", `\`\`\`\ncode\n\`\`\`\n${link}`],
    ["after a quoted fence the quote ends", `> \`\`\`\n> code\n\n${link}`],
    ["between code spans", `\`a\` ${link} \`b\``],
    ["after an unmatched backtick", `a \` b ${link}`],
    ["after an escaped backtick", `\\\` ${link} \``],
    ["between stray backticks in separate paragraphs", `a \`\n\n${link}\n\nb \``],
    ["between stray backticks in separate list items", `- a \`\n- ${link}\n- b \``],
    ["under a heading with a stray backtick", `# a \`\n${link} \``],
  ])("finds a link %s", (_, text) => {
    expect(findNuggetIds(text)).toEqual([ID]);
  });

  test("stays fast on hostile content", () => {
    const started = performance.now();
    const long = "a".repeat(300_000);
    for (const text of ["[](".repeat(100_000), "http://".repeat(50_000), `http://${long}`, `[](/shafts/${long}`]) {
      findNuggetIds(text);
    }
    expect(performance.now() - started).toBeLessThan(500);
  });
});
