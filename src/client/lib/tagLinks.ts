import { normalizeTags } from "@/types";

// The tag page keeps its selection in the address, as repeated `tag` parameters.
// A comma typed into the address separates tags, as it does everywhere else.
export const tagsFromParams = (params: URLSearchParams): string[] =>
  normalizeTags(params.getAll("tag").flatMap((value) => value.split(",")));

export function tagPath(tags: string[]): string {
  const query = new URLSearchParams(tags.map((tag) => ["tag", tag])).toString();
  return query ? `/tags?${query}` : "/tags";
}

// Where a chip leads: to its tag alone, or (on the tag page) added to what is already chosen.
export const addTagPath = (chosen: string[], tag: string): string =>
  tagPath(normalizeTags([...chosen, tag]));
