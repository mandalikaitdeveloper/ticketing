# L165 — Pull CI service images from the ECR Public mirror

Date: 2026-12-17 · Area: tooling · Source: execution · Status: active
Keywords: docker, ci, postgres, redis, toomanyrequests, service, image, ecr

## Symptom

`backend-integration` and `backend-migration` failed at "Initialize containers": `docker pull postgres:16` answered `toomanyrequests: too many failed login attempts` and `unauthorized: incorrect username or password`. Three re-runs of run 49898970166 failed the same way (2026-12-17).

## Cause

Docker Hub refused the pulls of the GitHub-hosted runners. The workflow pulled its service images from Docker Hub without credentials. So an external service blocked every API job of every PR.

## Rule

Pull CI service images from public.ecr.aws/docker/library, not Docker Hub, which refuses runner pulls.

## Guard

`.github/workflows/sop-gate.yml` pulls `postgres:16` and `redis:7` from `public.ecr.aws/docker/library/` (PR #115). The comment above each `services` block names the reason.

## Evidence

PR #115 (`chore/ci-ecr-images`, commit `1f5b459`); plan `docs/plans/2026-12-17-ci-ecr-images.md`; the run of head `d679682` pulled the ECR images and ran the tests.
