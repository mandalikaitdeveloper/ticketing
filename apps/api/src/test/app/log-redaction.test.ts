import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import app from "../../app.js";
import { logger } from "../../lib/logger.js";

// BR10, AC6, QA Q1 and Q3: no log line of the whole app holds the SSO callback values, at any level.
// The spies read what every logger call of the app receives (the message and the metadata), not only `requestLogger`.
const LEVELS = ["error", "warn", "info", "http", "verbose", "debug", "silly"] as const;
const spies = LEVELS.map((level) => spyOn(logger, level).mockImplementation(() => logger));
const everyLine = () => spies.flatMap((spy) => (spy.mock.calls as unknown[][]).map((call) => JSON.stringify(call))).join("\n");
const httpMessages = () => (spies[LEVELS.indexOf("http")]?.mock.calls as unknown[][]).map((call) => String(call[0]));

afterEach(() => spies.forEach((spy) => spy.mockClear()));
afterAll(() => spies.forEach((spy) => spy.mockRestore()));

const CALLBACK = "/api/auth/sso/callback";
const MARKERS = ["MARK-CODE-7f3a", "MARK-STATE-9c1d", "MARK-SESSION-2b8e"];
const expectNoMarker = () => {
    const lines = everyLine();
    for (const marker of MARKERS) expect(lines).not.toContain(marker);
};

describe("the log of the whole app: the SSO callback query (BR10, AC6, Q1)", () => {
    test("the incoming and the outgoing http lines hold no code, state, or session_state value", async () => {
        const res = await app.request(`${CALLBACK}?code=${MARKERS[0]}&state=${MARKERS[1]}&session_state=${MARKERS[2]}&iss=https://erp.example`);

        expect(res.status).toBe(302);
        expectNoMarker();
        const messages = httpMessages();
        expect(messages.some((line) => line.startsWith(`<-- GET ${CALLBACK}?`))).toBe(true);
        expect(messages.some((line) => line.startsWith(`--> GET ${CALLBACK}?`))).toBe(true);
        expect(messages.join("\n")).toContain("iss=https://erp.example");
    });

    test("the other query values stay readable in the http lines", async () => {
        await app.request("/api/app/it-calendar/entries?from=2026-12-01&to=2026-12-31");

        const messages = httpMessages().join("\n");
        expect(messages).toContain("from=2026-12-01");
        expect(messages).toContain("to=2026-12-31");
    });

    test("a refused callback (400, too long a code) leaves no value in any line", async () => {
        await app.request(`${CALLBACK}?code=${MARKERS[0]}${"x".repeat(3000)}&state=${MARKERS[1]}&session_state=${MARKERS[2]}`);

        expectNoMarker();
    });
});

describe("the log of the whole app: the key match is case-insensitive (Q3)", () => {
    test("CODE, State, and SESSION_STATE are redacted in every line", async () => {
        await app.request(`${CALLBACK}?CODE=${MARKERS[0]}&State=${MARKERS[1]}&SESSION_STATE=${MARKERS[2]}`);

        expectNoMarker();
    });

    test("a percent-encoded key name is redacted too", async () => {
        await app.request(`${CALLBACK}?%63ode=${MARKERS[0]}&st%61te=${MARKERS[1]}&session%5Fstate=${MARKERS[2]}`);

        expectNoMarker();
    });

    test("a semicolon as the pair separator hides no value (QA self-check F1)", async () => {
        await app.request(`${CALLBACK}?x=1;code=${MARKERS[0]};state=${MARKERS[1]}&session_state=${MARKERS[2]}`);

        expectNoMarker();
    });

    test("a semicolon pair is redacted and the other pairs stay readable in the http lines", async () => {
        await app.request(`${CALLBACK}?x=1;code=${MARKERS[0]}&iss=https://erp.example`);

        const messages = httpMessages().join("\n");
        expect(messages).toContain("x=1;code=[REDACTED]");
        expect(messages).toContain("iss=https://erp.example");
    });

    test.each([
        ["code[]", "state[]", "session_state[]"],
        ["CODE[]", "State[]", "SESSION_STATE[]"],
        ["code%5B%5D", "state%5b%5d", "session_state%5B%5D"],
        ["code[0]", "state[a]", "session_state[][]"],
    ])("a bracket key (%s) hides no value (QA self-check F1)", async (code, state, session) => {
        await app.request(`${CALLBACK}?${code}=${MARKERS[0]}&${state}=${MARKERS[1]}&${session}=${MARKERS[2]}`);

        expectNoMarker();
    });

    test("a repeated key is redacted at each occurrence", async () => {
        await app.request(`${CALLBACK}?code=${MARKERS[0]}&code=${MARKERS[1]}&state=${MARKERS[2]}`);

        expectNoMarker();
    });
});
