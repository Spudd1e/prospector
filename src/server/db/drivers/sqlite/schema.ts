import { sqliteTable, text, integer, unique, index } from "drizzle-orm/sqlite-core";

export const shafts = sqliteTable("shafts", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  createdAt: text("createdAt").notNull(),
  updatedAt: text("updatedAt").notNull(),
  kind: text("kind").notNull().default("shaft"),
  // Soft delete (decision 0004): set together when the row is in the Trash.
  deletedAt: text("deletedAt"),
  deletionRootId: text("deletionRootId"),
});

export const veins = sqliteTable("veins", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  shaftId: text("shaftId")
    .notNull()
    .references(() => shafts.id, { onDelete: "cascade" }),
  createdAt: text("createdAt").notNull(),
  updatedAt: text("updatedAt").notNull(),
  kind: text("kind").notNull().default("vein"),
  // Soft delete (decision 0004): set together when the row is in the Trash.
  deletedAt: text("deletedAt"),
  deletionRootId: text("deletionRootId"),
});

export const nuggets = sqliteTable("nuggets", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  veinId: text("veinId")
    .notNull()
    .references(() => veins.id, { onDelete: "cascade" }),
  tags: text("tags", { mode: "json" }).notNull().$type<string[]>(),
  createdAt: text("createdAt").notNull(),
  updatedAt: text("updatedAt").notNull(),
  kind: text("kind").notNull().default("nugget"),
  // Soft delete (decision 0004): set together when the row is in the Trash.
  deletedAt: text("deletedAt"),
  deletionRootId: text("deletionRootId"),
});

// The Nugget links in each Nugget's content, rewritten when it is saved. `targetId` deliberately has no
// foreign key: a link to a Nugget purged for good stays, read back as "missing".
export const nuggetLinks = sqliteTable(
  "nugget_links",
  {
    sourceId: text("sourceId")
      .notNull()
      .references(() => nuggets.id, { onDelete: "cascade" }),
    targetId: text("targetId").notNull(),
  },
  (t) => [unique().on(t.sourceId, t.targetId), index("nugget_links_targetId").on(t.targetId)],
);

// Ingots live in the Vault, outside the Shaft > Vein > Nugget tree: no parent column.
export const ingots = sqliteTable("ingots", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  createdAt: text("createdAt").notNull(),
  updatedAt: text("updatedAt").notNull(),
  kind: text("kind").notNull().default("ingot"),
  // Soft delete (decision 0004): set together when the row is in the Trash.
  deletedAt: text("deletedAt"),
  deletionRootId: text("deletionRootId"),
});

// An Ingot's ordered sources. `nuggetId` deliberately has no foreign key: a Nugget purged for good
// leaves its row behind, read back as a "missing" source (PRSP-88 D3). Purging an Ingot cascades.
export const ingotSources = sqliteTable(
  "ingot_sources",
  {
    ingotId: text("ingotId")
      .notNull()
      .references(() => ingots.id, { onDelete: "cascade" }),
    nuggetId: text("nuggetId").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [unique().on(t.ingotId, t.position), unique().on(t.ingotId, t.nuggetId)],
);
