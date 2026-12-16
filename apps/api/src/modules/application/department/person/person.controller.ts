import type { Context } from "hono";
import { sendSuccess } from "../../../../lib/api.response.js";
import { getValidated } from "../../../../lib/validator.js";
import * as personService from "./person.service.js";
import type { QueryPersonDTO } from "./person.schema.js";

export const listHandler = async (c: Context) => {
    const query = getValidated<QueryPersonDTO>(c, "query");
    return sendSuccess(c, await personService.listPersons(query), 200);
};
