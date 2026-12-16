#!/usr/bin/env bun
// Writes the ERP permission manifest of Ticketing (ADR 0011 item 2).
//   bun run --cwd packages/shared manifest              → docs/integration/ticketing-permissions.json
//   bun run --cwd packages/shared manifest -- <path>    → another path (used to compare two runs)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { buildSsoManifest, renderSsoManifest } from "../src/rbac/sso-manifest.ts";

// A runner may forward the `--` separator; skip it so the path is never a file named `--`.
const arg = process.argv[2] === "--" ? process.argv[3] : process.argv[2];
const target = arg ? resolve(arg) : join(import.meta.dir, "../../../docs/integration/ticketing-permissions.json");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, renderSsoManifest(buildSsoManifest()));
console.log(`sso manifest: ${target}`);
