import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Chip } from "@/client/components/ui/chip";
import type { IngotSummary } from "@/types";
import { TagList } from "./TagList";

type Props = {
  ingot: IngotSummary;
  // Marks the card as an Ingot, for a list that also holds Nuggets.
  badge?: boolean;
  tagLink?: (tag: string) => string;
  // A control at the card's top right, such as the details button.
  action?: ReactNode;
};

// One Ingot in a list. The title is the link, stretched over the whole card.
export function IngotCard({ ingot, badge, tagLink, action }: Props) {
  return (
    <article className="bg-card hover:border-primary has-[a:focus-visible]:border-primary has-[a:focus-visible]:ring-ring/50 relative flex items-start gap-4 rounded-lg border px-5 py-4 shadow-plate transition-colors has-[a:focus-visible]:ring-[3px]">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-base font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
            <Link
              to={`/vault/${encodeURIComponent(ingot.id)}`}
              className="outline-none after:absolute after:inset-0"
            >
              {ingot.title}
            </Link>
          </h2>
          {badge && <Chip tone="ok">Ingot</Chip>}
        </div>
        {ingot.description && (
          <p className="text-muted-foreground line-clamp-2 text-sm">{ingot.description}</p>
        )}
        <p className="text-muted-foreground text-xs">
          {ingot.sourceCount} {ingot.sourceCount === 1 ? "source" : "sources"}
        </p>
        <TagList tags={ingot.tags} linkTo={tagLink} />
      </div>
      {action}
    </article>
  );
}
