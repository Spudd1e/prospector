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
import { useUnsavedWork } from "@/client/lib/useUnsavedWork";
import { ShaftService } from "@/client/services/shaft.service";
import type { Shaft } from "@/types";

type Props = {
  // Edit this Shaft (rename, delete); omit to create a new one.
  shaft?: Shaft;
  onChanged: () => void;
  // Called instead of `onChanged` after a delete.
  onDeleted?: () => void;
  // Controlled mode (opened from elsewhere, such as the sidebar menu): no trigger button is shown.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // Open with the delete confirmation already showing.
  confirmDeleteOnOpen?: boolean;
  className?: string;
};

// Button plus modal dialog to create a Shaft, or to rename or delete an existing one.
export function ShaftDialog({
  shaft,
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
  const [title, setTitle] = useState(shaft?.title ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const heading = shaft ? "Shaft details" : "New shaft";
  const headingId = `shaft-dialog-title-${shaft?.id ?? "new"}`;

  const reset = () => {
    setTitle(shaft?.title ?? "");
    setError(null);
    setConfirmDelete(!!confirmDeleteOnOpen);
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
  useUnsavedWork(() => open && title !== (shaft?.title ?? ""));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const trimmed = title.trim();
    const result = shaft
      ? await ShaftService.saveShaft(shaft.id, trimmed)
      : await ShaftService.createShaft(trimmed);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    close();
    onChanged();
  };

  const remove = async () => {
    if (!shaft) return;
    setBusy(true);
    setError(null);
    const result = await ShaftService.deleteShaft(shaft.id);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    close();
    (onDeleted ?? onChanged)();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? show() : !busy && close())}>
      {!controlled && (
      <DialogTrigger asChild>
        {shaft ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Details for ${shaft.title}`}
            className={className}
          >
            <Settings />
          </Button>
        ) : (
          <Button variant="outline" size="sm" className={className}>
            <Plus /> New shaft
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
          {error && (
            <p role="alert" className="text-heat text-sm">
              {error}
            </p>
          )}
          {confirmDelete && (
            <p className="text-muted-foreground text-sm">
              Its Veins and Nuggets move to the Trash with it.
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            {shaft &&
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
                {shaft ? "Save" : "Create"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
