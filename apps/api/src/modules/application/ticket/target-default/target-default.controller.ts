import type { Context } from "hono";
import { logActivity } from "../../../../lib/activity-logger.js";
import { sendSuccess } from "../../../../lib/api.response.js";
import { getValidated } from "../../../../lib/validator.js";
import type { RequestTargetDefaultDTO } from "./target-default.schema.js";
import * as targetDefaultService from "./target-default.service.js";

export const getHandler = async (c: Context) => sendSuccess(c, await targetDefaultService.getTargetDefaults(), 200);

/** The activity log is the record of a setting (flow.md → Default hours): one `UPDATE` row after the commit, with the three values. */
export const saveHandler = async (c: Context) => {
    const body = getValidated<RequestTargetDefaultDTO>(c, "json");
    const saved = await targetDefaultService.saveTargetDefaults(body);
    await logActivity(c, "UPDATE", `Ubah target bawaan: tinggi ${saved.high_hours} jam, sedang ${saved.medium_hours} jam, rendah ${saved.low_hours} jam`);
    return sendSuccess(c, saved, 200);
};
