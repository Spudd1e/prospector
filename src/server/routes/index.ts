import Elysia from "elysia";
import { nuggetRoutes } from "./nugget";
import { veinRoutes } from "./veins";
import { shaftRoutes } from "./shaft";
import { trashRoutes } from "./trash";
import { ingotRoutes } from "./ingots";
import { tagRoutes } from "./tags";
import { searchRoutes } from "./search";
import { errorHandler } from "./errors";

export const apiRoutes = new Elysia()
  .onError({ as: "global" }, ({ code, set }) => {
    if (code === "NOT_FOUND") {
      set.status = 404;
      return { error: "Not Found" };
    }
  })
  .group("/api", (app) =>
    app
      .use(errorHandler)
      .use(nuggetRoutes)
      .use(veinRoutes)
      .use(shaftRoutes)
      .use(ingotRoutes)
      .use(tagRoutes)
      .use(searchRoutes)
      .use(trashRoutes),
  );
