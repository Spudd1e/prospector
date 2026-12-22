import type { TrashEntry } from "@/types";
import { app } from "./index";
import { apiErrorMessage } from "./apiError";

export type TrashResult =
  | { ok: true }
  // `blocked` is the API's 409 (the record's parent is still in the Trash); `missing` its 404
  // (it is no longer in the Trash: purged by the retention sweep, or from another tab).
  | { ok: false; error: string; blocked: boolean; missing: boolean };

// The route doesn't declare 409 in its schema, so Eden's error type omits it: compare as a number.
const failure = (error: { status: unknown; value: unknown }): TrashResult => ({
  ok: false,
  error: apiErrorMessage(error.value),
  blocked: (error.status as number) === 409,
  missing: (error.status as number) === 404,
});

// The Trash, newest first; null if it couldn't be loaded.
const list = async (): Promise<TrashEntry[] | null> => {
  const { data, error } = await app.api.trash.get();
  return error || !Array.isArray(data) ? null : (data as TrashEntry[]);
};

const restore = async (id: string): Promise<TrashResult> => {
  const { error } = await app.api.trash({ id }).restore.post();
  return error ? failure(error) : { ok: true };
};

// Permanent: removes the record and everything deleted with it.
const purge = async (id: string): Promise<TrashResult> => {
  const { error } = await app.api.trash({ id }).delete();
  return error ? failure(error) : { ok: true };
};

export const TrashService = { list, restore, purge };
