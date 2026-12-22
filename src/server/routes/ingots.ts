import Elysia from "elysia";
import {
  IngotCreateInputSchema,
  IngotQuerySchema,
  IngotSourcesInputSchema,
  IngotUpdateInputSchema,
} from "@/types";
import { db } from "../db/drivers";

const NOT_FOUND = { error: "Ingot Not Found" };

export const ingotRoutes = new Elysia({ prefix: "/ingots" })
  .get("/", () => db.ingots.list(), {
    detail: {
      summary: "The Vault: every Ingot, newest first, with its source count and tags (no sources)",
      tags: ["Ingots"],
    },
  })
  .get("/search", ({ query }) => db.ingots.search(query), {
    query: IngotQuerySchema,
    detail: {
      summary: "Ingots whose combined tags include all of `tags`, 20 at a time",
      tags: ["Ingots"],
    },
  })
  .get(
    "/:id",
    async ({ params, set }) => {
      const ingot = await db.ingots.getById(params.id);
      if (!ingot) {
        set.status = 404;
        return NOT_FOUND;
      }
      return ingot;
    },
    {
      detail: {
        summary:
          "One Ingot with its sources in order, each live source carrying its Nugget's current title and content; tags are the union of the live sources' tags",
        tags: ["Ingots"],
      },
    },
  )
  .post(
    "/",
    async ({ body, set }) => {
      const created = await db.ingots.create(body);
      set.status = 201;
      return created;
    },
    {
      body: IngotCreateInputSchema,
      detail: {
        summary: "Smelt Nuggets into a new Ingot; an unknown or trashed Nugget returns 400",
        tags: ["Ingots"],
      },
    },
  )
  .patch(
    "/:id",
    async ({ params, body, set }) => {
      const ingot = await db.ingots.update(params.id, body);
      if (!ingot) {
        set.status = 404;
        return NOT_FOUND;
      }
      return ingot;
    },
    {
      body: IngotUpdateInputSchema,
      detail: { summary: "Rename an Ingot or change its description", tags: ["Ingots"] },
    },
  )
  .put(
    "/:id/sources",
    async ({ params, body, set }) => {
      const ingot = await db.ingots.setSources(params.id, body.nuggetIds);
      if (!ingot) {
        set.status = 404;
        return NOT_FOUND;
      }
      return ingot;
    },
    {
      body: IngotSourcesInputSchema,
      detail: {
        summary:
          "Resmelt: replace the Ingot's whole ordered source list (400 for an unknown or trashed Nugget)",
        tags: ["Ingots"],
      },
    },
  )
  .delete(
    "/:id",
    async ({ params, set }) => {
      if (!(await db.ingots.delete(params.id))) {
        set.status = 404;
        return NOT_FOUND;
      }
      set.status = 204;
    },
    {
      detail: { summary: "Move an Ingot to the Trash", tags: ["Ingots"] },
    },
  );
