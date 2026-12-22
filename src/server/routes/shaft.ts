import Elysia, { t } from "elysia";
import { db } from "../db/drivers";
import { ShaftCreateInputSchema, ShaftUpdateInputSchema } from "@/types";

export const shaftRoutes = new Elysia({ prefix: "/shafts" })
  .get(
    "/",
    async ({ set }) => {
      const shafts = await db.shafts.listShafts();
      return shafts;
    },
    {
      detail: {
        summary: "List all shafts",
        tags: ["Shafts"],
      },
    },
  )
  .post(
    "/",
    async ({ body, set }) => {
      const shaft = await db.shafts.create(body);
      set.status = 201;
      return shaft;
    },
    {
      body: ShaftCreateInputSchema,
      detail: {
        summary: "Create a new shaft",
        tags: ["Shafts"],
      },
    },
  )
  .get(
    "/:id",
    async ({ params, set }) => {
      const shaft = await db.shafts.getById(params.id);
      if (!shaft) {
        set.status = 404;
        return { error: "Shaft Not Found" };
      }
      return shaft;
    },
    {
      detail: {
        summary: "Get shaft by ID",
        tags: ["Shafts"],
      },
    },
  )
  .patch(
    "/:id",
    async ({ params, body, set }) => {
      const shaft = await db.shafts.update(params.id, body);
      if (!shaft) {
        set.status = 404;
        return { error: "Shaft Not Found" };
      }
      return shaft;
    },
    {
      body: ShaftUpdateInputSchema,
      detail: {
        summary: "Update a shaft",
        tags: ["Shafts"],
      },
    },
  )
  .delete(
    "/:id",
    async ({ params, set }) => {
      if (!(await db.shafts.delete(params.id))) {
        set.status = 404;
        return { error: "Shaft Not Found" };
      }
      set.status = 204;
    },
    {
      detail: {
        summary: "Move a shaft, its veins and their nuggets to the Trash",
        tags: ["Shafts"],
      },
    },
  );
