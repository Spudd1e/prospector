import Elysia from "elysia";
import { SEARCH_DEFAULT_LIMIT, SearchQuerySchema } from "@/types";
import { db } from "../db/drivers";

export const searchRoutes = new Elysia({ prefix: "/search" }).get(
  "/",
  async ({ query }) => ({
    items: await db.search.search(query.q ?? "", {
      limit: query.limit ?? SEARCH_DEFAULT_LIMIT,
      nuggetTitles: query.nuggetTitles,
    }),
  }),
  {
    query: SearchQuerySchema,
    detail: {
      summary:
        "Full-text search over Shafts, Veins, Nuggets and Ingots, best match first; a blank `q` finds nothing",
      tags: ["Search"],
    },
  },
);
