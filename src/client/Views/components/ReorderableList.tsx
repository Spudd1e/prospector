import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { moveItem } from "@/client/lib/sourceOrder";

type Props<T> = {
  items: T[];
  getId: (item: T) => string;
  // Names an item for the buttons' accessible labels ("Move <label> up").
  getLabel: (item: T) => string;
  // What the row shows; defaults to the label.
  render?: (item: T) => ReactNode;
  onChange: (items: T[]) => void;
  // When given, each row also gets a Remove button.
  onRemove?: (item: T) => void;
  ariaLabel: string;
};

// An ordered list a person can rearrange by dragging a row or with Move up / Move down buttons
// (the buttons are the keyboard path). Used to order the Nuggets of an Ingot.
export function ReorderableList<T>({
  items,
  getId,
  getLabel,
  render,
  onChange,
  onRemove,
  ariaLabel,
}: Props<T>) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const move = (from: number, to: number) => onChange(moveItem(items, from, to));

  return (
    <ol aria-label={ariaLabel} className="flex flex-col gap-1.5">
      {items.map((item, i) => {
        const label = getLabel(item);
        return (
          <li
            key={getId(item)}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", getId(item));
              e.dataTransfer.effectAllowed = "move";
              setDragFrom(i);
            }}
            onDragOver={(e) => dragFrom !== null && e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (dragFrom !== null) move(dragFrom, i);
              setDragFrom(null);
            }}
            onDragEnd={() => setDragFrom(null)}
            className="bg-sunk flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm"
          >
            <GripVertical className="text-muted-foreground size-4 shrink-0 cursor-grab" />
            <span className="min-w-0 flex-1 truncate">{render ? render(item) : label}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move ${label} up`}
              disabled={i === 0}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move ${label} down`}
              disabled={i === items.length - 1}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown />
            </Button>
            {onRemove && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${label}`}
                onClick={() => onRemove(item)}
              >
                <X />
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
