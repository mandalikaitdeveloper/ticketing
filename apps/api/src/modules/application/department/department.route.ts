import { Hono } from "hono";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requirePerm } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { listHandler, renameHandler } from "./department.controller.js";
import { ParamDepartmentSchema, QueryDepartmentSchema, RequestDepartmentSchema } from "./department.schema.js";

const departmentRoute = new Hono<{ Variables: { user: RequestUser } }>();

// BR16: only the IT Admin reads and renames. An is_system account passes requirePerm (N3).
departmentRoute.get("/", requirePerm(PERMISSIONS.ticketing.roleItAdmin), validate("query", QueryDepartmentSchema), listHandler);
departmentRoute.patch(
    "/:slug",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    validate("param", ParamDepartmentSchema),
    validate("json", RequestDepartmentSchema),
    renameHandler,
);

export default departmentRoute;
