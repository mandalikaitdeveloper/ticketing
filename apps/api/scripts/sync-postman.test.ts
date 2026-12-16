import { describe, expect, mock, test } from "bun:test";
import { COLLECTION_PATH, FOREIGN_COLLECTION_UIDS, pushCollection, resolvePushTarget, type FetchLike } from "./sync-postman.js";

// Postman push never writes to another product's collection (ADR 0011, plan AC10). No network call runs here.
const DRP_COLLECTION_UID = "56244996-5b2aac5d-638c-4709-a3e6-58f3530bb67f";

describe("postman push target", () => {
    test("the collection file is the Ticketing collection", () => {
        expect(COLLECTION_PATH.endsWith("docs/postman/ticketing.postman_collection.json")).toBe(true);
    });

    test("refuses an empty or missing collection UID", () => {
        for (const env of [{ POSTMAN_API_KEY: "PMAK-dummy" }, { POSTMAN_API_KEY: "PMAK-dummy", POSTMAN_COLLECTION_UID: "" }, { POSTMAN_API_KEY: "PMAK-dummy", POSTMAN_COLLECTION_UID: "   " }]) {
            expect(resolvePushTarget(env)).toEqual({ ok: false, reason: expect.stringContaining("POSTMAN_COLLECTION_UID") });
        }
    });

    test("refuses the collection UID of the DRP foundation", () => {
        expect(FOREIGN_COLLECTION_UIDS).toContain(DRP_COLLECTION_UID);
        expect(resolvePushTarget({ POSTMAN_API_KEY: "PMAK-dummy", POSTMAN_COLLECTION_UID: DRP_COLLECTION_UID }))
            .toEqual({ ok: false, reason: expect.stringContaining("bukan koleksi Ticketing") });
    });

    test("refuses a missing API key", () => {
        expect(resolvePushTarget({ POSTMAN_COLLECTION_UID: "1-abc" })).toEqual({ ok: false, reason: expect.stringContaining("POSTMAN_API_KEY") });
    });

    test("a refused target makes no network call", async () => {
        for (const uid of [undefined, "", "   ", DRP_COLLECTION_UID]) {
            const fetchImpl = mock<FetchLike>(async () => new Response("{}"));
            const env = uid === undefined ? { POSTMAN_API_KEY: "PMAK-dummy" } : { POSTMAN_API_KEY: "PMAK-dummy", POSTMAN_COLLECTION_UID: uid };

            const result = await pushCollection({ collection: {}, env, fetchImpl });

            expect(result.ok).toBe(false);
            expect(fetchImpl).not.toHaveBeenCalled();
        }
    });

    test("a valid target sends one PUT to that collection", async () => {
        const fetchImpl = mock<FetchLike>(async () => Response.json({ collection: { uid: "1-abc", name: "Ticketing API" } }));

        const result = await pushCollection({ collection: { info: {} }, env: { POSTMAN_API_KEY: "PMAK-dummy", POSTMAN_COLLECTION_UID: "1-abc" }, fetchImpl });

        expect(result.ok).toBe(true);
        expect(fetchImpl.mock.calls).toEqual([[
            "https://api.getpostman.com/collections/1-abc",
            {
                method: "PUT",
                headers: { "X-Api-Key": "PMAK-dummy", "Content-Type": "application/json" },
                body: JSON.stringify({ collection: { info: {} } }),
                signal: expect.any(AbortSignal),
            },
        ]]);
    });
});
