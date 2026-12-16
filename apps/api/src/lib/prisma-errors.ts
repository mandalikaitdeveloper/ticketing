import { Prisma } from "@prisma/client";

function isPrismaError(err: unknown): err is Prisma.PrismaClientKnownRequestError {
    if (typeof err !== "object" || err === null) return false;
    return "code" in err && typeof (err as { code: unknown }).code === "string";
}

export function isPrismaUniqueError(err: unknown): boolean {
    return isPrismaError(err) && err.code === "P2002";
}

export function isPrismaUniqueErrorOn(err: unknown, field: string): boolean {
    if (!isPrismaError(err) || err.code !== "P2002") return false;
    const containsField = (value: unknown): boolean => {
        if (Array.isArray(value)) return value.some((item) => containsField(item));
        if (typeof value !== "object" || value === null) return false;

        for (const [key, nested] of Object.entries(value)) {
            if ((key === "target" || key === "fields") && Array.isArray(nested)) {
                if (nested.some((item) => item === field)) return true;
            }
            if (key === "constraint" || key === "cause" || key === "driverAdapterError") {
                if (containsField(nested)) return true;
            }
        }
        return false;
    };

    return containsField(err.meta) || uniqueIndexNamesField(err, field);
}

// Prisma 7.10 with adapter-pg reports only the index name and the table (`constraint.index`).
// The default name is `<table>_<col1>_<col2>_key`. A field whose name is a prefix of another
// column name (`period` and `period_id`) also matches: Prisma does not escape `_` in the name.
function uniqueIndexNamesField(err: Prisma.PrismaClientKnownRequestError, field: string): boolean {
    const cause = driverAdapterCause(err);
    if (cause === null || !("table" in cause) || !("constraint" in cause)) return false;
    const { table, constraint } = cause;
    if (typeof table !== "string" || typeof constraint !== "object" || constraint === null || !("index" in constraint)) return false;
    const index = constraint.index;
    const prefix = `${table}_`;
    if (typeof index !== "string" || !index.startsWith(prefix) || !index.endsWith("_key")) return false;
    const columns = index.slice(prefix.length, -"_key".length);
    return `_${columns}_`.includes(`_${field}_`);
}

export function isPrismaNotFoundError(err: unknown): boolean {
    return isPrismaError(err) && err.code === "P2025";
}

export function isPrismaForeignKeyError(err: unknown): boolean {
    if (isPrismaError(err) && err.code === "P2003") return true;
    if (err instanceof Error && err.message.includes("violates") && err.message.includes("foreign key constraint")) return true;
    return false;
}

// P2028 juga dipakai untuk transaction yang kedaluwarsa (meta.operation "commit", timeout, timeTaken).
// Hanya P2028 tanpa meta.operation dengan pesan "Unable to start a transaction" berarti pool penuh dalam maxWait.
export function isPrismaTransactionStartTimeout(err: unknown): boolean {
    if (!isPrismaError(err) || err.code !== "P2028") return false;
    const meta: unknown = err.meta;
    if (typeof meta === "object" && meta !== null && "operation" in meta) return false;
    return typeof err.message === "string" && err.message.includes("Unable to start a transaction");
}

// adapter-pg wraps a raw-query conflict as P2010 and keeps the PostgreSQL SQLSTATE in driverAdapterError.cause.
const driverAdapterCause = (err: Prisma.PrismaClientKnownRequestError): object | null => {
    const adapterError: unknown = err.meta?.["driverAdapterError"];
    const cause: unknown = typeof adapterError === "object" && adapterError !== null && "cause" in adapterError ? adapterError.cause : null;
    return typeof cause === "object" && cause !== null ? cause : null;
};

const rawQuerySqlState = (err: Prisma.PrismaClientKnownRequestError): unknown => {
    const cause = driverAdapterCause(err);
    return cause !== null && "originalCode" in cause ? cause.originalCode : null;
};

export function isPrismaSerializationError(err: unknown): boolean {
    if (!isPrismaError(err)) return false;
    if (err.code === "P2034" || err.code === "P2028") return true;
    if (err.code !== "P2010") return false;
    const sqlState = rawQuerySqlState(err);
    return sqlState === "40001" || sqlState === "40P01";
}

// A serialization failure or a deadlock that Postgres aborted; a retry can succeed.
// P2028 is excluded: an expired or closed transaction is a server fault, not a lock conflict.
export function isPrismaLockConflictError(err: unknown): boolean {
    if (!isPrismaError(err)) return false;
    if (err.code === "P2034") return true;
    if (err.code !== "P2010") return false;
    const sqlState = rawQuerySqlState(err);
    return sqlState === "40001" || sqlState === "40P01";
}

// A trigger that raises check_violation (23514) reaches Prisma as P2039 (ORM write) or P2010 (raw query).
// adapter-pg drops the CONSTRAINT field, so the trigger message starts with "<constraint>:" instead.
export function isPrismaCheckViolationOn(err: unknown, constraint: string): boolean {
    if (!isPrismaError(err) || rawQuerySqlState(err) !== "23514") return false;
    const cause = driverAdapterCause(err);
    const message: unknown = cause !== null && "originalMessage" in cause ? cause.originalMessage : null;
    return typeof message === "string" && message.startsWith(`${constraint}:`);
}
