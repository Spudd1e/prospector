import { normalizeTag, normalizeTags } from "@/types";

export type TagOption = { tag: string; isNew: boolean };

// What the list offers for the typed text: the known tags not already chosen that contain it
// (an exact match first), then the typed tag itself if it doesn't exist yet.
export function tagOptions(known: string[], chosen: string[], query: string): TagOption[] {
  const typed = normalizeTag(query);
  const matches = known
    .filter((tag) => !chosen.includes(tag) && tag.includes(typed))
    .sort((a, b) => Number(b === typed) - Number(a === typed))
    .map((tag) => ({ tag, isNew: false }));
  const isNew = typed !== "" && !known.includes(typed) && !chosen.includes(typed);
  return isNew ? [...matches, { tag: typed, isNew: true }] : matches;
}

export const addTags = (chosen: string[], added: string[]): string[] =>
  normalizeTags([...chosen, ...added]);

// A typed or pasted comma ends a tag; what follows the last one is still being typed.
export function splitTyped(value: string): { done: string[]; rest: string } {
  const parts = value.split(",");
  const rest = parts.pop()!;
  return { done: parts, rest };
}
