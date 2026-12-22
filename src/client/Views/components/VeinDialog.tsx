import { useEffect, useState } from "react";
import { Plus, Settings } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { useUnsavedWork } from "@/client/lib/useUnsavedWork";
import { ShaftService } from "@/client/services/shaft.service";
import { VeinService } from "@/client/services/vein.service";
import type { Shaft, Vein } from "@/types";

type Props = {
  // The Shaft being viewed: where a new Vein is created.
  shaftId: string;
  // Edit this Vein (rename, move, delete); omit to create a new one.
  vein?: Vein;
  // Gets the saved Vein (so a caller can follow a move).
  onChanged: (vein?: Vein) => void;
  // Called instead of `onChanged` after a delete.
  onDeleted?: () => void;
  // Controlled mode (opened from elsewhere, such as the sidebar menu): no trigger button is shown.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // Open with the delete confirmation already showing.
  confirmDeleteOnOpen?: boolean;
  className?: string;
};

// Button plus modal dialog to create a Vein, or to rename, move or delete an existing one.
export function VeinDialog({
  shaftId,
  vein,
  onChanged,
  onDeleted,
  open: controlledOpen,
  onOpenChange,
  confirmDeleteOnOpen,
  className,
}: Props) {
  const controlled = controlledOpen !== undefined;
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const [title, setTitle] = useState(vein?.title ?? "");
  const [targetShaft, setTargetShaft] = useState(vein?.shaftId ?? shaftId);
  const [shafts, setShafts] = useState<Shaft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const heading = vein ? "Vein details" : "New vein";
  const headingId = `vein-dialog-title-${vein?.id ?? "new"}`;

  const reset = () => {
    setTitle(vein?.title ?? "");
    setTargetShaft(vein?.shaftId ?? shaftId);
    setError(null);
    setConfirmDelete(!!confirmDeleteOnOpen);
    if (vein) {
      ShaftService.listShafts()
        .then((data) => Array.isArray(data) && setShafts(data as Shaft[]))
        .catch(console.error);
    }
  };
  const show = () => {
    reset();
    setInnerOpen(true);
    onOpenChange?.(true);
  };
  const close = () => {
    setInnerOpen(false);
    onOpenChange?.(false);
  };
  useEffect(() => {
    if (controlled && open) reset();
  }, [controlled, open]);
  useUnsavedWork(
    () => open && (title !== (vein?.title ?? "") || targetShaft !== (vein?.shaftId ?? shaftId)),
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const trimmed = title.trim();
    const result = vein
      ? await VeinService.saveVein(vein.id, {
          title: trimmed,
          ...(targetShaft !== vein.shaftId ? { shaftId: targetShaft } : {}),
        })
      : await VeinService.createVein(shaftId, trimmed);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    close();
    onChanged(result.vein);
  };

  const remove = async () => {
    if (!vein) return;
    setBusy(true);
    setError(null);
    const result = await VeinService.deleteVein(vein.id);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    close();
    (onDeleted ?? onChanged)();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? show() : !busy && close())}>
      {!controlled && (
      <DialogTrigger asChild>
        {vein ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Details for ${vein.title}`}
            className={className}
          >
            <Settings />
          </Button>
        ) : (
          <Button variant="outline" size="sm" className={className}>
            <Plus /> New vein
          </Button>
        )}
      </DialogTrigger>
      )}
      <DialogContent>
        <form onSubmit={save} className="flex flex-col gap-4">
          <DialogTitle>{heading}</DialogTitle>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${headingId}-input`}>Title</Label>
            <Input
              id={`${headingId}-input`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          {vein && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${headingId}-shaft`}>Shaft</Label>
              <Select value={targetShaft} onValueChange={setTargetShaft}>
                <SelectTrigger id={`${headingId}-shaft`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {shafts.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {error && (
            <p role="alert" className="text-heat text-sm">
              {error}
            </p>
          )}
          {confirmDelete && (
            <p className="text-muted-foreground text-sm">
              Its Nuggets move to the Trash with it.
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            {vein &&
              (confirmDelete ? (
                <Button type="button" variant="destructive" disabled={busy} onClick={remove}>
                  Confirm delete
                </Button>
              ) : (
                <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
                  Delete
                </Button>
              ))}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !title.trim()}>
                {vein ? "Save" : "Create"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
