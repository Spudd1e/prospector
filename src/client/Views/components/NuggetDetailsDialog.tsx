import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Settings } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { formatDate } from "@/client/lib/formatDate";
import { hasUnsavedChanges } from "@/client/lib/nuggetDraft";
import { useUnsavedWork } from "@/client/lib/useUnsavedWork";
import { addTags } from "@/client/lib/tagPicker";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/client/components/ui/sheet";
import { NuggetService } from "@/client/services/nugget.service";
import { ShaftService } from "@/client/services/shaft.service";
import { TagService } from "@/client/services/tag.service";
import { TagPicker } from "./TagPicker";
import type { Nugget, Shaft, Vein } from "@/types";

const enc = encodeURIComponent;
const veinPath = (shaftId: string, veinId: string) =>
  `/shafts/${enc(shaftId)}/veins/${enc(veinId)}`;
const nuggetPath = (shaftId: string, veinId: string, nuggetId: string) =>
  `${veinPath(shaftId, veinId)}/nuggets/${enc(nuggetId)}`;

type Props = {
  nugget: Nugget;
  // Gets the saved Nugget and the Shaft it now sits in.
  onSaved: (nugget: Nugget, shaftId: string) => void;
  // Open the dialog as soon as it mounts (a just-created Nugget that needs a title).
  openOnMount?: boolean;
  // The Shaft the Nugget sits in; defaults to the one in the URL.
  shaftId?: string;
  // Controlled mode (opened from elsewhere, such as the sidebar menu): no trigger button is shown.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // Open with the delete confirmation already showing.
  confirmDeleteOnOpen?: boolean;
  // By default saving goes to the Nugget and deleting to its Vein. A caller that handles
  // navigation itself (the sidebar) turns this off and uses `onSaved` and `onDeleted`.
  navigateAfter?: boolean;
  onDeleted?: () => void;
};

