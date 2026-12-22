import type { Nugget, NuggetLinks, NuggetPage, NuggetQuery, NuggetSummary, NuggetUpdateInput } from "@/types";
import { app } from "./index";
import { apiErrorMessage } from "./apiError";
import { failed, toLoadResult, type LoadResult } from "./loadResult";

export type NuggetResult =
  | { ok: true; nugget: Nugget }
  | { ok: false; error: string };

// The page reads: a failure or a 404 is told apart instead of both looking like "no data".
const loadVeinNuggets = async (id: string): Promise<LoadResult<NuggetSummary[]>> => {
  try {
    return toLoadResult<NuggetSummary[]>(await app.api.veins({ id }).nuggets.get());
  } catch {
    return failed();
  }
};

const loadNugget = async (id: string): Promise<LoadResult<Nugget>> => {
  try {
    return toLoadResult<Nugget>(await app.api.nuggets({ id }).get());
  } catch {
    return failed();
  }
};

// Nuggets across all Veins, a batch at a time.
const searchNuggets = async (query: NuggetQuery): Promise<LoadResult<NuggetPage>> => {
  try {
    return toLoadResult<NuggetPage>(await app.api.nuggets.get({ query }));
  } catch {
    return failed();
  }
};

// A Nugget's Ingots: the live Ingots it is a source of.
export type IngotRef = { id: string; title: string };
const loadIngots = async (id: string): Promise<LoadResult<IngotRef[]>> => {
  try {
    return toLoadResult<IngotRef[]>(await app.api.nuggets({ id }).ingots.get());
  } catch {
    return failed();
  }
};

// What a Nugget links to and which Nuggets link to it.
const loadLinks = async (id: string): Promise<LoadResult<NuggetLinks>> => {
  try {
    return toLoadResult<NuggetLinks>(await app.api.nuggets({ id }).links.get());
  } catch {
    return failed();
  }
};

const getNugget = async (id: string) => {
  const { data, error } = await app.api.nuggets({ id }).get();
  return error ? null : data;
};

const updateNugget = async (id: string, input: NuggetUpdateInput) => {
  const { data, error } = await app.api.nuggets({ id }).patch(input);
  return error ? null : data;
};

// Like updateNugget, but keeps the API's error text for display.
const saveNugget = async (
  id: string,
  input: NuggetUpdateInput,
): Promise<NuggetResult> => {
  const { data, error } = await app.api.nuggets({ id }).patch(input);
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, nugget: data as Nugget };
};

const createNugget = async (
  veinId: string,
  title = "Untitled",
): Promise<NuggetResult> => {
  const { data, error } = await app.api.nuggets.post({
    title,
    veinId,
    content: "",
    tags: [],
  });
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, nugget: data as Nugget };
};

const deleteNugget = async (
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> => {
  const { error } = await app.api.nuggets({ id }).delete();
  return error ? { ok: false, error: apiErrorMessage(error.value) } : { ok: true };
};

export const NuggetService = {
  createNugget,
  saveNugget,
  deleteNugget,
  loadVeinNuggets,
  searchNuggets,
  loadNugget,
  loadIngots,
  loadLinks,
  getNugget,
  updateNugget,
};
