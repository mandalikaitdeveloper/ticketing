import { Hono } from "hono";
import meRoute from "./me/me.route.js";
import activityLogRoute from "./activity-log/activity-log.route.js";
import departmentRoute from "./department/department.route.js";
import personRoute from "./department/person/person.route.js";
import integrationClientRoute from "./integration-client/integration-client.route.js";
import ticketRoute from "./ticket/ticket.route.js";
import dashboardRoute from "./ticket/dashboard/dashboard.route.js";
import targetDefaultRoute from "./ticket/target-default/target-default.route.js";
import notificationRoute from "./ticket/notification/notification.route.js";
import holidayRoute from "./holiday/holiday.route.js";
import categoryRoute from "./category/category.route.js";
import itCalendarRoute from "./it-calendar/it-calendar.route.js";
import { authenticate } from "../../middleware/auth.js";

const appRoutes = new Hono().use(authenticate);

appRoutes.route("/me", meRoute);
appRoutes.route("/activity-logs", activityLogRoute);
appRoutes.route("/integration-clients", integrationClientRoute);
appRoutes.route("/departments", departmentRoute);
appRoutes.route("/persons", personRoute);
// The dashboard reads mount before the ticket route, so `/tickets/dashboard` never reaches `/:number` (S12 api.md).
appRoutes.route("/tickets/dashboard", dashboardRoute);
appRoutes.route("/tickets", ticketRoute);
appRoutes.route("/target-defaults", targetDefaultRoute);
appRoutes.route("/notifications", notificationRoute);
appRoutes.route("/holidays", holidayRoute);
appRoutes.route("/categories", categoryRoute);
appRoutes.route("/it-calendar", itCalendarRoute);
export default appRoutes;
