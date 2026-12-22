import { useState } from "react";
import { useUnsavedWork } from "@/client/lib/useUnsavedWork";
import { Plus } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { IngotService } from "@/client/services/ingot.service";
import type { Ingot, IngotSource } from "@/types";
import { NuggetPicker, type PickedNugget } from "./NuggetPicker";
import { ReorderableList } from "./ReorderableList";

// One row of the draft: a source as it stands, or a Nugget just picked to be added.
type Draft = { nuggetId: string; title?: string; state: IngotSource["state"] };

const toDraft = (s: IngotSource): Draft => ({
  nuggetId: s.nuggetId,
  title: s.title,
  state: s.state,
});

const labelOf = (d: Draft, i: number) =>
  d.title ?? (d.state === "trashed" ? `deleted Nugget ${i + 1}` : `missing Nugget ${i + 1}`);

type Props = {
  ingot: Ingot;
  onCancel: () => void;
  // The saved Ingot, with its sources resolved again.
  onSaved: (ingot: Ingot) => void;
};

// Resmelt: reorder the sources, remove some (a deleted or missing Nugget too), add Nuggets from
// anywhere in the mine, then save the whole list or cancel.
export function ResmeltEditor({ ingot, onCancel, onSaved }: Props) {
  const [items, setItems] = useState<Draft[]>(() => ingot.sources.map(toDraft));
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useUnsavedWork(
    () =>
      items.length !== ingot.sources.length ||
      items.some((d, i) => d.nuggetId !== ingot.sources[i]!.nuggetId),
  );

  // Labels carry the position, so a placeholder's buttons are told apart.
  const labelled = items.map((d, i) => ({ ...d, label: labelOf(d, i) }));

  const add = (picked: PickedNugget[]) => {
    setItems((list) => [
      ...list,
      ...picked
        .filter((p) => !list.some((d) => d.nuggetId === p.id))
        .map((p): Draft => ({ nuggetId: p.id, title: p.title, state: "live" })),
    ]);
    setPicking(false);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    const result = await IngotService.saveSources(
      ingot.id,
      items.map((d) => d.nuggetId),
    );
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.ingot);
  };

  return (
    <section aria-label="Resmelt" className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        Drag the rows or use the arrows to reorder, remove sources, or add Nuggets from anywhere in
        the mine. Nothing changes until you save.
      </p>
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">No sources. Add some Nuggets.</p>
      ) : (
        <ReorderableList
          ariaLabel="Sources in order"
          items={labelled}
          getId={(d) => d.nuggetId}
          getLabel={(d) => d.label}
          render={(d) => (
            <span className={d.title ? undefined : "text-muted-foreground italic"}>{d.label}</span>
          )}
          onChange={(next) => setItems(next.map(({ label: _label, ...d }) => d))}
          onRemove={(d) => setItems((list) => list.filter((x) => x.nuggetId !== d.nuggetId))}
        />
      )}
      {error && (
        <p role="alert" className="text-heat text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setPicking(true)}>
          <Plus /> Add Nuggets
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={save}>
            Save
          </Button>
        </div>
      </div>
      {picking && (
        <NuggetPicker
          exclude={items.map((d) => d.nuggetId)}
          onAdd={add}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}
