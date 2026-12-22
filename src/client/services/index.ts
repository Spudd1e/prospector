import { treaty } from "@elysia/eden";

import type { App } from "../../server";
import { apiBaseUrl } from "./apiBaseUrl";
import { authHeaders } from "./apiToken";

// `parseDate: false` stops Eden turning any string that looks like a date into a Date object: a
// Nugget titled "2026-12-06" (a daily note) would otherwise arrive as a Date, and dates arrive as
// the ISO strings the types say they are.
export const app = treaty<App>(apiBaseUrl(), { parseDate: false, headers: authHeaders() });
