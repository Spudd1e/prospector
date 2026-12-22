import Elysia from "elysia";
import {
  InvalidCursorError,
  ParentInTrashError,
  ParentNotFoundError,
  SourceNotFoundError,
} from "../db/errors";

// Elysia's own errors, which keep their default responses. Anything else is
// treated as unexpected. Elysia takes `code` from the thrown error's own
// `code` property when it has one, so a SQLite error arrives as e.g.
// "SQLITE_ERROR", not "UNKNOWN": allowlisting is the only safe direction.
const ELYSIA_ERROR_CODES = new Set([
  "VALIDATION",
  "PARSE",
  "NOT_FOUND",
  "INVALID_COOKIE_SIGNATURE",
  "INVALID_FILE_TYPE",
]);

/**
 * Maps domain errors to `{ error }` responses for every /api route, and keeps
 * internals (stack, SQL) out of 500 bodies.
 */
export const errorHandler = new Elysia({ name: "error-handler" }).onError(
  { as: "scoped" },
  ({ code, error, set }) => {
    if (error instanceof ParentNotFoundError) {
      set.status = 400;
      return { error: error.message };
    }
    if (error instanceof SourceNotFoundError) {
      set.status = 400;
      return { error: error.message };
    }
    if (error instanceof InvalidCursorError) {
      set.status = 400;
      return { error: error.message };
    }
    if (error instanceof ParentInTrashError) {
      set.status = 409;
      return { error: error.message };
    }
    // A number is an intentional status(...) from a route.
    if (typeof code === "number" || ELYSIA_ERROR_CODES.has(code)) return;
    console.error(error);
    set.status = 500;
    return { error: "Internal Server Error" };
  },
);
