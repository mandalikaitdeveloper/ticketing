import type { Context } from "hono";
import { logActivity } from "../../../lib/activity-logger.js";
import { sendSuccess } from "../../../lib/api.response.js";
import { getValidated } from "../../../lib/validator.js";
import type {
    ParamHolidayDTO,
    QueryHolidayListDTO,
    RequestHolidayCreateDTO,
    RequestHolidayRenameDTO,
} from "./holiday.schema.js";
import * as holidayService from "./holiday.service.js";

export const listHandler = async (c: Context) =>
    sendSuccess(c, await holidayService.listHolidays(getValidated<QueryHolidayListDTO>(c, "query")), 200);

/** One CREATE row after the commit, with both dates and the name (BR14, AC23). */
export const addHandler = async (c: Context) => {
    const body = getValidated<RequestHolidayCreateDTO>(c, "json");
    const created = await holidayService.addHolidays(body);
    const first = created.items[0]?.date ?? body.start_date;
    const last = created.items[created.items.length - 1]?.date ?? first;
    const span = first === last ? first : `${first} sampai ${last}`;
    await logActivity(c, "CREATE", `Tambah hari libur ${span}: ${created.items[0]?.name ?? body.name}`);
    return sendSuccess(c, created, 201);
};

/** An UPDATE row only when the name changed (flow.md → Rename). */
export const renameHandler = async (c: Context) => {
    const { date } = getValidated<ParamHolidayDTO>(c, "param");
    const body = getValidated<RequestHolidayRenameDTO>(c, "json");
    const result = await holidayService.renameHoliday(date, body);
    if (result.changed) {
        await logActivity(c, "UPDATE", `Ubah nama hari libur ${date}: ${result.previous_name} menjadi ${result.holiday.name}`);
    }
    return sendSuccess(c, result.holiday, 200);
};

export const deleteHandler = async (c: Context) => {
    const { date } = getValidated<ParamHolidayDTO>(c, "param");
    const deleted = await holidayService.deleteHoliday(date);
    await logActivity(c, "DELETE", `Hapus hari libur ${deleted.date}: ${deleted.name}`);
    return sendSuccess(c, { date: deleted.date }, 200);
};