// Button plus right-hand flyover (Sheet) for a Nugget's metadata. Content is edited inline, not here.
export function NuggetDetailsDialog({
  nugget,
  onSaved,
  openOnMount,
  shaftId: shaftIdProp,
  open: controlledOpen,
  onOpenChange,
  confirmDeleteOnOpen,
  navigateAfter = true,
  onDeleted,
}: Props) {
  const navigate = useNavigate();
  const params = useParams();
  const shaftId = shaftIdProp ?? params.shaftId ?? "";
  const controlled = controlledOpen !== undefined;
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const [title, setTitle] = useState(nugget.title);
  const [tags, setTags] = useState(nugget.tags);
  const [tagQuery, setTagQuery] = useState("");
  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [targetShaft, setTargetShaft] = useState(shaftId);
  const [targetVein, setTargetVein] = useState(nugget.veinId);
  const [shafts, setShafts] = useState<Shaft[]>([]);
  const [veins, setVeins] = useState<Vein[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const reset = () => {
    setTitle(nugget.title);
    setTags(nugget.tags);
    setTagQuery("");
    setTargetShaft(shaftId);
    setTargetVein(nugget.veinId);
    setError(null);
    setConfirmDelete(!!confirmDeleteOnOpen);
    setConfirmDiscard(false);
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
  const changed = () =>
    hasUnsavedChanges(
      { title, tags, tagQuery, shaftId: targetShaft, veinId: targetVein },
      { title: nugget.title, tags: nugget.tags, shaftId, veinId: nugget.veinId },
    );
  useUnsavedWork(() => open && changed());
  // Every way of closing without saving goes through here: Cancel, the X, Escape and the backdrop.
  const requestClose = () => {
    if (busy) return;
    if (changed()) setConfirmDiscard(true);
    else close();
  };

  useEffect(() => {
    if (openOnMount) show();
  }, []);
  useEffect(() => {
    if (controlled && open) reset();
  }, [controlled, open]);

  useEffect(() => {
    if (!open) return;
    ShaftService.listShafts()
      .then((data) => Array.isArray(data) && setShafts(data as Shaft[]))
      .catch(console.error);
  }, [open]);

  useEffect(() => {
    // Without suggestions, tags can still be typed.
    if (open) TagService.listTags().then((tags) => setKnownTags(tags ?? []));
  }, [open]);

  useEffect(() => {
    if (!open || !targetShaft) return;
    let cancelled = false;
    ShaftService.getVeinsByShaftId(targetShaft)
      .then((data) => {
        if (!cancelled && Array.isArray(data)) setVeins(data as Vein[]);
      })
      .catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [open, targetShaft]);

  const changeShaft = (id: string) => {
    setTargetShaft(id);
    setTargetVein("");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await NuggetService.saveNugget(nugget.id, {
      title,
      // Text still in the tag field counts as a tag.
      tags: addTags(tags, [tagQuery]),
      ...(targetVein && targetVein !== nugget.veinId ? { veinId: targetVein } : {}),
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.nugget, targetShaft);
    close();
    if (!navigateAfter) return;
    // A new location key makes the breadcrumb refetch the title, even on the same URL.
    navigate(nuggetPath(targetShaft, result.nugget.veinId, nugget.id), {
      replace: result.nugget.veinId === nugget.veinId,
    });
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    const result = await NuggetService.deleteNugget(nugget.id);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    close();
    if (onDeleted) onDeleted();
    if (navigateAfter) navigate(veinPath(shaftId, nugget.veinId));
  };

  return (
    <Sheet open={open} onOpenChange={(next) => (next ? show() : requestClose())}>
      {!controlled && (
        <SheetTrigger asChild>
          <Button variant="outline" size="sm">
            <Settings /> Details
          </Button>
        </SheetTrigger>
      )}
      <SheetContent
        // Escape with the tag list open closes only the list.
        onEscapeKeyDown={(e) => {
          const target = e.target as HTMLElement;
          if (target.matches('[role="combobox"][aria-expanded="true"]')) e.preventDefault();
        }}
      >
        <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>Nugget details</SheetTitle>
          </SheetHeader>
          <SheetBody>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nugget-title">Title</Label>
              <Input
                id="nugget-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nugget-tags">Tags</Label>
              <TagPicker
                id="nugget-tags"
                value={tags}
                onChange={setTags}
                query={tagQuery}
                onQueryChange={setTagQuery}
                known={knownTags}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nugget-shaft">Shaft</Label>
              <Select value={targetShaft} onValueChange={changeShaft}>
                <SelectTrigger id="nugget-shaft" className="w-full">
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
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nugget-vein">Vein</Label>
              <Select value={targetVein || undefined} onValueChange={setTargetVein}>
                <SelectTrigger id="nugget-vein" className="w-full">
                  <SelectValue placeholder="Select a vein..." />
                </SelectTrigger>
                <SelectContent>
                  {veins.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {error && (
              <p role="alert" className="text-heat text-sm">
                {error}
              </p>
            )}
            {confirmDelete && (
              <p className="text-muted-foreground text-sm">This Nugget moves to the Trash.</p>
            )}
            <p className="text-muted-foreground border-t pt-4 text-xs">
              Created {formatDate(nugget.createdAt)} · Updated {formatDate(nugget.updatedAt)}
            </p>
          </SheetBody>
          <SheetFooter>
            {confirmDelete ? (
              <Button type="button" variant="destructive" disabled={busy} onClick={remove}>
                Confirm delete
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Save
              </Button>
            </div>
          </SheetFooter>
        </form>
        <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
          <DialogContent>
            <DialogTitle>Discard unsaved changes?</DialogTitle>
            <p className="text-muted-foreground text-sm">Your changes to this Nugget will be lost.</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmDiscard(false)}>
                Keep editing
              </Button>
              <Button type="button" variant="destructive" onClick={close}>
                Discard changes
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}
