import { t, type Static } from "elysia";

export type Node = Nugget | Shaft | Vein | Ingot;

export type BaseNode = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

export type Nugget = BaseNode & {
  kind: "nugget";
  content: string;
  tags: string[];
  veinId: string;
};

// What a Vein's Nugget list returns: enough for a card, without the full content.
export type NuggetSummary = Pick<Nugget, "id" | "title" | "tags" | "updatedAt"> & {
  // A short plain-text preview of the content.
  snippet: string;
};

export type Shaft = BaseNode & {
  kind: "shaft";
};

export type Vein = BaseNode & {
  kind: "vein";
  shaftId: string;
};

// A Nugget a Nugget link points at. `title` is its current one (not for a missing target); `veinId` and
// `shaftId`, to link to it, are only on a live one.
export type OutgoingLink = {
  id: string;
  state: "live" | "trashed" | "missing";
  title?: string;
  veinId?: string;
  shaftId?: string;
};

// A live Nugget with a Nugget link to this one.
export type IncomingLink = { id: string; title: string; veinId: string; shaftId: string };

export type NuggetLinks = { outgoing: OutgoingLink[]; incoming: IncomingLink[] };

// Whether a source's Nugget can be shown: live, in the Trash (it returns on restore), or gone for good.
export type IngotSourceState = "live" | "trashed" | "missing";

// One source of an Ingot: a Nugget (later, optionally one heading block of it) at a place in the order.
export type IngotSource = {
  nuggetId: string;
  position: number;
  anchor?: string;
  state: IngotSourceState;
  // The Nugget's current title and content, filled in when the Ingot is read whole and the source is live.
  title?: string;
  content?: string;
  // Where the Nugget lives, so a client can link to it; only on a live source.
  veinId?: string;
  shaftId?: string;
};

// A read-only combined document in the Vault: no parent, an ordered list of source Nuggets.
export type Ingot = BaseNode & {
  kind: "ingot";
  description?: string;
  // The union of the sources' tags, computed on read; never stored and never accepted as input.
  tags: string[];
  sources: IngotSource[];
};

// What the Vault lists: an Ingot without its sources, plus how many it has.
export type IngotSummary = Omit<Ingot, "sources"> & { sourceCount: number };

export type IngotSearchPage = {
  items: IngotSummary[];
  total: number;
  nextCursor: string | null;
};

export const IngotQuerySchema = t.Object({
  // Comma separated; an Ingot's combined tags must include all of them.
  tags: t.Optional(t.String()),
  cursor: t.Optional(t.String()),
});
export type IngotQuery = typeof IngotQuerySchema.static;

// A Nugget in a cross-Vein list: its summary and where it lives.
export type NuggetLocatedSummary = NuggetSummary & {
  veinId: string;
  veinTitle: string;
  shaftId: string;
  shaftTitle: string;
};

export type NuggetPage = {
  items: NuggetLocatedSummary[];
  // Every match, not just this batch.
  total: number;
  // Pass back as `cursor` for the next batch; null when there is none.
  nextCursor: string | null;
};

export const NuggetQuerySchema = t.Object({
  q: t.Optional(t.String()),
  // Only this Vein.
  veinId: t.Optional(t.String()),
  // This Vein's matches come before all others.
  currentVeinId: t.Optional(t.String()),
  // Comma separated; a Nugget must have all of them.
  tags: t.Optional(t.String()),
  cursor: t.Optional(t.String()),
  // Every match at once, for "Select all"; `cursor` is ignored.
  all: t.Optional(t.Boolean()),
});
export type NuggetQuery = typeof NuggetQuerySchema.static;

export const SEARCH_DEFAULT_LIMIT = 20;
export const SEARCH_MAX_LIMIT = 50;

export const SearchQuerySchema = t.Object({
  q: t.Optional(t.String()),
  limit: t.Optional(t.Integer({ minimum: 1, maximum: SEARCH_MAX_LIMIT })),
  // Only Nuggets whose title has every word, as the editor's link suggestions need.
  nuggetTitles: t.Optional(t.Boolean()),
});

export type SearchKind = Node["kind"];

export type SearchResult = {
  kind: SearchKind;
  id: string;
  title: string;
  // Plain text around the first matched word of a Nugget's content or an Ingot's description, or
  // its start; "" for Shafts and Veins.
  snippet: string;
  // Where a Vein or Nugget lives; Shafts and Ingots have no path.
  shaftId?: string;
  shaftTitle?: string;
  veinId?: string;
  veinTitle?: string;
};

export const SharedInputSchema = t.Object({
  title: t.String({ minLength: 1 }),
});

export const NuggetCreateInputSchema = t.Composite([
  SharedInputSchema,
  t.Object({
    content: t.String(),
    veinId: t.String(),
    // No commas: they separate tags while typing.
    tags: t.Array(t.String({ pattern: "^[^,]*$" })),
  }),
]);

export const VeinCreateInputSchema = t.Composite([
  SharedInputSchema,
  t.Object({
    shaftId: t.String(),
  }),
]);

export const ShaftCreateInputSchema = t.Composite([SharedInputSchema]);

// Inputs reject unknown fields, so `tags` (derived from the sources) can't be set.
const nuggetIdList = t.Array(t.String({ minLength: 1 }), { uniqueItems: true });

export const IngotCreateInputSchema = t.Object(
  {
    title: t.String({ minLength: 1 }),
    description: t.Optional(t.String()),
    nuggetIds: nuggetIdList,
  },
  { additionalProperties: false },
);

export const IngotUpdateInputSchema = t.Partial(
  t.Object(
    { title: t.String({ minLength: 1 }), description: t.String() },
    { additionalProperties: false },
  ),
);

// The resmelt: the whole ordered source list, replacing the old one.
export const IngotSourcesInputSchema = t.Object(
  { nuggetIds: nuggetIdList },
  { additionalProperties: false },
);

export const NuggetUpdateInputSchema = t.Partial(NuggetCreateInputSchema);
export const VeinUpdateInputSchema = t.Partial(VeinCreateInputSchema);
export const ShaftUpdateInputSchema = t.Partial(ShaftCreateInputSchema);

export type NuggetCreateInput = Static<typeof NuggetCreateInputSchema>;
export type NuggetUpdateInput = Static<typeof NuggetUpdateInputSchema>;
export type VeinCreateInput = Static<typeof VeinCreateInputSchema>;
export type VeinUpdateInput = Static<typeof VeinUpdateInputSchema>;
export type ShaftCreateInput = Static<typeof ShaftCreateInputSchema>;
export type ShaftUpdateInput = Static<typeof ShaftUpdateInputSchema>;
export type IngotCreateInput = Static<typeof IngotCreateInputSchema>;
export type IngotUpdateInput = Static<typeof IngotUpdateInputSchema>;
export type IngotSourcesInput = Static<typeof IngotSourcesInputSchema>;
