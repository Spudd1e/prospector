import { app } from "./index";

// The tags in use, or null if they couldn't be loaded.
const listTags = async (): Promise<string[] | null> => {
  try {
    const { data, error } = await app.api.tags.get();
    return !error && Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
};

export const TagService = { listTags };
