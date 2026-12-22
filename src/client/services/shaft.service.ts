import type { Shaft, Vein } from "@/types";
import { app } from ".";
import { apiErrorMessage } from "./apiError";
import { failed, toLoadResult, type LoadResult } from "./loadResult";

export type ShaftResult =
  | { ok: true; shaft: Shaft }
  | { ok: false; error: string };

const listShafts = async () => {
  const { data } = await app.api.shafts.get();
  return data;
};

const getVeinsByShaftId = async (shaftId: string) => {
  const { data } = await app.api.veins.get({ query: { shaftId } });
  return data;
};

// The page reads: like the two above, but a failure or a 404 is told apart instead of both
// looking like "no data".
const loadShafts = async (): Promise<LoadResult<Shaft[]>> => {
  try {
    return toLoadResult<Shaft[]>(await app.api.shafts.get());
  } catch {
    return failed();
  }
};

const loadVeins = async (shaftId: string): Promise<LoadResult<Vein[]>> => {
  try {
    return toLoadResult<Vein[]>(await app.api.veins.get({ query: { shaftId } }));
  } catch {
    return failed();
  }
};

const getVein = async (id: string) => {
  const { data, error } = await app.api.veins({ id }).get();
  return error ? null : data;
};

// The mutations keep the API's error text for display.
const createShaft = async (title: string): Promise<ShaftResult> => {
  const { data, error } = await app.api.shafts.post({ title });
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, shaft: data as Shaft };
};

const saveShaft = async (id: string, title: string): Promise<ShaftResult> => {
  const { data, error } = await app.api.shafts({ id }).patch({ title });
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, shaft: data as Shaft };
};

const deleteShaft = async (
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> => {
  const { error } = await app.api.shafts({ id }).delete();
  return error ? { ok: false, error: apiErrorMessage(error.value) } : { ok: true };
};

export const ShaftService = {
  createShaft,
  saveShaft,
  deleteShaft,
  listShafts: listShafts,
  loadShafts,
  loadVeins,
  getVeinsByShaftId,
  getVein,
};
