import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Layers } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Chip } from "@/client/components/ui/chip";
import { Input } from "@/client/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import {
  SORTS,
  SORT_LABELS,
  loadSort,
  parseSort,
  saveSort,
  visibleNuggets,
} from "@/client/lib/nuggetList";
import { smeltPath } from "@/client/lib/smeltSearch";
import { toggleId } from "@/client/lib/sourceOrder";
import type { NuggetSummary } from "@/types";
import { NewNuggetButton } from "./NewNuggetButton";
import { NuggetCard } from "./NuggetCard";
import { LoadError } from "./StateMessages";
import { useVeinFilter } from "./useVeinFilter";
import type { SmeltState } from "../pages/Smelt";

type Props = {
  shaftId: string;
  veinId: string;
  title: string;
  // Null while the list is loading.
  nuggets: NuggetSummary[] | null;
};

// A Vein's page: its Nuggets as cards, with a filter and a sort.
export function VeinOverview({ shaftId, veinId, title, nuggets }: Props) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(loadSort);
  // Select mode picks Nuggets (in click order) to smelt into an Ingot.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const navigate = useNavigate();
  const chosen = useMemo(
    () =>
      selected.flatMap((id) => {
        const nugget = nuggets?.find((n) => n.id === id);
        return nugget ? [nugget] : [];
      }),
    [selected, nuggets],
  );
  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };
  const filter = useVeinFilter(veinId, query, nuggets);
  const shown = useMemo(
    () => (nuggets ? visibleNuggets(nuggets, filter.ids, sort) : []),
    [nuggets, filter.ids, sort],
  );
  const enc = encodeURIComponent;
  const veinPath = `/shafts/${enc(shaftId)}/veins/${enc(veinId)}`;

  const smelt = () => {
    const state: SmeltState = { from: veinPath, selected: chosen.map((n) => n.id) };
    navigate(smeltPath(veinId), { state });
  };

  const chooseSort = (value: string) => {
    const next = parseSort(value);
    setSort(next);
    saveSort(next);
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 p-6 md:p-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-heading text-3xl font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
            {title}
          </h1>
          {nuggets && (
            <Chip>
              {nuggets.length} {nuggets.length === 1 ? "Nugget" : "Nuggets"}
            </Chip>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* In select mode the Smelt button beside the count takes over. */}
          {!selecting && (
            <Button type="button" variant="outline" onClick={smelt}>
              <Layers /> Smelt
            </Button>
          )}
          <NewNuggetButton shaftId={shaftId} veinId={veinId} />
        </div>
      </div>

      {nuggets === null ? null : nuggets.length === 0 ? (
        <p className="text-muted-foreground text-sm">No nuggets in this vein yet.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="search"
              aria-label="Filter this Vein"
              placeholder="Filter this Vein"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="max-w-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={selecting}
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
              className="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
            >
              Select
            </Button>
            <Select value={sort} onValueChange={chooseSort}>
              <SelectTrigger aria-label="Sort" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORTS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {SORT_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selecting && (
            <div className="flex flex-wrap items-center gap-3" role="status">
              <span className="text-muted-foreground text-sm">
                {chosen.length === 0
                  ? "Pick the Nuggets to smelt into an Ingot."
                  : `${chosen.length} ${chosen.length === 1 ? "Nugget" : "Nuggets"} selected`}
              </span>
              <Button
                type="button"
                size="sm"
                disabled={chosen.length === 0}
                onClick={smelt}
              >
                <Layers /> Smelt
              </Button>
            </div>
          )}
          {filter.failed && (
            <LoadError message="The Vein could not be filtered." onRetry={filter.retry} />
          )}
          {shown.length === 0 ? (
            <p className="text-muted-foreground text-sm">No nuggets match “{filter.answered}”.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {shown.map((nugget) => (
                <li key={nugget.id}>
                  <NuggetCard
                    nugget={nugget}
                    to={`${veinPath}/nuggets/${enc(nugget.id)}`}
                    selection={
                      selecting
                        ? {
                            selected: selected.includes(nugget.id),
                            onToggle: () => setSelected((ids) => toggleId(ids, nugget.id)),
                          }
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
