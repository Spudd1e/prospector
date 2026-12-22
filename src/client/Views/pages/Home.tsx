import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ShaftService } from "@/client/services/shaft.service";
import { NuggetService } from "@/client/services/nugget.service";
import { keepLastGood, type LoadResult } from "@/client/services/loadResult";
import { useCallback, useEffect, useState } from "react";
import { type NuggetSummary, type Shaft, type Vein } from "@/types";
import { ShaftCard } from "../components/ShaftCard";
import { ShaftDialog } from "../components/ShaftDialog";
import { VeinDialog } from "../components/VeinDialog";
import { VeinOverview } from "../components/VeinOverview";
import { EmptyState, LoadError, LoadingState } from "../components/StateMessages";

// The Veins of one Shaft, and the Nuggets of one Vein, are tagged with what they belong to, so
// a list is never shown under another page while the next one loads.
type VeinsOf = { shaftId: string; result: LoadResult<Vein[]> };
type NuggetsOf = { veinId: string; result: LoadResult<NuggetSummary[]> };

export function Home() {
  const { shaftId, veinId } = useParams();
  // Null until the first load answers.
  const [shafts, setShafts] = useState<LoadResult<Shaft[]> | null>(null);
  const [veins, setVeins] = useState<VeinsOf | null>(null);
  const [veinList, setVeinList] = useState<NuggetsOf | null>(null);

  // A new location key makes the breadcrumb refetch the Shaft titles, and this page refetch its
  // lists (after a dialog saves, or the Trash restores something).
  const location = useLocation();
  const navigate = useNavigate();

  // `isCancelled` lets an effect drop a response that arrives after the page moved on.
  // Bumped by Try again, so a retry runs through the effects below (and their cancellation).
  const [attempt, setAttempt] = useState(0);

  // A refresh that fails keeps the good data already on screen (`keepLastGood`).
  const loadShafts = useCallback(async (isCancelled: () => boolean = () => false) => {
    const result = await ShaftService.loadShafts();
    if (!isCancelled()) setShafts((prev) => keepLastGood(prev, result));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadShafts(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadShafts, location.key, attempt]);

  // After a Shaft or Vein dialog saves: the new key refetches the Shafts and Veins here, and the
  // breadcrumb and the sidebar tree.
  const listsChanged = () => {
    navigate(location.pathname, { replace: true });
  };

  const loadVeins = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      if (!shaftId) return setVeins(null);
      const result = await ShaftService.loadVeins(shaftId);
      if (!isCancelled()) {
        setVeins((prev) => ({
          shaftId,
          result: keepLastGood(prev?.shaftId === shaftId ? prev.result : null, result),
        }));
      }
    },
    [shaftId],
  );

  useEffect(() => {
    let cancelled = false;
    void loadVeins(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadVeins, location.key, attempt]);

  const loadVeinList = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      if (!veinId) return;
      const result = await NuggetService.loadVeinNuggets(veinId);
      if (!isCancelled()) {
        setVeinList((prev) => ({
          veinId,
          result: keepLastGood(prev?.veinId === veinId ? prev.result : null, result),
        }));
      }
    },
    [veinId],
  );

  // A refresh of the same Vein keeps its list on screen until the new one arrives.
  useEffect(() => {
    let cancelled = false;
    void loadVeinList(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadVeinList, location.key, attempt]);

  if (shafts === null) return <LoadingState />;
  if (shafts.status === "failed" || shafts.status === "not-found") {
    return (
      <LoadError
        message="The Shafts could not be loaded."
        onRetry={() => {
          setShafts(null);
          setAttempt((a) => a + 1);
        }}
      />
    );
  }
  const shaftList = shafts.data;

  const shaftPath = shaftId ? `/shafts/${encodeURIComponent(shaftId)}` : "";

  if (shaftId && !shaftList.some((s) => s.id === shaftId)) {
    return (
      <p role="alert" className="text-muted-foreground p-10 text-sm">
        Shaft not found.
      </p>
    );
  }

  if (shaftId && veinId) {
    const list = veinList?.veinId === veinId ? veinList.result : null;
    if (list?.status === "not-found") {
      return (
        <p role="alert" className="text-muted-foreground p-10 text-sm">
          Vein not found.
        </p>
      );
    }
    if (list?.status === "failed") {
      return (
        <LoadError
          message="This Vein's Nuggets could not be loaded."
          onRetry={() => {
            setVeinList(null);
            setAttempt((a) => a + 1);
          }}
        />
      );
    }
    // The title comes from the Shaft's Vein list: empty while that loads, "Vein" if it failed.
    const veinsOfShaft = veins?.shaftId === shaftId ? veins.result : null;
    const title =
      veinsOfShaft?.status === "ok"
        ? (veinsOfShaft.data.find((v) => v.id === veinId)?.title ?? "Vein")
        : veinsOfShaft
          ? "Vein"
          : "";
    return (
      <VeinOverview
        key={veinId}
        shaftId={shaftId}
        veinId={veinId}
        title={title}
        nuggets={list?.status === "ok" ? list.data : null}
      />
    );
  }

  if (!shaftId) {
    if (shaftList.length === 0) {
      return (
        <EmptyState
          title="No Shafts yet"
          hint="A Shaft is a domain you take notes in, like a project or a subject. Create your first one to get started."
          action={<ShaftDialog onChanged={listsChanged} />}
        />
      );
    }
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 p-10">
        <div className="col-span-full">
          <ShaftDialog onChanged={listsChanged} />
        </div>
        {shaftList.map((shaft) => (
          <div key={shaft.id} className="relative">
            <ShaftCard shaft={shaft} />
            <ShaftDialog
              shaft={shaft}
              onChanged={listsChanged}
              className="absolute right-2 top-2"
            />
          </div>
        ))}
      </div>
    );
  }

  // A Shaft's Veins.
  const current = veins?.shaftId === shaftId ? veins.result : null;
  if (current === null) return <LoadingState />;
  if (current.status !== "ok") {
    return (
      <LoadError
        message="The Veins could not be loaded."
        onRetry={() => {
          setVeins(null);
          setAttempt((a) => a + 1);
        }}
      />
    );
  }
  if (current.data.length === 0) {
    return (
      <EmptyState
        title="No Veins in this Shaft yet"
        hint="A Vein is a sub-topic of a Shaft. Create one to start adding Nuggets."
        action={<VeinDialog shaftId={shaftId} onChanged={listsChanged} />}
      />
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 p-10">
      <div className="col-span-full">
        <VeinDialog shaftId={shaftId} onChanged={listsChanged} />
      </div>
      {current.data.map((vein) => (
        <div key={vein.id} className="relative">
          <Link
            to={`${shaftPath}/veins/${encodeURIComponent(vein.id)}`}
            className="block p-4 pr-12 border rounded hover:border-primary transition-colors"
          >
            {vein.title}
          </Link>
          <VeinDialog
            shaftId={shaftId}
            vein={vein}
            onChanged={listsChanged}
            className="absolute right-1 top-1"
          />
        </div>
      ))}
    </div>
  );
}
