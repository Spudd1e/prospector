import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/client/components/ui/button";
import { Chip } from "@/client/components/ui/chip";
import { keepLastGood, type LoadResult } from "@/client/services/loadResult";
import { IngotService } from "@/client/services/ingot.service";
import type { IngotSummary } from "@/types";
import { IngotCard } from "../components/IngotCard";
import { IngotDialog } from "../components/IngotDialog";
import { EmptyState, LoadError, LoadingState } from "../components/StateMessages";

// The Vault: every Ingot, newest first. Ingots are made by smelting Nuggets, so Smelt stands where
// a New button would; a card opens the Ingot, and its details button renames or deletes it.
const smeltButton = (
  <Button asChild>
    <Link to="/smelt">Smelt</Link>
  </Button>
);

export function Vault() {
  const location = useLocation();
  const navigate = useNavigate();
  // Null until the first load answers.
  const [ingots, setIngots] = useState<LoadResult<IngotSummary[]> | null>(null);
  // Bumped by Try again so a retry runs through the effect below.
  const [attempt, setAttempt] = useState(0);

  // A new location key refetches the list (after a dialog saves, or the Trash restores one); a
  // refresh that fails keeps the list already on screen.
  const load = useCallback(async (isCancelled: () => boolean) => {
    const result = await IngotService.loadIngots();
    if (!isCancelled()) setIngots((prev) => keepLastGood(prev, result));
  }, []);
  useEffect(() => {
    let cancelled = false;
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load, location.key, attempt]);

  const changed = () => navigate(location.pathname, { replace: true });

  if (ingots === null) return <LoadingState />;
  if (ingots.status !== "ok") {
    return (
      <LoadError
        message="The Vault could not be loaded."
        onRetry={() => {
          setIngots(null);
          setAttempt((a) => a + 1);
        }}
      />
    );
  }
  if (ingots.data.length === 0) {
    return (
      <EmptyState
        title="The Vault is empty"
        hint="Ingots are made by smelting Nuggets together. Smelt some Nuggets and the Ingot shows up here."
        action={smeltButton}
      />
    );
  }
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 p-6 md:p-10">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-3xl font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
          Vault
        </h1>
        <Chip>
          {ingots.data.length} {ingots.data.length === 1 ? "Ingot" : "Ingots"}
        </Chip>
        <div className="ml-auto">{smeltButton}</div>
      </div>
      <div className="flex flex-col gap-3">
        {ingots.data.map((ingot) => (
          <IngotCard
            key={ingot.id}
            ingot={ingot}
            action={
              <IngotDialog ingot={ingot} onChanged={changed} className="relative z-10 shrink-0" />
            }
          />
        ))}
      </div>
    </div>
  );
}
