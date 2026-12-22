export type MarkdownFeature = { name: string; syntax: string };
export type MarkdownCategory = { title: string; features: MarkdownFeature[] };

// What the editor handles today, shown by the help dialog. Keep in step with the live preview
// (extensions/livePreview.ts); tables and images aren't supported yet (PRSP-69).
export const MARKDOWN_FEATURES: MarkdownCategory[] = [
  {
    title: "Text",
    features: [
      { name: "Bold", syntax: "**bold**" },
      { name: "Italic", syntax: "*italic*" },
      { name: "Inline code", syntax: "`code`" },
    ],
  },
  {
    title: "Structure",
    features: [
      { name: "Headings (levels 1 to 6)", syntax: "# Heading 1\n## Heading 2" },
      { name: "Blockquote", syntax: "> Quoted text" },
      { name: "Horizontal rule", syntax: "---" },
    ],
  },
  {
    title: "Lists",
    features: [
      { name: "Bulleted list", syntax: "- Item" },
      { name: "Numbered list", syntax: "1. Item" },
      { name: "Task list", syntax: "- [ ] To do\n- [x] Done" },
    ],
  },
  {
    title: "Code",
    features: [{ name: "Fenced code block", syntax: "```ts\nconst a = 1;\n```" }],
  },
  {
    title: "Links",
    features: [
      { name: "Link", syntax: "[text](https://example.com)" },
      { name: "Link to a Nugget", syntax: "[text](/shafts/…/nuggets/…)" },
      { name: "Link to a heading", syntax: "[text](/shafts/…/nuggets/…#heading)" },
    ],
  },
];
