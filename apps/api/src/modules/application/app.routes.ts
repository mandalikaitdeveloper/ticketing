import { Hono } from "hono";
import meRoute from "./me/me.route.js";
import activityLogRoute from "./activity-log/activity-log.route.js";
import integrationClientRoute from "./integration-client/integration-client.route.js";
import finishedGoodsRoute from "./finished-goods/finished-goods.route.js";
import warehouseRoute from "./warehouse/warehouse.route.js";
import outletRoute from "./outlet/outlet.route.js";
import fgGroupingRoute from "./fg-grouping/fg-grouping.route.js";
import { authenticate } from "../../middleware/auth.js";

const appRoutes = new Hono().use(authenticate);

appRoutes.route("/me", meRoute);
appRoutes.route("/activity-logs", activityLogRoute);
appRoutes.route("/integration-clients", integrationClientRoute);
appRoutes.route("/finished-goods", finishedGoodsRoute);
appRoutes.route("/warehouses", warehouseRoute);
appRoutes.route("/outlets", outletRoute);
appRoutes.route("/fg-grouping", fgGroupingRoute);
export default appRoutes;
