import { Hono } from "hono";
import { getSessionHandler } from "./me.controller.js";

const meRoute = new Hono();

meRoute.get("/", getSessionHandler);

export default meRoute;
