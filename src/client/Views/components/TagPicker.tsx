import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Chip } from "@/client/components/ui/chip";
import { Input } from "@/client/components/ui/input";
import { addTags, splitTyped, tagOptions } from "@/client/lib/tagPicker";
import { cn } from "@/client/lib/utils";

type Props = {
  id: string;
  // The chosen tags.
  value: string[];
  onChange: (tags: string[]) => void;
  // The text being typed; held by the form so it isn't lost on Save or close.
  query: string;
  onQueryChange: (query: string) => void;
  // The tags already in use.
  known: string[];
  // False to only pick from the known tags, as when filtering by them.
  creatable?: boolean;
};

// A small combobox: chosen tags as removable chips, and an input that searches the tags in use or
// (unless `creatable` is false) creates a new one. While its list is open `aria-expanded` is true, which the surrounding flyover
// reads so that Escape closes the list first.
export function TagPicker({
  id,
  value,
  onChange,
  query,
  onQueryChange,
  known,
  creatable = true,
}: Props) {
  const [open, setOpen] = useState(false);
  // -1 means nothing is highlighted, so Enter submits the form as usual.
  const [active, setActive] = useState(-1);
  const options = tagOptions(known, value, query).filter((o) => creatable || !o.isNew);
  const expanded = open && options.length > 0;
  const current = expanded ? Math.min(active, options.length - 1) : -1;
  const listId = `${id}-options`;
  const highlighted = useRef<HTMLLIElement>(null);

  // Only when the highlight moves, so typing doesn't scroll the panel.
  useEffect(() => {
    highlighted.current?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const add = (tags: string[], rest = "") => {
    onChange(addTags(value, tags));
    onQueryChange(rest);
    setActive(rest ? 0 : -1);
    // A filter's list gets out of the way of the results it just changed.
    if (!creatable) setOpen(false);
  };

  const type = (text: string) => {
    const { done, rest } = creatable ? splitTyped(text) : { done: [], rest: text };
    setOpen(true);
    if (done.length) return add(done, rest);
    onQueryChange(text);
    setActive(text.trim() ? 0 : -1);
  };

  const keyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!expanded) return setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      const from = current === -1 && step === -1 ? 0 : current;
      setActive((from + step + options.length) % options.length);
    } else if (e.key === "Enter") {
      const option = options[current];
      if (option) {
        e.preventDefault();
        add([option.tag]);
      } else if (creatable && query.trim()) {
        e.preventDefault();
        add([query]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <ul aria-label="Chosen" className="flex flex-wrap gap-2">
          {value.map((tag) => (
            <li key={tag}>
              <Chip className="gap-1">
                {tag}
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => onChange(value.filter((t) => t !== tag))}
                >
                  <X className="size-3" />
                </button>
              </Chip>
            </li>
          ))}
        </ul>
      )}
      {/* The input and its list share one box, so the list reads as part of the field. */}
      <div
        className={cn(
          "border-input bg-sunk focus-within:border-ring focus-within:ring-ring/50 rounded-md border focus-within:ring-[3px]",
          creatable ? "overflow-hidden" : "relative",
          !creatable && expanded && "rounded-b-none",
        )}
      >
        <Input
          id={id}
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={current >= 0 ? `${listId}-${current}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          className="rounded-none border-0 focus-visible:ring-0"
          value={query}
          onChange={(e) => type(e.target.value)}
          onKeyDown={keyDown}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
        />
        {expanded && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Tag suggestions"
            // Keeps focus in the input, so using the list or its scrollbar doesn't blur and close it.
            onMouseDown={(e) => e.preventDefault()}
            className={cn(
              "border-border max-h-48 overflow-y-auto border-t",
              // Over the page, not pushing it: otherwise closing on a click elsewhere would move
              // what was being clicked. In the details form the list sits in the flow.
              !creatable &&
                "bg-sunk border-ring shadow-plate absolute -inset-x-px top-full z-20 rounded-b-md border",
            )}
          >
            {options.map((option, i) => (
              <li
                key={option.tag}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === current}
                className={cn(
                  "hover:bg-accent hover:text-accent-foreground cursor-pointer px-3 py-2 text-sm",
                  i === current && "bg-accent text-accent-foreground",
                )}
                onClick={() => add([option.tag])}
                ref={i === current ? highlighted : undefined}
              >
                {option.isNew ? `Create "${option.tag}"` : option.tag}
              </li>
            ))}
          </ul>
        )}
      </div>
      {!creatable && query.trim() !== "" && options.length === 0 && (
        <p role="status" className="text-muted-foreground text-xs">
          No tag matches.
        </p>
      )}
    </div>
  );
}
