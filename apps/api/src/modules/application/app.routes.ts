import { Hono } from "hono";
import meRoute from "./me/me.route.js";
import activityLogRoute from "./activity-log/activity-log.route.js";
import integrationClientRoute from "./integration-client/integration-client.route.js";
import { authenticate } from "../../middleware/auth.js";

const appRoutes = new Hono().use(authenticate);

appRoutes.route("/me", meRoute);
appRoutes.route("/activity-logs", activityLogRoute);
appRoutes.route("/integration-clients", integrationClientRoute);
export default appRoutes;
