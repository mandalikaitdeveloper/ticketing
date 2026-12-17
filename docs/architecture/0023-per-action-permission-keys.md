# 0023 Per-action and data-scope permission keys

Status: Proposed (2026-12-17, branch `feature/rbac-per-action-keys`; becomes Accepted at the start bundle of `docs/plans/2026-12-17-rbac-per-action-keys.md`). Replaces decision 6 of 0012 and
the role derivation of decision 2. Builds on 0007 and 0011 (ERP owns people and keys). Module docs: `docs/modules/rbac/`.

## Context

ADR 0012 gave Ticketing three role keys and derived a role from them. Every route checks a role key and then the derived role (`requireRole`). Five services branch on the role to set the data scope.
FRM-IT-03 §IV lists 15 actions with four scopes. Rev.01 §2 row 6 (user, 2026-12-17) moves all RBAC to per-action and data-scope keys in the ERP manifest, with ERP Jabatan presets equal to §IV.
Gap C6 (the department and person routes have no `requireRole`) is one symptom of the two-check design.

The ERP manifest has `key`, `description`, `group`, `level`, and `depends_on` (ERP `docs/integration/sso.md:77-102`). It has no preset and no conflict rule.

## Decision

1. **Keys, not roles.** Authorization uses permission keys only. `requireRole`, `deriveRole`, `holdsItStaffKey`, `TicketingRole`, the three `ticketing:role:*` keys, and the `role` field of `/me` and `/persons` leave the code and the contract.
2. **One self-contained key per action and scope** (user Q1, model A). 28 new keys; 32 with the foundation keys. A suffix names the scope: `-own`, `-assigned`, `-all`. A key without a suffix has the fixed scope of its action.
   Each route names its key. A shared read route names the union of the keys of its family (`requireAnyPerm`).
3. **The data scope is the union of the held keys of one family** (read, reply, close). One shared function, `ticketScope`, builds it. An action key never reads a key of another family.
4. **ERP Jabatan presets equal §IV.** The manifest cannot carry a preset. The three presets are data in `packages/shared/src/rbac/permission-presets.ts`. A shared test maps each §IV cell to the keys.
   The ERP change document (`docs/integration/ticketing-rbac-erp-change.md`) tells the ERP admin how to build the Jabatan.
5. **No conflict rule in Ticketing** (user Q2). A person who holds the Requester keys and an IT key gets the union. The presets, the test, and the ERP change document are the only guard.
6. **`is_system` bypass applies to non-actor keys only** (user Q3, with A6). `effectiveKeys` adds every non-actor registry key to an `is_system` session. The actor keys are `ticket:create`, `-update-own`, `-cancel-own`, `-reopen-own`,
   `-reply-own`, `-reply-assigned`, `-reply-all`, `-work`, `-read-own`, `-read-assigned`. The web calls the same function.
7. **The person directory keeps a key snapshot in a child table** `person_permissions` and drops the three flags. "Holders of `ticket:work`" are the assignable staff. "Holders of `ticket:assign`" are the IT Admin recipients.
8. **The validator reads grants.** The `actors` column of `TRANSITIONS` becomes `grants` (key and relation). `ActorKind` and `actorKindsOf` leave.
9. **Release order** (user Q4, no production use): ERP uploads the new manifest and the admin builds the Jabatan first. Ticketing deploys the code and the migration after. No transition manifest.

## Consequences

- A wrong grant in ERP is a real right in Ticketing. Ticketing cannot detect it (AB2). This was already true for one key (ADR 0012 consequence); the number of keys to grant is now 28.
- The ERP admin must build three Jabatan from a table, by hand. A mistake shows only when a person tries the action. The smoke check in the ERP change document reduces this.
- An `is_system` account can no longer reply to a ticket unless it holds a reply key (A4). It keeps assign, reject, reclassify, close, read-all, and every settings key.
- `deriveRole` leaves, so FRM-IT-03 LG-04 ("role null") becomes "empty key list". Rev.01 §3.5 gets that edit in the records task.
- 337 doc rows that cite the role keys change in the code wave (records task). Until then, the old module docs describe the code of `main`.
- The wire contract changes (H06): `role` leaves `/me` and `/persons`; the registry and the manifest change. One contract lock covers all of it.
- The migration drops three columns. It is safe only because Ticketing has no production data (Q4 [Guessing]; the user confirmed "belum produksi" by choosing the default).

## Revisit when

- Ticketing goes to production before this ships: use a transition manifest (old and new keys) and one release of dual acceptance.
- ERP adds a preset or a conflict constraint to the manifest: move decisions 4 and 5 there.
- The key count passes about 60, or a second data scope appears (for example a department scope): reconsider model B (action and scope keys apart) or an attribute rule.
- An organization or tenant boundary is approved (`AGENTS.md` → Open decisions).
