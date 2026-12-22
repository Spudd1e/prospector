import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Waypoints } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/client/components/ui/sheet";
import { keepLastGood, type LoadResult } from "@/client/services/loadResult";
import { NuggetService, type IngotRef } from "@/client/services/nugget.service";
import type { IncomingLink } from "@/types";
import { LoadError, LoadingState } from "./StateMessages";

type Uses = { linkedFrom: IncomingLink[]; ingots: IngotRef[] };

const enc = encodeURIComponent;
const nuggetPath = ({ shaftId, veinId, id }: IncomingLink) =>
  `/shafts/${enc(shaftId)}/veins/${enc(veinId)}/nuggets/${enc(id)}`;

async function loadUses(nuggetId: string): Promise<LoadResult<Uses>> {
  const [links, ingots] = await Promise.all([
    NuggetService.loadLinks(nuggetId),
    NuggetService.loadIngots(nuggetId),
  ]);
  if (links.status !== "ok") return links;
  if (ingots.status !== "ok") return ingots;
  // A Nugget linking to itself isn't a use of it.
  const linkedFrom = links.data.incoming.filter((link) => link.id !== nuggetId);
  return { status: "ok", data: { linkedFrom, ingots: ingots.data } };
}

// "Used in N" button plus flyover: the Nuggets that link to this one and the Ingots it is smelted
// into. Kept out of the page itself, as either list can grow long.
export function UsedInFlyover({ nuggetId }: { nuggetId: string }) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<LoadResult<Uses> | null>(null);
  // Bumped on opening and by Try again, so both run through the effect below.
  const [reads, setReads] = useState(0);
  const read = () => setReads((n) => n + 1);

  // Read with the page for the count, again with a new location key (a delete, restore or save in a
  // dialog) and when the flyover opens.
  useEffect(() => {
    let cancelled = false;
    void loadUses(nuggetId).then((next) => {
      if (!cancelled) setResult((prev) => keepLastGood(prev, next));
    });
    return () => {
      cancelled = true;
    };
  }, [nuggetId, location.key, reads]);

  const uses = result?.status === "ok" ? result.data : null;
  const close = () => setOpen(false);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) read();
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <Waypoints /> Used in{uses && ` ${uses.linkedFrom.length + uses.ingots.length}`}
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Used in</SheetTitle>
        </SheetHeader>
        <SheetBody>
          {result === null ? (
            <LoadingState />
          ) : !uses ? (
            <LoadError
              message="Where this Nugget is used could not be loaded."
              onRetry={() => {
                setResult(null);
                read();
              }}
            />
          ) : uses.linkedFrom.length === 0 && uses.ingots.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Not used anywhere yet. Link to it from another Nugget, or smelt it into an Ingot.
            </p>
          ) : (
            <>
              <Section title="Linked from" count={uses.linkedFrom.length}>
                {uses.linkedFrom.map((link) => (
                  <li key={link.id}>
                    <Entry to={nuggetPath(link)} onClick={close}>
                      {link.title}
                    </Entry>
                  </li>
                ))}
              </Section>
              <Section title="Smelted into" count={uses.ingots.length}>
                {uses.ingots.map((ingot) => (
                  <li key={ingot.id}>
                    <Entry to={`/vault/${enc(ingot.id)}`} onClick={close}>
                      {ingot.title}
                    </Entry>
                  </li>
                ))}
              </Section>
            </>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 text-sm">
      <h3 id={id} className="text-muted-foreground text-xs uppercase tracking-wide">
        {title} ({count})
      </h3>
      {count === 0 ? (
        <p className="text-muted-foreground">None.</p>
      ) : (
        <ul className="flex flex-col gap-2">{children}</ul>
      )}
    </section>
  );
}

function Entry({ to, onClick, children }: { to: string; onClick: () => void; children: ReactNode }) {
  return (
    <Link
      to={to}
      // Opening in a new tab or window leaves this page as it was.
      onClick={(e) => !(e.ctrlKey || e.metaKey || e.shiftKey) && onClick()}
      className="text-highlight hover:underline"
    >
      {children}
    </Link>
  );
}
