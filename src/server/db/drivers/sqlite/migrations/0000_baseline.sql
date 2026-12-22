CREATE TABLE `ingot_sources` (
	`ingotId` text NOT NULL,
	`nuggetId` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`ingotId`) REFERENCES `ingots`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ingot_sources_ingotId_position_unique` ON `ingot_sources` (`ingotId`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `ingot_sources_ingotId_nuggetId_unique` ON `ingot_sources` (`ingotId`,`nuggetId`);--> statement-breakpoint
CREATE TABLE `ingots` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	`kind` text DEFAULT 'ingot' NOT NULL,
	`deletedAt` text,
	`deletionRootId` text
);
--> statement-breakpoint
CREATE TABLE `nugget_links` (
	`sourceId` text NOT NULL,
	`targetId` text NOT NULL,
	FOREIGN KEY (`sourceId`) REFERENCES `nuggets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `nugget_links_targetId` ON `nugget_links` (`targetId`);--> statement-breakpoint
CREATE UNIQUE INDEX `nugget_links_sourceId_targetId_unique` ON `nugget_links` (`sourceId`,`targetId`);--> statement-breakpoint
CREATE TABLE `nuggets` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`veinId` text NOT NULL,
	`tags` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	`kind` text DEFAULT 'nugget' NOT NULL,
	`deletedAt` text,
	`deletionRootId` text,
	FOREIGN KEY (`veinId`) REFERENCES `veins`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `shafts` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	`kind` text DEFAULT 'shaft' NOT NULL,
	`deletedAt` text,
	`deletionRootId` text
);
--> statement-breakpoint
CREATE TABLE `veins` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`shaftId` text NOT NULL,
	`createdAt` text NOT NULL,
	`updatedAt` text NOT NULL,
	`kind` text DEFAULT 'vein' NOT NULL,
	`deletedAt` text,
	`deletionRootId` text,
	FOREIGN KEY (`shaftId`) REFERENCES `shafts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- Full-text search, written by hand: Drizzle doesn't model virtual tables or triggers, so none of
-- what follows is in schema.ts. Keep it when regenerating this file. A migration that rebuilds
-- an indexed table drops its triggers and must create them again.

-- A stable integer rowid for each indexed record: the content tables have text ids, so their own
-- rowids can be renumbered by VACUUM.
CREATE TABLE `search_rows` (
	`rowid` integer PRIMARY KEY,
	`kind` text NOT NULL,
	`id` text NOT NULL,
	UNIQUE (`kind`, `id`)
);
--> statement-breakpoint
-- The index only, no copy of the text.
CREATE VIRTUAL TABLE `nuggets_fts` USING fts5(
	title, tags, content,
	content='', contentless_delete=1, detail=full,
	tokenize='unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER `nuggets_search_insert` AFTER INSERT ON `nuggets` BEGIN
	INSERT INTO search_rows (kind, id) VALUES ('nugget', new.id);
	INSERT INTO nuggets_fts (rowid, title, tags, content)
		SELECT rowid, new.title, (SELECT group_concat(value, ' ') FROM json_each(new.tags)), new.content
		FROM search_rows WHERE kind = 'nugget' AND id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `nuggets_search_update` AFTER UPDATE OF title, tags, content ON `nuggets` BEGIN
	DELETE FROM nuggets_fts
		WHERE rowid = (SELECT rowid FROM search_rows WHERE kind = 'nugget' AND id = old.id);
	INSERT INTO nuggets_fts (rowid, title, tags, content)
		SELECT rowid, new.title, (SELECT group_concat(value, ' ') FROM json_each(new.tags)), new.content
		FROM search_rows WHERE kind = 'nugget' AND id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `nuggets_search_delete` AFTER DELETE ON `nuggets` BEGIN
	DELETE FROM nuggets_fts
		WHERE rowid = (SELECT rowid FROM search_rows WHERE kind = 'nugget' AND id = old.id);
	DELETE FROM search_rows WHERE kind = 'nugget' AND id = old.id;
END;
--> statement-breakpoint
CREATE VIRTUAL TABLE `shafts_fts` USING fts5(
	title,
	content='', contentless_delete=1, detail=full,
	tokenize='unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER `shafts_search_insert` AFTER INSERT ON `shafts` BEGIN
	INSERT INTO search_rows (kind, id) VALUES ('shaft', new.id);
	INSERT INTO shafts_fts (rowid, title)
		SELECT rowid, new.title FROM search_rows WHERE kind = 'shaft' AND id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `shafts_search_update` AFTER UPDATE OF title ON `shafts` BEGIN
	DELETE FROM shafts_fts
		WHERE rowid = (SELECT rowid FROM search_rows WHERE kind = 'shaft' AND id = old.id);
	INSERT INTO shafts_fts (rowid, title)
		SELECT rowid, new.title FROM search_rows WHERE kind = 'shaft' AND id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `shafts_search_delete` AFTER DELETE ON `shafts` BEGIN
	DELETE FROM shafts_fts
		WHERE rowid = (SELECT rowid FROM search_rows WHERE kind = 'shaft' AND id = old.id);
	DELETE FROM search_rows WHERE kind = 'shaft' AND id = old.id;
END;
--> statement-breakpoint
CREATE VIRTUAL TABLE `veins_fts` USING fts5(
	title,
	content='', contentless_delete=1, detail=full,
	tokenize='unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER `veins_search_insert` AFTER INSERT ON `veins` BEGIN
	INSERT INTO search_rows (kind, id) VALUES ('vein', new.id);
	INSERT INTO veins_fts (rowid, title)
		SELECT rowid, new.title FROM search_rows WHERE kind = 'vein' AND id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `veins_search_update` AFTER UPDATE OF title ON `veins` BEGIN
	DELETE FROM veins_fts
		WHERE rowid = (SELECT rowid FROM search_rows WHERE kind = 'vein' AND id = old.id);
	INSERT INTO veins_fts (rowid, title)
		SELECT rowid, new.title FROM search_rows WHERE kind = 'vein' AND id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `veins_search_delete` AFTER DELETE ON `veins` BEGIN
	DELETE FROM veins_fts
		WHERE rowid = (SELECT rowid FROM search_rows WHERE kind = 'vein' AND id = old.id);
	DELETE FROM search_rows WHERE kind = 'vein' AND id = old.id;
END;
--> statement-breakpoint
CREATE VIRTUAL TABLE `ingots_fts` USING fts5(
	title, description,
	content='', contentless_delete=1, detail=full,
	tokenize='unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER `ingots_search_insert` AFTER INSERT ON `ingots` BEGIN
	INSERT INTO search_rows (kind, id) VALUES ('ingot', new.id);
	INSERT INTO ingots_fts (rowid, title, description)
		SELECT rowid, new.title, new.description FROM search_rows WHERE kind = 'ingot' AND id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `ingots_search_update` AFTER UPDATE OF title, description ON `ingots` BEGIN
	DELETE FROM ingots_fts
		WHERE rowid = (SELECT rowid FROM search_rows WHERE kind = 'ingot' AND id = old.id);
	INSERT INTO ingots_fts (rowid, title, description)
		SELECT rowid, new.title, new.description FROM search_rows WHERE kind = 'ingot' AND id = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `ingots_search_delete` AFTER DELETE ON `ingots` BEGIN
	DELETE FROM ingots_fts
		WHERE rowid = (SELECT rowid FROM search_rows WHERE kind = 'ingot' AND id = old.id);
	DELETE FROM search_rows WHERE kind = 'ingot' AND id = old.id;
END;
