import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/client/components/ui/dialog";
import { cn } from "@/client/lib/utils";
import { toggleId } from "@/client/lib/sourceOrder";
import type { LoadResult } from "@/client/services/loadResult";
import { NuggetService } from "@/client/services/nugget.service";
import { ShaftService } from "@/client/services/shaft.service";
import type { NuggetSummary, Shaft, Vein } from "@/types";

export type PickedNugget = { id: string; title: string };

type Props = {
  // Nuggets the Ingot already has: shown, but not pickable again.
  exclude: string[];
  onAdd: (nuggets: PickedNugget[]) => void;
  onClose: () => void;
};

// Browse the mine (Shafts, then Veins, then Nuggets, each loaded when opened) and tick Nuggets to
// add to an Ingot. Search will come with the search epic.
export function NuggetPicker({ exclude, onAdd, onClose }: Props) {
  const [shafts, setShafts] = useState<LoadResult<Shaft[]> | null>(null);
  const [veins, setVeins] = useState<Record<string, LoadResult<Vein[]>>>({});
  const [nuggets, setNuggets] = useState<Record<string, LoadResult<NuggetSummary[]>>>({});
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  // The ticked Nuggets, in the order they were ticked, with their titles for the list.
  const [picked, setPicked] = useState<PickedNugget[]>([]);

  useEffect(() => {
    void ShaftService.loadShafts().then(setShafts);
  }, []);

  const toggleOpen = (key: string, load: () => void) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else {
        next.add(key);
        load();
      }
      return next;
    });
  };
  const loadVeins = (shaftId: string) =>
    void ShaftService.loadVeins(shaftId).then((r) => setVeins((p) => ({ ...p, [shaftId]: r })));
  const loadNuggets = (veinId: string) =>
    void NuggetService.loadVeinNuggets(veinId).then((r) =>
      setNuggets((p) => ({ ...p, [veinId]: r })),
    );

  const tick = (nugget: PickedNugget) =>
    setPicked((list) => {
      const ids = toggleId(
        list.map((n) => n.id),
        nugget.id,
      );
      return ids.map((id) => list.find((n) => n.id === id) ?? nugget);
    });

  const message = (text: string, tone = "text-muted-foreground") => (
    <p className={cn("px-2 py-1 text-xs", tone)}>{text}</p>
  );

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogTitle>Add Nuggets</DialogTitle>
        <div className="max-h-[50vh] overflow-y-auto">
          {shafts &&
            shafts.status !== "ok" &&
            message("The Shafts could not be loaded.", "text-heat")}
          {shafts?.status === "ok" && shafts.data.length === 0 && message("No Shafts yet.")}
          {shafts?.status === "ok" &&
            shafts.data.map((shaft) => (
              <div key={shaft.id}>
                <Disclosure
                  label={shaft.title}
                  level={1}
                  expanded={open.has(`s:${shaft.id}`)}
                  onToggle={() => toggleOpen(`s:${shaft.id}`, () => loadVeins(shaft.id))}
                />
                {open.has(`s:${shaft.id}`) && (
                  <VeinList
                    result={veins[shaft.id]}
                    renderVein={(vein) => (
                      <div key={vein.id}>
                        <Disclosure
                          label={vein.title}
                          level={2}
                          expanded={open.has(`v:${vein.id}`)}
                          onToggle={() => toggleOpen(`v:${vein.id}`, () => loadNuggets(vein.id))}
                        />
                        {open.has(`v:${vein.id}`) && (
                          <NuggetRows
                            result={nuggets[vein.id]}
                            exclude={exclude}
                            picked={picked}
                            onTick={tick}
                            message={message}
                          />
                        )}
                      </div>
                    )}
                    message={message}
                  />
                )}
              </div>
            ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-sm" role="status">
            {picked.length} selected
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" disabled={picked.length === 0} onClick={() => onAdd(picked)}>
              Add {picked.length > 0 ? picked.length : ""}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Disclosure({
  label,
  level,
  expanded,
  onToggle,
}: {
  label: string;
  level: 1 | 2;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onToggle}
      style={{ paddingLeft: `${8 + (level - 1) * 18}px` }}
      className="hover:bg-accent flex min-h-9 w-full items-center gap-2 rounded-md pr-2 text-left text-sm"
    >
      <ChevronRight
        className={cn("size-3.5 shrink-0 transition-transform", expanded && "rotate-90")}
      />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

function VeinList({
  result,
  renderVein,
  message,
}: {
  result: LoadResult<Vein[]> | undefined;
  renderVein: (vein: Vein) => React.ReactNode;
  message: (text: string, tone?: string) => React.ReactNode;
}) {
  if (!result) return null;
  if (result.status !== "ok") return message("The Veins could not be loaded.", "text-heat");
  if (result.data.length === 0) return message("No Veins yet.");
  return <>{result.data.map(renderVein)}</>;
}

function NuggetRows({
  result,
  exclude,
  picked,
  onTick,
  message,
}: {
  result: LoadResult<NuggetSummary[]> | undefined;
  exclude: string[];
  picked: PickedNugget[];
  onTick: (nugget: PickedNugget) => void;
  message: (text: string, tone?: string) => React.ReactNode;
}) {
  if (!result) return null;
  if (result.status !== "ok") return message("The Nuggets could not be loaded.", "text-heat");
  if (result.data.length === 0) return message("No Nuggets yet.");
  return (
    <ul className="pl-10">
      {result.data.map((n) => {
        const already = exclude.includes(n.id);
        return (
          <li key={n.id}>
            <label
              className={cn(
                "hover:bg-accent flex min-h-9 items-center gap-2 rounded-md px-2 text-sm",
                already && "text-muted-foreground",
              )}
            >
              <input
                type="checkbox"
                className="themed-checkbox"
                disabled={already}
                checked={already || picked.some((p) => p.id === n.id)}
                onChange={() => onTick({ id: n.id, title: n.title })}
              />
              <span className="min-w-0 truncate">{n.title}</span>
              {already && <span className="shrink-0 text-xs">Already in this Ingot</span>}
            </label>
          </li>
        );
      })}
    </ul>
  );
}
