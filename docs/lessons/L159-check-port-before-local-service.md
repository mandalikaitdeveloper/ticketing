# L159 — Check a port before you start a local service

Date: 2026-12-16 · Area: tooling · Source: execution · Status: active
Keywords: redis, port, lsof, bind, local-service, isolation

## Symptom

T0 of the Ticketing rename plan (2026-12-16, ADR 0011) started a Ticketing Redis with `redis-server --port 6380 --bind 127.0.0.1`. It reported "Ready", and `redis-cli -p 6380 ping` answered `PONG`. An older Redis (since 2026-12-09) already listened on `*:6380`.

## Cause

The port was not checked before the start. macOS allowed a second bind on `127.0.0.1:6380` next to the wildcard listener. The start did not fail. A client reached a different server, depending on the address.

## Rule

Run lsof on a port before you start a local service; a wildcard listener can share the port.

## Guard

none yet. The plan ledger of T0 records the check: `lsof -nP -iTCP:<port> -sTCP:LISTEN` before any local service start.

## Evidence

The Ticketing rename plan in `docs/plans/` (2026-12-16), ledger row T0 (commit `6e24191`). The own instance moved to `127.0.0.1:6390`.
