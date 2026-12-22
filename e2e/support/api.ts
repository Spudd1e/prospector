import { expect, type APIRequestContext, type Page } from "@playwright/test";
import type { Ingot, Nugget, Shaft, Vein } from "@/types";

// Resolves once the page has received a response for an /api path. Start it
// before the action that triggers the request, then await it after.
export function waitForApi(page: Page, path: string) {
  return page.waitForResponse((res) =>
    new URL(res.url()).pathname === `/api${path}`,
  );
}

// Seeds data through the public API so tests exercise the real server path.
// Titles get a unique suffix so parallel tests never collide.

export function uniqueTitle(prefix: string): string {
  return `${prefix} ${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function post<T>(
  request: APIRequestContext,
  path: string,
  data: object,
): Promise<T> {
  const res = await request.post(path, { data });
  expect(res.ok(), `POST ${path} -> ${res.status()}`).toBeTruthy();
  return (await res.json()) as T;
}

async function del(request: APIRequestContext, path: string): Promise<void> {
  const res = await request.delete(path);
  expect(res.ok(), `DELETE ${path} -> ${res.status()}`).toBeTruthy();
}

export function createApi(request: APIRequestContext) {
  const api = {
    // Moves a record to the Trash (soft delete).
    deleteNugget: (id: string) => del(request, `/api/nuggets/${id}`),
    deleteVein: (id: string) => del(request, `/api/veins/${id}`),
    deleteShaft: (id: string) => del(request, `/api/shafts/${id}`),

    // Brings a deleted record back from the Trash.
    restore: (id: string) => post(request, `/api/trash/${id}/restore`, {}),
    async moveNugget(id: string, veinId: string) {
      const res = await request.patch(`/api/nuggets/${id}`, { data: { veinId } });
      expect(res.ok(), `PATCH nugget -> ${res.status()}`).toBeTruthy();
    },

    async setContent(id: string, content: string) {
      const res = await request.patch(`/api/nuggets/${id}`, { data: { content } });
      expect(res.ok(), `PATCH nugget -> ${res.status()}`).toBeTruthy();
    },

    createShaft: (title = uniqueTitle("Shaft")) =>
      post<Shaft>(request, "/api/shafts", { title }),

    createVein: (shaftId: string, title = uniqueTitle("Vein")) =>
      post<Vein>(request, "/api/veins", { title, shaftId }),

    createNugget: (
      veinId: string,
      title = uniqueTitle("Nugget"),
      content = "",
      tags: string[] = [],
    ) => post<Nugget>(request, "/api/nuggets", { title, veinId, content, tags }),

    // Smelts the given Nuggets, in order, into an Ingot in the Vault.
    createIngot: (nuggetIds: string[], title = uniqueTitle("Ingot"), description?: string) =>
      post<Ingot>(request, "/api/ingots", { title, nuggetIds, ...(description ? { description } : {}) }),

    deleteIngot: (id: string) => del(request, `/api/ingots/${id}`),

    // A full shaft > vein > nugget chain.
    async seedHierarchy() {
      const shaft = await api.createShaft();
      const vein = await api.createVein(shaft.id);
      const nugget = await api.createNugget(vein.id);
      return { shaft, vein, nugget };
    },
  };
  return api;
}

export type Api = ReturnType<typeof createApi>;
export type Hierarchy = Awaited<ReturnType<Api["seedHierarchy"]>>;
