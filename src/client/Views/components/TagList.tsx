import { Link } from "react-router-dom";
import { Chip } from "@/client/components/ui/chip";
import { tagPath } from "@/client/lib/tagLinks";
import { cn } from "@/client/lib/utils";

type Props = {
  tags: string[];
  // Where a chip leads; by default the tag page for that tag. Null leaves the chips as plain text,
  // for places where leaving would lose work.
  linkTo?: ((tag: string) => string) | null;
  className?: string;
};

// A node's tags as chips.
export function TagList({ tags, linkTo = (tag) => tagPath([tag]), className }: Props) {
  if (tags.length === 0) return null;
  return (
    <ul aria-label="Tags" className={cn("flex flex-wrap gap-2", className)}>
      {tags.map((tag) => (
        <li key={tag}>
          {linkTo ? (
            // Above a card's stretched title link.
            <Link
              to={linkTo(tag)}
              className="focus-visible:ring-ring/50 relative z-10 rounded-md outline-none focus-visible:ring-[3px]"
            >
              <Chip className="hover:border-primary">{tag}</Chip>
            </Link>
          ) : (
            <Chip>{tag}</Chip>
          )}
        </li>
      ))}
    </ul>
  );
}
