import Elysia from "elysia";
import { db } from "../db/drivers";

const NOT_IN_TRASH = { error: "Not in the Trash" };

export const trashRoutes = new Elysia({ prefix: "/trash" })
  .get("/", () => db.trash.list(), {
    detail: {
      summary: "List the Trash: records deleted directly, newest first",
      tags: ["Trash"],
    },
  })
  .post(
    "/:id/restore",
    async ({ params, set }) => {
      const restored = await db.trash.restore(params.id);
      if (!restored) {
        set.status = 404;
        return NOT_IN_TRASH;
      }
      return restored;
    },
    {
      detail: {
        summary: "Restore a deleted record and everything deleted with it (409 if its parent is in the Trash)",
        tags: ["Trash"],
      },
    },
  )
  .delete(
    "/:id",
    async ({ params, set }) => {
      if (!(await db.trash.purge(params.id))) {
        set.status = 404;
        return NOT_IN_TRASH;
      }
      set.status = 204;
    },
    {
      detail: {
        summary: "Permanently delete a record in the Trash and everything deleted with it",
        tags: ["Trash"],
      },
    },
  );
