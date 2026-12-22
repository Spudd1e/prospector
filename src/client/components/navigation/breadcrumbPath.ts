export type BreadcrumbPath = {
  shaftId: string | null;
  veinId: string | null;
  nuggetId: string | null;
};

// Parses /shafts/:shaftId/veins/:veinId/nuggets/:nuggetId (any prefix of it).
// Deeper IDs are only kept when every parent level is present.
export function parseBreadcrumbPath(pathname: string): BreadcrumbPath {
  const [s0, shaftId, s2, veinId, s4, nuggetId] = pathname
    .split("/")
    .filter(Boolean)
    .map(safeDecode);

  const shaft = s0 === "shafts" && shaftId ? shaftId : null;
  const vein = shaft && s2 === "veins" && veinId ? veinId : null;
  const nugget = vein && s4 === "nuggets" && nuggetId ? nuggetId : null;

  return { shaftId: shaft, veinId: vein, nuggetId: nugget };
}

// A malformed escape like "%E0" would make decodeURIComponent throw and crash the header.
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export type VaultPath = { inVault: boolean; ingotId: string | null };

// Parses /vault and /vault/:ingotId. The Vault sits outside the Shaft > Vein > Nugget path above.
export function parseVaultPath(pathname: string): VaultPath {
  const [first, ingotId] = pathname.split("/").filter(Boolean).map(safeDecode);
  if (first !== "vault") return { inVault: false, ingotId: null };
  return { inVault: true, ingotId: ingotId ?? null };
}
