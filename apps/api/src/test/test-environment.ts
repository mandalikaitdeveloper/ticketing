type TestEnvironment = {
    nodeEnv?: string;
    databaseUrl?: string;
    redisDb?: string;
    developmentDatabaseUrl?: string;
    developmentRedisDb?: string;
};

export function assertTestEnvironment(target: TestEnvironment, databaseOnly = false): void {
    if (target.nodeEnv !== "test") throw new Error("Destructive tests require NODE_ENV=test");
    let database: URL;
    try { database = new URL(target.databaseUrl ?? ""); } catch {
        throw new Error("Destructive tests require a valid test database");
    }
    if (!/^postgres(?:ql)?:$/.test(database.protocol) || !TEST_DATABASE_NAME.test(database.pathname)) {
        throw new Error("Destructive tests require a database named with _test");
    }
    if (!TICKETING_TEST_DATABASE_PATH.test(database.pathname)) {
        throw new Error("Destructive tests require a Ticketing test database (ticketing…_test)");
    }
    if (target.developmentDatabaseUrl) {
        const development = new URL(target.developmentDatabaseUrl);
        if (database.hostname === development.hostname &&
            (database.port || "5432") === (development.port || "5432") &&
            database.pathname === development.pathname) {
            throw new Error("Destructive tests cannot target the development database");
        }
    }
    if (databaseOnly) return;
    // A blank value is not index 0: `Number("")` would pass it to FLUSHDB on index 0 (ADR 0011 item 9).
    const rawRedisDb = target.redisDb?.trim();
    const redisDb = rawRedisDb ? Number(rawRedisDb) : Number.NaN;
    if (!rawRedisDb || !Number.isInteger(redisDb) || redisDb < 0 ||
        (target.developmentRedisDb !== undefined && redisDb === Number(target.developmentRedisDb))) {
        throw new Error("Destructive tests require an isolated Redis database");
    }
}

/** The `_test` name rule shared by every destructive test target. */
const TEST_DATABASE_NAME = /_test(?:$|_)/;

/** The Ticketing names: `ticketing_test` or a worktree database such as `ticketing_rename_test` (ADR 0011 item 4). */
const TICKETING_TEST_DATABASE_PATH = /^\/ticketing(?:_[a-z0-9]+)*_test(?:_[a-z0-9]+)*$/;

/**
 * A local Postgres database that a migration test may use: localhost on the default port, a named
 * user, a Ticketing `_test` name, and no option other than `?schema=public`. Callers still run
 * `assertCurrentTestEnvironment`, which also refuses the development database.
 */
export function isLocalTestDatabaseUrl(url: URL): boolean {
    return ["postgres:", "postgresql:"].includes(url.protocol)
        && ["localhost", "127.0.0.1"].includes(url.hostname) && (url.port || "5432") === "5432"
        && TEST_DATABASE_NAME.test(url.pathname) && TICKETING_TEST_DATABASE_PATH.test(url.pathname) && url.username.length > 0
        && (!url.search || url.search === "?schema=public") && !url.hash;
}

/**
 * The disposable database of the CI `backend-migration` job (`.github/workflows/sop-gate.yml`), or a
 * local `_test` database. Every migration test accepts both.
 */
export function isMigrationTestDatabaseUrl(url: URL): boolean {
    const ciDatabase = ["postgres:", "postgresql:"].includes(url.protocol)
        && url.hostname === "127.0.0.1" && url.port === "55439" && url.pathname === "/ticketing_test"
        && url.username === "ticketing" && !url.search && !url.hash;
    return ciDatabase || isLocalTestDatabaseUrl(url);
}

export function developmentTargets(development?: string): Pick<TestEnvironment, "developmentDatabaseUrl" | "developmentRedisDb"> {
    const value = (key: string): string | undefined => {
        const raw = development?.match(new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`, "m"))?.[1]?.trim();
        return raw?.replace(/^(["'])(.*)\1$/, "$2");
    };
    return {
        developmentDatabaseUrl: value("DATABASE_URL"),
        developmentRedisDb: development === undefined ? undefined : value("REDIS_DB") ?? "0",
    };
}

export async function assertCurrentTestEnvironment(databaseOnly = false): Promise<void> {
    const developmentFile = Bun.file(new URL("../../.env", import.meta.url));
    const development = await developmentFile.exists() ? await developmentFile.text() : undefined;
    assertTestEnvironment({
        nodeEnv: process.env.NODE_ENV, databaseUrl: process.env.DATABASE_URL,
        redisDb: process.env.REDIS_DB,
        ...developmentTargets(development),
    }, databaseOnly);
}
