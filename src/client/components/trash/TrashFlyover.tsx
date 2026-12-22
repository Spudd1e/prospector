import { useCallback, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Chip } from "@/client/components/ui/chip";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/client/components/ui/sheet";
import { formatDate } from "@/client/lib/formatDate";
import {
  contentsLabel,
  kindLabel,
  locationLabel,
  restoreBlockedMessage,
} from "@/client/lib/trash";
import { TrashService } from "@/client/services/trash.service";
import type { TrashEntry } from "@/types";

type View =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; entries: TrashEntry[] };

type Props = {
  // Called after a restore, so the page behind can refetch what came back.
  onChanged?: () => void;
};

// Header button plus right-hand flyover listing what was deleted: restore it, or delete it
// for good (after a confirmation).
export function TrashFlyover({ onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ status: "loading" });
  // The one row with an action in flight; every row is locked meanwhile.
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  // Only the newest list response is used, so a slow older one can't bring a row back.
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const entries = await TrashService.list();
    if (seq !== loadSeq.current) return;
    setView(entries ? { status: "ready", entries } : { status: "error" });
  }, []);

  const show = () => {
    setView({ status: "loading" });
    setConfirmId(null);
    setRowError(null);
    setOpen(true);
    void load();
  };

  const entries = view.status === "ready" ? view.entries : [];
  const busy = busyId !== null;

  const restore = async (entry: TrashEntry) => {
    setBusyId(entry.id);
    setRowError(null);
    const result = await TrashService.restore(entry.id);
    if (!result.ok) {
      if (result.missing) await load();
      else
        setRowError({
          id: entry.id,
          message: result.blocked
            ? restoreBlockedMessage(
                entry,
                entries.map((e) => e.id),
              )
            : result.error,
        });
      setBusyId(null);
      return;
    }
    await load();
    setBusyId(null);
    onChanged?.();
  };

  const purge = async (entry: TrashEntry) => {
    setBusyId(entry.id);
    setRowError(null);
    const result = await TrashService.purge(entry.id);
    if (!result.ok && !result.missing) setRowError({ id: entry.id, message: result.error });
    setConfirmId(null);
    await load();
    setBusyId(null);
  };

  const cancelConfirm = (entry: TrashEntry) => {
    setConfirmId(null);
    // The confirmation's buttons unmount: put focus back where the user was.
    requestAnimationFrame(() => document.getElementById(`trash-forever-${entry.id}`)?.focus());
  };

  return (
    <Sheet open={open} onOpenChange={(next) => (next ? show() : !busy && setOpen(false))}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label="Trash">
          <Trash2 />
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Trash</SheetTitle>
        </SheetHeader>
        <SheetBody className="gap-0 py-3">
          {view.status === "error" && (
            <div role="alert" className="flex flex-col items-start gap-3 py-3">
              <p className="text-heat text-sm">The Trash could not be loaded.</p>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          )}
          {view.status === "ready" && entries.length === 0 && (
            <p className="text-muted-foreground py-3 text-sm">The Trash is empty.</p>
          )}
          {entries.length > 0 && (
            <ul aria-label="Deleted items" className="flex flex-col">
              {entries.map((entry) => {
                const contents = contentsLabel(entry);
                const confirming = confirmId === entry.id;
                return (
                  <li key={entry.id} className="border-b py-3.5 last:border-b-0">
                    <div className="flex flex-col gap-3">
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 truncate text-[15px]">{entry.title}</span>
                          <Chip>{kindLabel(entry.kind)}</Chip>
                        </div>
                        <p className="text-muted-foreground text-xs">
                          {locationLabel(entry)} · deleted {formatDate(entry.deletedAt)}
                          {contents && ` · ${contents}`}
                        </p>
                      </div>
                      {confirming ? (
                        <div className="flex gap-2">
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={busy}
                            aria-label={`Confirm delete ${entry.title}`}
                            aria-describedby={`trash-warning-${entry.id}`}
                            onClick={() => void purge(entry)}
                          >
                            Confirm delete
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            autoFocus
                            disabled={busy}
                            aria-label={`Cancel deleting ${entry.title}`}
                            onClick={() => cancelConfirm(entry)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            aria-label={`Restore ${entry.title}`}
                            onClick={() => void restore(entry)}
                          >
                            Restore
                          </Button>
                          <Button
                            id={`trash-forever-${entry.id}`}
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            aria-label={`Delete forever ${entry.title}`}
                            onClick={() => setConfirmId(entry.id)}
                          >
                            Delete forever
                          </Button>
                        </div>
                      )}
                    </div>
                    {confirming && (
                      <p
                        id={`trash-warning-${entry.id}`}
                        className="text-muted-foreground mt-2 text-xs"
                      >
                        This removes it
                        {entry.descendantCount > 0 ? " and what was deleted with it" : ""} for good.
                      </p>
                    )}
                    {rowError?.id === entry.id && (
                      <p role="alert" className="text-heat mt-2 text-xs">
                        {rowError.message}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-muted-foreground pt-4 text-xs">
            Deleted items are removed for good after the retention period (30 days unless the
            server is configured otherwise).
          </p>
        </SheetBody>
        <SheetFooter>
          <span className="text-muted-foreground text-xs">
            {view.status === "ready"
              ? `${entries.length} ${entries.length === 1 ? "item" : "items"}`
              : ""}
          </span>
          <SheetClose asChild>
            <Button disabled={busy}>Done</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
