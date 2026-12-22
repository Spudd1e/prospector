import { useState } from "react";
import { Settings } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Textarea } from "@/client/components/ui/textarea";
import { useUnsavedWork } from "@/client/lib/useUnsavedWork";
import { IngotService } from "@/client/services/ingot.service";
import type { IngotSummary } from "@/types";

type Props = {
  ingot: IngotSummary;
  onChanged: () => void;
  className?: string;
};

// Button plus modal dialog to rename an Ingot, change its description, or delete it. Ingots are
// created by smelting Nuggets, not here.
export function IngotDialog({ ingot, onChanged, className }: Props) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(ingot.title);
  const [description, setDescription] = useState(ingot.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const idBase = `ingot-dialog-${ingot.id}`;

  const show = () => {
    setTitle(ingot.title);
    setDescription(ingot.description ?? "");
    setError(null);
    setConfirmDelete(false);
    setOpen(true);
  };
  const close = () => setOpen(false);
  useUnsavedWork(
    () => open && (title !== ingot.title || description !== (ingot.description ?? "")),
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await IngotService.saveIngot(ingot.id, {
      title: title.trim(),
      description: description.trim(),
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    close();
    onChanged();
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    const result = await IngotService.deleteIngot(ingot.id);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    close();
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? show() : !busy && close())}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Details for ${ingot.title}`}
          className={className}
        >
          <Settings />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={save} className="flex flex-col gap-4">
          <DialogTitle>Ingot details</DialogTitle>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idBase}-title`}>Title</Label>
            <Input
              id={`${idBase}-title`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idBase}-description`}>Description</Label>
            <Textarea
              id={`${idBase}-description`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-heat text-sm">
              {error}
            </p>
          )}
          {confirmDelete && (
            <p className="text-muted-foreground text-sm">
              The Ingot moves to the Trash. Its Nuggets stay where they are.
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            {confirmDelete ? (
              <Button type="button" variant="destructive" disabled={busy} onClick={remove}>
                Confirm delete
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !title.trim()}>
                Save
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
