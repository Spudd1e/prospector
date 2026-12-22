import type { Node } from "./nodes.types";

/** A record the user deleted, as listed in the Trash (decision 0004). */
export type TrashEntry = {
  id: string;
  kind: Node["kind"];
  title: string;
  deletedAt: string;
  /** Where it was, outermost first: a Vein's Shaft, or a Nugget's Shaft and Vein. */
  ancestors: { id: string; kind: "shaft" | "vein"; title: string }[];
  /**
   * How many records were deleted along with it (its Veins and Nuggets).
   * Purging it also removes older Trash entries nested under it, which
   * aren't counted here: they're listed as entries of their own.
   */
  descendantCount: number;
};
