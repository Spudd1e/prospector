import type {
  Nugget,
  NuggetCreateInput,
  NuggetPage,
  NuggetQuery,
  NuggetSummary,
  NuggetUpdateInput,
  Vein,
  VeinUpdateInput,
  VeinCreateInput,
  Shaft,
  ShaftCreateInput,
  ShaftUpdateInput,
  Node,
  TrashEntry,
  Ingot,
  IngotSummary,
  IngotQuery,
  IngotSearchPage,
  IngotCreateInput,
  IngotUpdateInput,
  SearchResult,
  NuggetLinks,
} from "@/types";

export interface StorageRepository {
  nuggets: NuggetRepository;
  veins: VeinRepository;
  shafts: ShaftRepository;
  ingots: IngotRepository;
  links: LinkRepository;
  trash: TrashRepository;
  search: SearchRepository;
}

/**
 * The Trash (decision 0004). Ids here are deletion roots: records the user
 * deleted directly, whose descendants went to the Trash with them.
 */
export interface TrashRepository {
  /** Deletion roots, newest first. */
  list(): Promise<TrashEntry[]>;
  /**
   * Restores a deletion root and everything deleted with it. Returns the
   * restored record, or null if `id` isn't a deletion root. Throws
   * ParentInTrashError if its parent is in the Trash.
   */
  restore(id: string): Promise<Node | null>;
  /** Permanently deletes a deletion root and its descendants. False if `id` isn't one. */
  purge(id: string): Promise<boolean>;
  /** Permanently deletes every record that went to the Trash before `before`. Returns the count. */
  purgeExpired(before: Date): Promise<number>;
}

interface BaseRepository<TEntity, TCreateInput, TUpdateInput> {
  getById(id: string): Promise<TEntity | null>;
  create(input: TCreateInput): Promise<TEntity | null>;
  /**
   * Partial update; always sets `updatedAt`. Returns null if `id` doesn't
   * exist or is in the Trash. Throws ParentNotFoundError when moving to an
   * unknown or trashed parent.
   */
  update(id: string, input: TUpdateInput): Promise<TEntity | null>;
  /**
   * Soft delete: moves the record and its live descendants to the Trash.
   * False if `id` doesn't exist or is already in the Trash.
   */
  delete(id: string): Promise<boolean>;
}

export interface NuggetRepository extends BaseRepository<
  Nugget,
  NuggetCreateInput,
  NuggetUpdateInput
> {
  /** The Vein's live Nuggets as list summaries (no full content). */
  getByVeinId(veinId: string): Promise<NuggetSummary[]>;
  /**
   * Live Nuggets across all Veins, a batch at a time. Throws InvalidCursorError for a bad cursor.
   */
  search(query: NuggetQuery): Promise<NuggetPage>;
  /** Each tag on a live Nugget, once, alphabetically. */
  listTags(): Promise<string[]>;
}

export interface VeinRepository extends BaseRepository<
  Vein,
  VeinCreateInput,
  VeinUpdateInput
> {
  listVeins(): Promise<Vein[]>;
  listByShaftId(shaftId: string): Promise<Vein[]>;
}

export interface ShaftRepository extends BaseRepository<
  Shaft,
  ShaftCreateInput,
  ShaftUpdateInput
> {
  listShafts(): Promise<Shaft[]>;
}

/**
 * The Vault. An Ingot is read through its sources: each is flagged live, trashed or missing, and
 * its `tags` are the union of its live sources' tags (computed on read, never stored).
 */
export interface IngotRepository {
  /** The live Ingots, newest first, without their sources. */
  list(): Promise<IngotSummary[]>;
  /**
   * Live Ingots whose combined tags include all of the query's, most recently updated first, a batch
   * at a time. Throws InvalidCursorError for a bad cursor.
   */
  search(query: IngotQuery): Promise<IngotSearchPage>;
  /** The live Ingots a Nugget is a source of, by title. */
  listByNugget(nuggetId: string): Promise<{ id: string; title: string }[]>;
  /** With each live source resolved to its Nugget's current title and content. */
  getById(id: string): Promise<Ingot | null>;
  /** Throws SourceNotFoundError unless every source is a live Nugget. */
  create(input: IngotCreateInput): Promise<Ingot>;
  /** Title and description only; null if `id` doesn't exist or is in the Trash. */
  update(id: string, input: IngotUpdateInput): Promise<Ingot | null>;
  /**
   * The resmelt: replaces the whole ordered source list in one transaction. A source the Ingot already
   * has may stay even if its Nugget is trashed or gone; throws SourceNotFoundError for a newly added
   * one that isn't a live Nugget. Null if the Ingot is missing or trashed.
   */
  setSources(id: string, nuggetIds: string[]): Promise<Ingot | null>;
  /** Soft delete: false if `id` doesn't exist or is already in the Trash. */
  delete(id: string): Promise<boolean>;
}

/** The Nugget links between Nuggets, indexed as each Nugget's content is saved. */
export interface LinkRepository {
  /**
   * What a Nugget links to (each flagged live, trashed or missing) and the live Nuggets that link
   * to it. Null if the Nugget is missing or in the Trash.
   */
  get(nuggetId: string): Promise<NuggetLinks | null>;
}

/**
 * Full-text search over live records. Drivers don't implement this directly: they supply a
 * SearchIndex to `searchRepository()` (`search.ts`), which holds the behaviour they share.
 */
export interface SearchRepository {
  /** The best matches for the typed words, best first; none for a blank query. */
  search(q: string, options: { limit: number; nuggetTitles?: boolean }): Promise<SearchResult[]>;
}
