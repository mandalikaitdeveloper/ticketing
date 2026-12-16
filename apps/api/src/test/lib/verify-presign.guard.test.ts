import { describe, expect, test } from "bun:test";
import { assertTestBucket } from "../../../scripts/verify-presign.js";

// T20: the guard of scripts/verify-presign.ts. The script never runs against a server in a test: the guard ends it before any request.
const API_DIR = new URL("../../../", import.meta.url).pathname;

describe("verify-presign guard (N6)", () => {
    test("accepts a bucket name that ends in -test", () => {
        expect(() => assertTestBucket("ticketing-attachments-test")).not.toThrow();
    });

    test.each(["ticketing-attachments", "ticketing-test-attachments", "test", "prod", "ticketing-attachments-test-old", ""])(
        "refuses %p", (name) => {
            expect(() => assertTestBucket(name)).toThrow(/does not end in "-test"/);
        },
    );

    test("the script exits 1 with the reason and makes no request when the bucket is not a test bucket", async () => {
        // The endpoint is a closed port: a request would end with a connection error, not with the guard message.
        const child = Bun.spawn([process.execPath, "scripts/verify-presign.ts"], {
            cwd: API_DIR,
            env: {
                ...process.env, S3_ENDPOINT: "http://127.0.0.1:9", S3_REGION: "us-east-1", S3_BUCKET: "ticketing-attachments",
                S3_ACCESS_KEY_ID: "dummy", S3_SECRET_ACCESS_KEY: "dummy",
            },
            stdout: "pipe", stderr: "pipe",
        });
        const [stdout, stderr] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);

        expect(await child.exited).toBe(1);
        expect(stderr).toContain('does not end in "-test"');
        expect(stdout).not.toContain("PASS");
        expect(stdout).not.toContain("FAIL");
    });
});
