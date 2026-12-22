import { addTags } from "./tagPicker";

type Fields = { title: string; tags: string[]; shaftId: string; veinId: string };

// Whether Save would change anything, including through text still in the tag field.
export function hasUnsavedChanges(draft: Fields & { tagQuery: string }, saved: Fields): boolean {
  const tags = addTags(draft.tags, [draft.tagQuery]);
  return (
    draft.title !== saved.title ||
    tags.length !== saved.tags.length ||
    tags.some((tag, i) => tag !== saved.tags[i]) ||
    draft.shaftId !== saved.shaftId ||
    draft.veinId !== saved.veinId
  );
}
