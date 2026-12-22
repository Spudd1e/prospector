// Mirrors the client routes in src/client/App.tsx.
const enc = encodeURIComponent;

export const routes = {
  root: () => "/",
  home: () => "/home",
  vault: () => "/vault",
  tags: (...tags: string[]) =>
    tags.length ? `/tags?${tags.map((t) => `tag=${enc(t)}`).join("&")}` : "/tags",
  smelt: (veinId?: string) => (veinId ? `/smelt?vein=${enc(veinId)}` : "/smelt"),
  smeltTags: (...tags: string[]) => `/smelt?${tags.map((t) => `tag=${enc(t)}`).join("&")}`,
  ingot: (ingotId: string) => `/vault/${enc(ingotId)}`,
  shaft: (shaftId: string) => `/shafts/${enc(shaftId)}`,
  vein: (shaftId: string, veinId: string) =>
    `${routes.shaft(shaftId)}/veins/${enc(veinId)}`,
  nugget: (shaftId: string, veinId: string, nuggetId: string) =>
    `${routes.vein(shaftId, veinId)}/nuggets/${enc(nuggetId)}`,
};
