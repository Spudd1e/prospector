import Elysia from "elysia";
import { db } from "../db/drivers";

export const tagRoutes = new Elysia({ prefix: "/tags" }).get("/", () => db.nuggets.listTags(), {
  detail: {
    summary: "Every tag in use on a live Nugget, once, alphabetically",
    tags: ["Tags"],
  },
});
