import { Link } from "react-router-dom";
import { formatDate } from "@/client/lib/formatDate";
import type { NuggetSummary } from "@/types";
import { TagList } from "./TagList";

type Props = {
  nugget: NuggetSummary;
  // Where the title links; not used in select mode.
  to?: string;
  // Where a tag chip leads; see TagList.
  tagLink?: (tag: string) => string;
  // "Shaft › Vein", for a list that spans Veins.
  location?: string;
  // In select mode the card is picked instead of opened: a checkbox, no link.
  selection?: { selected: boolean; onToggle: () => void };
};

// One Nugget in a Vein's list. The title is the link, stretched over the whole card, so the
// link's accessible name stays the title.
export function NuggetCard({ nugget, to = "", location, selection, tagLink }: Props) {
  return (
    <article
      onClick={selection?.onToggle}
      data-selected={selection?.selected}
      className="data-[selected=true]:border-primary data-[selected=true]:bg-accent bg-card hover:border-primary has-[a:focus-visible]:border-primary has-[a:focus-visible]:ring-ring/50 relative flex items-start gap-4 rounded-lg border px-5 py-4 shadow-plate transition-colors has-[a:focus-visible]:ring-[3px]"
    >
      {selection && (
        <input
          type="checkbox"
          aria-label={`Select ${nugget.title}`}
          checked={selection.selected}
          onChange={selection.onToggle}
          onClick={(e) => e.stopPropagation()}
          className="themed-checkbox mt-1"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="font-heading text-base font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
          {selection ? (
            nugget.title
          ) : (
            <Link to={to} className="outline-none after:absolute after:inset-0">
              {nugget.title}
            </Link>
          )}
        </h2>
        {location && <p className="text-highlight text-xs">{location}</p>}
        {nugget.snippet && (
          <p className="text-muted-foreground line-clamp-2 text-sm">{nugget.snippet}</p>
        )}
        {/* In select mode a chip would lead away from the picks. */}
        <TagList tags={nugget.tags} linkTo={selection ? null : tagLink} />
      </div>
      <time
        dateTime={new Date(nugget.updatedAt).toISOString()}
        className="text-muted-foreground shrink-0 text-xs"
      >
        Updated {formatDate(nugget.updatedAt)}
      </time>
    </article>
  );
}
