import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { redisClient } from "../../../config/redis.js";
import { MAX_RESPONSE_BYTES, oidcHttp } from "../../../modules/auth/sso/sso.shared.js";
import { errorUrl, startLogin, useFakeProvider } from "./helpers.js";

// Review F3 (S23): the custom fetch caps the body of ERP discovery, JWKS, and token answers before a parser reads it.
const OVER = MAX_RESPONSE_BYTES + 1;
let healthy: typeof oidcHttp.fetch;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await redisClient.flushdb();
    await useFakeProvider();
    healthy = oidcHttp.fetch;
});
afterEach(() => {
    oidcHttp.fetch = healthy;
});

const discoveryDocument = async (url: string, init: RequestInit) => (await healthy(url, init)).text();

describe("response body cap on the ERP transport", () => {
    test("a body that declares a Content-Length over the cap ends in provider_error", async () => {
        oidcHttp.fetch = async (url, init) => {
            const text = await discoveryDocument(url, init);
            return new Response(text, { headers: { "content-type": "application/json", "content-length": String(OVER) } });
        };

        const { res } = await startLogin();

        expect(res.headers.get("location")).toBe(errorUrl("provider_error"));
    }, 15_000);

    test("a streamed body over the cap, with no Content-Length, ends in provider_error", async () => {
        let pulled = 0;
        oidcHttp.fetch = async () => {
            const chunk = new Uint8Array(64 * 1024).fill(32);
            // Finite on purpose: the stream ends at 2 MiB, so unfixed code finishes instead of hanging.
            const stream = new ReadableStream<Uint8Array>({
                pull(controller) {
                    if (pulled >= 2 * MAX_RESPONSE_BYTES) return controller.close();
                    pulled += chunk.length;
                    controller.enqueue(chunk);
                },
            });
            return new Response(stream, { headers: { "content-type": "application/json" } });
        };

        const { res } = await startLogin();

        expect(res.headers.get("location")).toBe(errorUrl("provider_error"));
        // The reader stops soon after the cap: it never drains an endless stream.
        expect(pulled).toBeLessThan(MAX_RESPONSE_BYTES + 4 * 64 * 1024);
    }, 15_000);

    test("a normal discovery document still works", async () => {
        const { res, authorize } = await startLogin();

        expect(res.status).toBe(302);
        expect(authorize?.pathname).toBe("/api/oidc/authorize");
    });
});
