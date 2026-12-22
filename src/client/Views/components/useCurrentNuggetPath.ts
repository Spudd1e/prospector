import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { NuggetService } from "@/client/services/nugget.service";
import { VeinService } from "@/client/services/vein.service";

// Only the Nugget id in its page's address finds it, so a link written before a move still opens it.
// This corrects the Shaft and Vein in the address, which the breadcrumb and sidebar go by. Both are
// read fresh on each new address: the page's copy of the Nugget may be from before a move.
export function useCurrentNuggetPath(nuggetId: string | undefined) {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!nuggetId) return;
    let cancelled = false;
    const correct = async () => {
      const nugget = await NuggetService.loadNugget(nuggetId);
      if (nugget.status !== "ok") return;
      const vein = await VeinService.loadVein(nugget.data.veinId);
      if (vein.status !== "ok" || cancelled) return;
      const enc = encodeURIComponent;
      const current = `/shafts/${enc(vein.data.shaftId)}/veins/${enc(vein.data.id)}/nuggets/${enc(nugget.data.id)}`;
      if (current !== pathname.replace(/\/$/, "")) navigate({ pathname: current, search, hash }, { replace: true });
    };
    void correct();
    return () => {
      cancelled = true;
    };
  }, [nuggetId, pathname]);
}
