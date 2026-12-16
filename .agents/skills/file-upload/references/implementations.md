# File and Document Upload — Implementations and Drift

> **Status:** Ticketing has no upload feature yet. No file in this skill points at a Ticketing upload
> implementation. Where the pattern has no Ticketing file, this file says so.

## Why this skill exists

The upload pattern uses `src/lib/document-file.ts` and `src/lib/s3.ts` in one order: checks → S3 →
transaction → cleanup → presigned download. Ticketing has no feature that uses it. The example is a
supporting document on a `replenishment-plan` (UI: "Rencana Replenishment"), which has no module yet.

| Feature | Backend | Frontend | Key prefix |
|---|---|---|---|
| Supporting document on a `replenishment-plan` (example) | No Ticketing reference yet; follow the template | No Ticketing reference yet; follow the template | `replenishment-plan-documents/<plan id>/` |
| Profile photo, signature (images) | No Ticketing reference yet; follow the template (`apps/api/src/modules/application/me/` has no upload) | No Ticketing reference yet; follow the template | `accounts/<account id>/` (`generateKey`) |

A `demand-forecast` CSV upload is a data import (preview → execute, Redis session). It belongs to
`import-pipeline`. It shares only the multipart boundary helper `GetUploadedJsonFile` and
`bodyLimit` with this skill.

## Canonical

| Side | Path | Why |
|---|---|---|
| Backend | No Ticketing reference yet; follow the template | Full set to build: per-owner permission, `assertDocumentFile`, idempotency with content hash, version check, S3 cleanup, tombstone delete, audit. For the module layout, copy `apps/api/src/modules/application/integration-client/` |
| Frontend | No Ticketing reference yet; follow the template | Idempotency key in the hook, safe download URL check, tests for helper, service, hooks, dialogs. For the feature layout, copy `apps/web/src/features/integration-client/` |

## Drift

Ticketing has no upload code, so it has no upload drift. Gaps to close with the first upload feature:

| Where | Gap | Standard |
|---|---|---|
| `apps/api/src/lib/` | `document-file.ts`, `s3.ts`, `image.ts`, and `get.file.ts` do not exist yet | Create them with the first upload (A08: business-agnostic, single-writer files, flow §6.3) |
| Key generation | `randomUUID()` inline versus `generateKey` | Both give a random key (S19). `generateKey` names the module and entity; either is accepted |
| Image features | sharp conversion in the API request | C01: heavy image work belongs in a worker. Accept it only with a small `bodyLimit` and `maxSize` |
| Image features | MIME allowlist only; no magic-byte check | sharp decode rejects non-images; review only |
| Replaced file | `deleteObject(oldKey).catch(() => {})` drops the error silently | Log the orphan key |
| FE dropzone | Hidden raw `<input type="file">` | No shadcn file input exists. Review only (FU01 lists no file input) |
| New photo upload | DB row first, then `putObject` | S3 first, DB second, delete the object on failure |

## Facts not verified

- The S3 bucket retention policy for tombstoned objects. The code comment says "the object
  follows the retention policy"; no policy file exists in the repo.
- The nginx body limit in production. The 413 HTML mapping in the frontend service assumes it.
- `presignPutUrl` (direct browser upload) exists in `src/lib/s3.ts`, but no feature uses it.
  Ask before you design a direct-to-S3 upload.
