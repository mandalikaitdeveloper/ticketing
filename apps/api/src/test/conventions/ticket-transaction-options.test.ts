import { expect, test } from "bun:test";
import { join } from "node:path";
import { Project, SyntaxKind } from "ts-morph";

// A03 (D03): a ticket-module transaction passes `{ maxWait, timeout }` (TX_OPTIONS), never the Prisma default.
// A spy on `prisma.$transaction` sees no call, so this guard reads the source.
const ROOT = join(import.meta.dir, "../../modules/application/ticket");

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
            if (options?.getText() !== "TX_OPTIONS") missing.push(`${file.getFilePath()}:${call.getStartLineNumber()}`);
        }
    }
    expect(missing).toEqual([]);
});
