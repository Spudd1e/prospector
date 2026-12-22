import Elysia from "elysia";
import { NuggetCreateInputSchema, NuggetQuerySchema, NuggetUpdateInputSchema } from "@/types";
import { db } from "../db/drivers";

export const nuggetRoutes = new Elysia({ prefix: "/nuggets" })
  .get("/", ({ query }) => db.nuggets.search(query), {
    query: NuggetQuerySchema,
    detail: {
      summary: "List or search Nuggets across all Veins, 20 at a time",
      tags: ["Nuggets"],
    },
  })
  .get(
    "/:id",
    async ({ params, set }) => {
      const nugget = await db.nuggets.getById(params.id);
      if (!nugget) {
        set.status = 404;
        return { error: "Nugget Not Found" };
      }
      return nugget;
    },
    {
      detail: {
        summary: "Get nugget by ID",
        tags: ["Nuggets"],
      },
    },
  )
  .get(
    "/:id/ingots",
    async ({ params, set }) => {
      if (!(await db.nuggets.getById(params.id))) {
        set.status = 404;
        return { error: "Nugget Not Found" };
      }
      return db.ingots.listByNugget(params.id);
    },
    {
      detail: {
        summary: "The live Ingots this Nugget is a source of ({ id, title })",
        tags: ["Nuggets"],
      },
    },
  )
  .get(
    "/:id/links",
    async ({ params, set }) => {
      const links = await db.links.get(params.id);
      if (!links) {
        set.status = 404;
        return { error: "Nugget Not Found" };
      }
      return links;
    },
    {
      detail: {
        summary: "The Nugget's links: what it links to and which Nuggets link to it",
        tags: ["Nuggets"],
      },
    },
  )
  .post(
    "/",
    async ({ body, set }) => {
      const created = await db.nuggets.create(body);
      if (!created) {
        set.status = 400;
        return { error: "Bad Request" };
      }
      set.status = 201;
      return created;
    },
    {
      body: NuggetCreateInputSchema,
      detail: {
        summary: "Create a new nugget",
        tags: ["Nuggets"],
      },
    },
  )
  .patch(
    "/:id",
    async ({ params, body, set }) => {
      const nugget = await db.nuggets.update(params.id, body);
      if (!nugget) {
        set.status = 404;
        return { error: "Nugget Not Found" };
      }
      return nugget;
    },
    {
      body: NuggetUpdateInputSchema,
      detail: {
        summary: "Update a nugget; changing veinId moves it",
        tags: ["Nuggets"],
      },
    },
  )
  .delete(
    "/:id",
    async ({ params, set }) => {
      if (!(await db.nuggets.delete(params.id))) {
        set.status = 404;
        return { error: "Nugget Not Found" };
      }
      set.status = 204;
    },
    {
      detail: {
        summary: "Move a nugget to the Trash",
        tags: ["Nuggets"],
      },
    },
  );
