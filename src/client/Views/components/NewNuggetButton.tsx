import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { NuggetService } from "@/client/services/nugget.service";

type Props = { shaftId: string; veinId: string };

// Creates an untitled Nugget in the Vein and opens it with its details dialog up, so it can be named.
export function NewNuggetButton({ shaftId, veinId }: Props) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    const result = await NuggetService.createNugget(veinId);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    const enc = encodeURIComponent;
    navigate(
      `/shafts/${enc(shaftId)}/veins/${enc(veinId)}/nuggets/${enc(result.nugget.id)}`,
      { state: { newNugget: true } },
    );
  };

  return (
    <div className="flex items-center gap-3">
      <Button disabled={busy} onClick={create}>
        <Plus /> New nugget
      </Button>
      {error && (
        <p role="alert" className="text-heat text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
