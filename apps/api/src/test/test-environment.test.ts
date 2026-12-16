import { describe, expect, test } from "bun:test";
import { assertTestEnvironment, developmentTargets, isLocalTestDatabaseUrl, isMigrationTestDatabaseUrl } from "./test-environment.js";

const isolated = {
    nodeEnv: "test", databaseUrl: "postgresql://local@localhost/ticketing_test",
    redisDb: "1", developmentDatabaseUrl: "postgresql://local@localhost/ticketing", developmentRedisDb: "0",
};

describe("destructive test environment guard", () => {
    test("accepts isolated local and CI test targets", () => {
        expect(() => assertTestEnvironment(isolated)).not.toThrow();
        expect(() => assertTestEnvironment({ nodeEnv: "test", databaseUrl: isolated.databaseUrl, redisDb: "0" })).not.toThrow();
    });
    test("rejects a child test process inheriting development targets", () => {
        expect(() => assertTestEnvironment({ ...isolated, databaseUrl: isolated.developmentDatabaseUrl, redisDb: "0" })).toThrow("database");
    });
    test("rejects the development database even if its name ends in test", () => {
        expect(() => assertTestEnvironment({ ...isolated, developmentDatabaseUrl: isolated.databaseUrl })).toThrow("development");
    });
    test("rejects a test database of another product, also when its name follows the _test rule (ADR 0011 item 4)", () => {
        expect(() => assertTestEnvironment({ ...isolated, databaseUrl: "postgresql://local@localhost/drp_test" })).toThrow("Ticketing");
        expect(() => assertTestEnvironment({ ...isolated, databaseUrl: "postgresql://local@localhost/other_test" })).toThrow("Ticketing");
    });
    test("rejects a missing or blank test REDIS_DB instead of using index 0", () => {
        const ci = { nodeEnv: "test", databaseUrl: isolated.databaseUrl };
        for (const redisDb of [undefined, "", "   "]) {
            expect(() => assertTestEnvironment({ ...ci, redisDb })).toThrow("Redis");
            expect(() => assertTestEnvironment({ ...isolated, developmentRedisDb: "2", redisDb })).toThrow("Redis");
        }
    });
    test("rejects shared development Redis before FLUSHDB", () => {
        expect(() => assertTestEnvironment({ ...isolated, redisDb: "0" })).toThrow("Redis");
    });
    test("uses development Redis default 0 when .env omits its index", () => {
        const development = developmentTargets('DATABASE_URL="postgresql://local@localhost/ticketing"');
        expect(() => assertTestEnvironment({ ...isolated, redisDb: "0", ...development })).toThrow("Redis");
        expect(developmentTargets(undefined).developmentRedisDb).toBeUndefined();
    });
    test("database-only migration guard still rejects dev and needs no Redis", () => {
        expect(() => assertTestEnvironment({ nodeEnv: "test", databaseUrl: isolated.databaseUrl }, true)).not.toThrow();
        expect(() => assertTestEnvironment({ ...isolated, databaseUrl: isolated.developmentDatabaseUrl }, true)).toThrow("database");
    });
    test("rejects missing or malformed settings without exposing credentials", () => {
        for (const databaseUrl of [undefined, "not-a-url", "postgresql://sensitive:password@localhost/ticketing"]) {
            expect(() => assertTestEnvironment({ ...isolated, databaseUrl })).toThrow("database");
            try { assertTestEnvironment({ ...isolated, databaseUrl }); } catch (error) {
                expect(error instanceof Error ? error.message : "").not.toContain("password");
            }
        }
        expect(() => assertTestEnvironment({ ...isolated, nodeEnv: "development" })).toThrow("NODE_ENV");
        expect(() => assertTestEnvironment({ ...isolated, redisDb: "bad" })).toThrow("Redis");
    });
});

describe("local migration test database", () => {
    const local = (name: string, extra = "") => new URL(`postgresql://local@localhost:5432/${name}${extra}`);
    test("accepts any local database whose name follows the _test rule", () => {
        expect(isLocalTestDatabaseUrl(local("ticketing_test"))).toBe(true);
        expect(isLocalTestDatabaseUrl(local("ticketing_rbac_test"))).toBe(true);
        expect(isLocalTestDatabaseUrl(local("ticketing_baseline_test", "?schema=public"))).toBe(true);
        expect(isLocalTestDatabaseUrl(new URL("postgresql://local@127.0.0.1/ticketing_test_2"))).toBe(true);
    });
    test("rejects a non-test name, a remote host, another port, extra options, or no user", () => {
        expect(isLocalTestDatabaseUrl(local("ticketing"))).toBe(false);
        expect(isLocalTestDatabaseUrl(local("contest"))).toBe(false);
        expect(isLocalTestDatabaseUrl(local("purchase_test"))).toBe(false);
        expect(isLocalTestDatabaseUrl(local("purchase_hardening_test"))).toBe(false);
        expect(isLocalTestDatabaseUrl(local("drp_test"))).toBe(false);
        expect(isLocalTestDatabaseUrl(new URL("postgresql://local@db.example.com/ticketing_test"))).toBe(false);
        expect(isLocalTestDatabaseUrl(new URL("postgresql://local@localhost:6543/ticketing_test"))).toBe(false);
        expect(isLocalTestDatabaseUrl(local("ticketing_test", "?sslmode=disable"))).toBe(false);
        expect(isLocalTestDatabaseUrl(new URL("postgresql://localhost/ticketing_test"))).toBe(false);
        expect(isLocalTestDatabaseUrl(new URL("mysql://local@localhost/ticketing_test"))).toBe(false);
    });
});

describe("CI migration test database", () => {
    test("accepts only the Ticketing database of the backend-migration job", () => {
        expect(isMigrationTestDatabaseUrl(new URL("postgresql://ticketing@127.0.0.1:55439/ticketing_test"))).toBe(true);
        expect(isMigrationTestDatabaseUrl(new URL("postgresql://other@127.0.0.1:55439/other_test"))).toBe(false);
        expect(isMigrationTestDatabaseUrl(new URL("postgresql://drp@127.0.0.1:55439/drp_test"))).toBe(false);
    });
});
