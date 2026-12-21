# DESIGN review r1 — T15 skill repoint (remove integration API)

Stage: DESIGN (flow §2.0, `.agents/` change). Reviewer: codex:gpt-6-luna (effort medium), read-only.
Reviewed commit: 8310f8cd. Round 1.
Command: `codex exec -s read-only -c approval_policy=never -m gpt-6-luna -c model_reasoning_effort=medium`. Exit 0.

Verdict: REVISE

## F1 (medium) — .agents/skills/backend-auth/references/rbac.md:28 — `categoryManage` does not exist

Disposition: **rejected** with evidence. The key exists in the reviewed commit:
`packages/shared/src/rbac/permissions.ts:31` → `categoryManage: { key: "ticketing:category:manage", description: "Mengelola kategori tiket", group: "Pengaturan" }`
(`git show 8310f8cd:packages/shared/src/rbac/permissions.ts | grep -c categoryManage` → 1). The example line copies it verbatim.
