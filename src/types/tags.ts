// One rule for how a tag is written, shared by the server (on save) and the client (while typing).

// Lowercase, trimmed, with spaces turned into a hyphen: "API Design" becomes "api-design".
export const normalizeTag = (tag: string): string =>
  tag.trim().toLowerCase().replace(/[\s-]*\s[\s-]*/g, "-");

// Normalises a list, dropping empty and repeated tags and keeping the first-seen order.
export const normalizeTags = (tags: string[]): string[] => [
  ...new Set(tags.map(normalizeTag).filter(Boolean)),
];
