import Elysia, { t } from "elysia";
import { db } from "../db/drivers";
import { VeinCreateInputSchema, VeinUpdateInputSchema } from "@/types";

export const veinRoutes = new Elysia({ prefix: "/veins" })
  .get(
    "/",
    async ({ query, set }) => {
      const { shaftId } = query;
      const veins = shaftId
        ? await db.veins.listByShaftId(shaftId)
        : await db.veins.listVeins();
      set.status = 200;
      return veins;
    },
    {
      query: t.Object({
        shaftId: t.Optional(t.String()),
      }),
    },
  )
  .get(
    "/:id",
    async ({ params, set }) => {
      const vein = await db.veins.getById(params.id);
      if (!vein) {
        set.status = 404;
        return { error: "Vein Not Found" };
      }
      return vein;
    },
    {
      detail: {
        summary: "Get vein by ID",
        tags: ["Veins"],
      },
    },
  )
  .get("/:id/nuggets", async ({ params, set }) => {
    const vein = await db.veins.getById(params.id);
    if (!vein) {
      set.status = 404;
      return { error: "Vein Not Found" };
    }
    const nuggets = await db.nuggets.getByVeinId(params.id);
    set.status = 200;
    return nuggets;
  })
  .post(
    "/",
    async ({ body, set }) => {
      const created = await db.veins.create(body);
      if (!created) {
        set.status = 400;
        return { error: "Bad Request" };
      }
      set.status = 201;
      return created;
    },
    {
      body: VeinCreateInputSchema,
      detail: {
        summary: "Create a new vein",
        tags: ["Veins"],
      },
    },
  )
  .patch(
    "/:id",
    async ({ params, body, set }) => {
      const vein = await db.veins.update(params.id, body);
      if (!vein) {
        set.status = 404;
        return { error: "Vein Not Found" };
      }
      return vein;
    },
    {
      body: VeinUpdateInputSchema,
      detail: {
        summary: "Update a vein; changing shaftId moves it",
        tags: ["Veins"],
      },
    },
  )
  .delete(
    "/:id",
    async ({ params, set }) => {
      if (!(await db.veins.delete(params.id))) {
        set.status = 404;
        return { error: "Vein Not Found" };
      }
      set.status = 204;
    },
    {
      detail: {
        summary: "Move a vein and its nuggets to the Trash",
        tags: ["Veins"],
      },
    },
  );
