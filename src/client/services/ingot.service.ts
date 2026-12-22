import type { Ingot, IngotQuery, IngotSearchPage, IngotSummary, IngotUpdateInput } from "@/types";
import { app } from "./index";
import { apiErrorMessage } from "./apiError";
import { failed, toLoadResult, type LoadResult } from "./loadResult";

export type IngotResult = { ok: true; ingot: Ingot } | { ok: false; error: string };

// The page read: a failure is told apart from an empty Vault.
const loadIngots = async (): Promise<LoadResult<IngotSummary[]>> => {
  try {
    return toLoadResult<IngotSummary[]>(await app.api.ingots.get());
  } catch {
    return failed();
  }
};

// Ingots by their combined tags, a batch at a time.
const searchIngots = async (query: IngotQuery): Promise<LoadResult<IngotSearchPage>> => {
  try {
    return toLoadResult<IngotSearchPage>(await app.api.ingots.search.get({ query }));
  } catch {
    return failed();
  }
};

// One Ingot with its sources resolved; a 404 is told apart from a failed load.
const loadIngot = async (id: string): Promise<LoadResult<Ingot>> => {
  try {
    return toLoadResult<Ingot>(await app.api.ingots({ id }).get());
  } catch {
    return failed();
  }
};

// The mutations keep the API's error text for display.
const createIngot = async (
  title: string,
  nuggetIds: string[],
  description?: string,
): Promise<IngotResult> => {
  const { data, error } = await app.api.ingots.post({ title, nuggetIds, description });
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, ingot: data as Ingot };
};

const saveIngot = async (id: string, input: IngotUpdateInput): Promise<IngotResult> => {
  const { data, error } = await app.api.ingots({ id }).patch(input);
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, ingot: data as Ingot };
};

// The resmelt: the whole ordered source list.
const saveSources = async (id: string, nuggetIds: string[]): Promise<IngotResult> => {
  const { data, error } = await app.api.ingots({ id }).sources.put({ nuggetIds });
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, ingot: data as Ingot };
};

const deleteIngot = async (id: string): Promise<{ ok: true } | { ok: false; error: string }> => {
  const { error } = await app.api.ingots({ id }).delete();
  return error ? { ok: false, error: apiErrorMessage(error.value) } : { ok: true };
};

export const IngotService = { loadIngots, searchIngots, loadIngot, createIngot, saveSources, saveIngot, deleteIngot };
