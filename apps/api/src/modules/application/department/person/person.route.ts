import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requirePerm } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { listHandler } from "./person.controller.js";
import { QueryPersonSchema } from "./person.schema.js";

const personRoute = new Hono<{ Variables: { user: RequestUser } }>();

// `person:read` reads the person lists. The login writes the rows, so no write route exists (BR4).
personRoute.get("/", requirePerm(PERMISSIONS.ticketing.personRead), validate("query", QueryPersonSchema), listHandler);

export default personRoute;
