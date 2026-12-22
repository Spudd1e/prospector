import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Layers } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import { IngotService } from "@/client/services/ingot.service";
import { keepLastGood, type LoadResult } from "@/client/services/loadResult";
import type { IngotSummary } from "@/types";
import { parseVaultPath } from "./breadcrumbPath";

// The Vault in the sidebar, under the mine tree: a flat list of Ingots (they have no parent and no
// children, so it isn't part of the tree). Like the tree, it refetches whenever the page does and
// keeps what it shows if a refresh fails.
export function VaultSection() {
  const location = useLocation();
  const { inVault, ingotId } = parseVaultPath(location.pathname);
  // Null until the first load answers.
  const [ingots, setIngots] = useState<LoadResult<IngotSummary[]> | null>(null);
  // Bumped by Try again so a retry runs through the effect below.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void IngotService.loadIngots().then((result) => {
      if (!cancelled) setIngots((prev) => keepLastGood(prev, result));
    });
    return () => {
      cancelled = true;
    };
  }, [location.key, attempt]);

  return (
    <section aria-labelledby="sidebar-vault-title">
      <h2
        id="sidebar-vault-title"
        className="font-heading text-muted-foreground px-2 pb-2 text-[11px] font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]"
      >
        <Link
          to="/vault"
          aria-current={inVault && !ingotId ? "page" : undefined}
          className="hover:text-sidebar-foreground outline-none focus-visible:underline"
        >
          Vault
        </Link>
      </h2>
      {ingots && ingots.status !== "ok" && (
        <div role="alert" className="flex flex-col items-start gap-2 px-2">
          <p className="text-heat text-sm">The Vault could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </div>
      )}
      {ingots?.status === "ok" && ingots.data.length === 0 && (
        <p className="text-muted-foreground px-2 text-sm">No Ingots yet.</p>
      )}
      {ingots?.status === "ok" && ingots.data.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {ingots.data.map((ingot) => {
            const active = ingot.id === ingotId;
            return (
              <li key={ingot.id}>
                <Link
                  to={`/vault/${encodeURIComponent(ingot.id)}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "hover:bg-sidebar-accent/60 focus-visible:ring-sidebar-ring/50 flex min-h-9 items-center gap-2 rounded-md px-2 text-sm outline-none focus-visible:ring-[3px]",
                    active &&
                      "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]",
                  )}
                >
                  <Layers className="text-highlight size-3.5 shrink-0" />
                  <span className="min-w-0 truncate">{ingot.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
