import { describe, expect, test } from "bun:test";
import { Prisma } from "@prisma/client";
import { isPrismaCheckViolationOn, isPrismaLockConflictError, isPrismaSerializationError, isPrismaTransactionStartTimeout, isPrismaUniqueErrorOn } from "../../lib/prisma-errors.js";

const START_TIMEOUT_MESSAGE = "Transaction API error: Unable to start a transaction in the given time.";
const EXPIRY_MESSAGE = "Transaction API error: A commit cannot be executed on an expired transaction. The timeout for this transaction was 50 ms, however 60 ms passed since the start of the transaction.";

const knownError = (code: string, message = START_TIMEOUT_MESSAGE, meta?: Record<string, unknown>) =>
    new Prisma.PrismaClientKnownRequestError(message, {
        code,
        clientVersion: Prisma.prismaVersion.client,
        meta,
    });

describe("isPrismaTransactionStartTimeout", () => {
    test("is true for P2028 (no pool connection within maxWait)", () => {
        expect(isPrismaTransactionStartTimeout(knownError("P2028"))).toBe(true);
    });

    test("is true for P2028 with empty meta and the start-timeout message (pool probe shape)", () => {
        expect(isPrismaTransactionStartTimeout(knownError("P2028", START_TIMEOUT_MESSAGE, {}))).toBe(true);
    });

    test("is false for P2028 of an expired transaction at commit", () => {
        const expired = knownError("P2028", EXPIRY_MESSAGE, { operation: "commit", timeout: 50, timeTaken: 60 });
        expect(isPrismaTransactionStartTimeout(expired)).toBe(false);
    });

    test("is false for other Prisma codes and plain errors", () => {
        expect(isPrismaTransactionStartTimeout(knownError("P2002"))).toBe(false);
        expect(isPrismaTransactionStartTimeout(new Error("P2028"))).toBe(false);
        expect(isPrismaTransactionStartTimeout(null)).toBe(false);
    });
});

describe("isPrismaSerializationError", () => {
    test("is true for P2034 and for a raw query P2010 whose PostgreSQL code is 40001 or 40P01", () => {
        expect(isPrismaSerializationError(knownError("P2034", "write conflict"))).toBe(true);
        for (const originalCode of ["40001", "40P01"]) {
            expect(isPrismaSerializationError(knownError("P2010", "Raw query failed", { driverAdapterError: { cause: { originalCode } } }))).toBe(true);
        }
    });

    test("is false for another raw query failure", () => {
        expect(isPrismaSerializationError(knownError("P2010", "Raw query failed", { driverAdapterError: { cause: { originalCode: "23505" } } }))).toBe(false);
    });
});

describe("isPrismaLockConflictError", () => {
    test("is true for P2034 and for a raw query P2010 whose PostgreSQL code is 40001 or 40P01", () => {
        expect(isPrismaLockConflictError(knownError("P2034", "write conflict"))).toBe(true);
        for (const originalCode of ["40001", "40P01"]) {
            expect(isPrismaLockConflictError(knownError("P2010", "Raw query failed", { driverAdapterError: { cause: { originalCode } } }))).toBe(true);
        }
    });

    test("is false for P2028, another raw query failure, and plain errors", () => {
        expect(isPrismaLockConflictError(knownError("P2028", EXPIRY_MESSAGE, { operation: "commit", timeout: 50, timeTaken: 60 }))).toBe(false);
        expect(isPrismaLockConflictError(knownError("P2028"))).toBe(false);
        expect(isPrismaLockConflictError(knownError("P2010", "Raw query failed", { driverAdapterError: { cause: { originalCode: "23505" } } }))).toBe(false);
        expect(isPrismaLockConflictError(new Error("40P01"))).toBe(false);
    });
});


describe("isPrismaCheckViolationOn", () => {
    // Shape read from a real trigger refusal (probe 2026-11-11): ORM writes answer P2039, raw queries P2010.
    const checkViolation = (code: string, originalMessage: string) =>
        knownError(code, "Invalid invocation", { driverAdapterError: { cause: { originalCode: "23514", originalMessage } } });

    test("is true for a check_violation of the named constraint from an ORM write or a raw query", () => {
        for (const code of ["P2039", "P2010"]) {
            expect(isPrismaCheckViolationOn(checkViolation(code, "fg_rm_pair_invariant: paired RM x is is_others"), "fg_rm_pair_invariant")).toBe(true);
        }
    });

    test("is false for another constraint, another SQLSTATE, and plain errors", () => {
        expect(isPrismaCheckViolationOn(checkViolation("P2039", "purchase_order_charge_choice_check: PO x"), "fg_rm_pair_invariant")).toBe(false);
        const unique = knownError("P2010", "Raw query failed", { driverAdapterError: { cause: { originalCode: "23505", originalMessage: "fg_rm_pair_invariant: x" } } });
        expect(isPrismaCheckViolationOn(unique, "fg_rm_pair_invariant")).toBe(false);
        expect(isPrismaCheckViolationOn(new Error("fg_rm_pair_invariant: x"), "fg_rm_pair_invariant")).toBe(false);
        expect(isPrismaCheckViolationOn(null, "fg_rm_pair_invariant")).toBe(false);
    });
});

describe("isPrismaUniqueErrorOn", () => {
    // Prisma 7.10 with adapter-pg names only the unique index and the table, not the fields.
    const indexViolation = (table: string, index: string) =>
        knownError("P2002", "Unique constraint failed", {
            modelName: "Model",
            driverAdapterError: {
                name: "DriverAdapterError",
                cause: { originalCode: "23505", kind: "UniqueConstraintViolation", constraint: { index }, table },
            },
        });

    test("is true when the default unique index of the table names the field", () => {
        expect(isPrismaUniqueErrorOn(indexViolation("integration_clients", "integration_clients_code_key"), "code")).toBe(true);
    });

    test("is true for each column of a composite unique index", () => {
        const err = indexViolation("replenishment_plans", "replenishment_plans_period_id_code_key");
        expect(isPrismaUniqueErrorOn(err, "period_id")).toBe(true);
        expect(isPrismaUniqueErrorOn(err, "code")).toBe(true);
        expect(isPrismaUniqueErrorOn(err, "name")).toBe(false);
    });

    test("is false for another field, another table prefix, or another error code", () => {
        expect(isPrismaUniqueErrorOn(indexViolation("integration_clients", "integration_clients_code_key"), "name")).toBe(false);
        expect(isPrismaUniqueErrorOn(indexViolation("integration_clients", "other_code_key"), "code")).toBe(false);
        expect(isPrismaUniqueErrorOn(knownError("P2025", "Not found", { target: ["code"] }), "code")).toBe(false);
    });

    test("keeps the field list shape of older Prisma releases", () => {
        expect(isPrismaUniqueErrorOn(knownError("P2002", "Unique constraint failed", { target: ["code"] }), "code")).toBe(true);
    });
});
