import { hc } from "hono/client";
import type { AppType } from "@ticketing/api/client";

// Base "/" — routes carry their own /api/* prefix and vite proxies /api → :4000
// (see apps/web/vite.config.ts). Same-origin keeps auth cookies working.
export const api = hc<AppType>("/");
