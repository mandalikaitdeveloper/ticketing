import { expect, test } from "bun:test";
import { join } from "node:path";
import { type Node, Project, SyntaxKind } from "ts-morph";

// A03 (D03): a ticket-module transaction passes `{ maxWait, timeout }` (TX_OPTIONS), never the Prisma default.
// A spy on `prisma.$transaction` sees no call, so this guard reads the source.
const ROOT = join(import.meta.dir, "../../modules/application/ticket");

/**
 * `TX_OPTIONS` itself, or `{ ...TX_OPTIONS, isolationLevel }`: the same bounds plus the snapshot of a read (board.service.ts → getBoard).
 * Any other property could replace `maxWait` or `timeout`, so the guard refuses it.
 */
function keepsTxBounds(options: Node | undefined): boolean {
    if (options?.getText() === "TX_OPTIONS") return true;
    const properties = options?.asKind(SyntaxKind.ObjectLiteralExpression)?.getProperties();
    if (!properties) return false;
    const spreads = properties.filter((property) => property.isKind(SyntaxKind.SpreadAssignment));
    const others = properties.filter((property) => !property.isKind(SyntaxKind.SpreadAssignment));
    return spreads.length === 1 && spreads[0]?.asKind(SyntaxKind.SpreadAssignment)?.getExpression().getText() === "TX_OPTIONS"
        && properties[0] === spreads[0]
        && others.every((property) => property.asKind(SyntaxKind.PropertyAssignment)?.getName() === "isolationLevel");
}

test("the guard accepts only TX_OPTIONS or TX_OPTIONS with an isolation level", () => {
    const file = new Project({ useInMemoryFileSystem: true }).createSourceFile("probe.ts", [
        "f(a, TX_OPTIONS);",
        "f(a, { ...TX_OPTIONS, isolationLevel: L });",
        "f(a, { ...TX_OPTIONS, timeout: 120_000 });",
        "f(a, { ...TX_OPTIONS, isolationLevel: L, maxWait: 1 });",
        "f(a, { isolationLevel: L, ...TX_OPTIONS });",
        "f(a, { maxWait: 10_000, timeout: 30_000 });",
        "f(a);",
    ].join("\n"));
    const verdicts = file.getDescendantsOfKind(SyntaxKind.CallExpression).map((call) => keepsTxBounds(call.getArguments()[1]));
    expect(verdicts).toEqual([true, true, false, false, false, false, false]);
});

test("every $transaction call in the ticket module passes TX_OPTIONS", () => {
    const project = new Project({ skipAddingFilesFromTsConfig: true });
    project.addSourceFilesAtPaths(join(ROOT, "**/*.ts"));
    const missing: string[] = [];
    for (const file of project.getSourceFiles()) {
        for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
            if (!call.getExpression().getText().endsWith(".$transaction")) continue;
            const [first, options] = call.getArguments();
            // The array form is two single-row writes with no batch; only the interactive form holds locks for a long time.
            if (first === undefined || first.getKind() === SyntaxKind.ArrayLiteralExpression) continue;
            if (!keepsTxBounds(options)) missing.push(`${file.getFilePath()}:${call.getStartLineNumber()}`);
        }
    }
    expect(missing).toEqual([]);
});
