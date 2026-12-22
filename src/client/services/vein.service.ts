import type { Vein, VeinUpdateInput } from "@/types";
import { app } from "./index";
import { apiErrorMessage } from "./apiError";
import { failed, toLoadResult, type LoadResult } from "./loadResult";

export type VeinResult =
  | { ok: true; vein: Vein }
  | { ok: false; error: string };

const loadVein = async (id: string): Promise<LoadResult<Vein>> => {
  try {
    return toLoadResult<Vein>(await app.api.veins({ id }).get());
  } catch {
    return failed();
  }
};

// The mutations keep the API's error text for display.
const createVein = async (shaftId: string, title: string): Promise<VeinResult> => {
  const { data, error } = await app.api.veins.post({ shaftId, title });
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, vein: data as Vein };
};

// A new shaftId in the input moves the Vein.
const saveVein = async (id: string, input: VeinUpdateInput): Promise<VeinResult> => {
  const { data, error } = await app.api.veins({ id }).patch(input);
  if (error || !data) return { ok: false, error: apiErrorMessage(error?.value) };
  return { ok: true, vein: data as Vein };
};

const deleteVein = async (
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> => {
  const { error } = await app.api.veins({ id }).delete();
  return error ? { ok: false, error: apiErrorMessage(error.value) } : { ok: true };
};

export const VeinService = { loadVein, createVein, saveVein, deleteVein };
