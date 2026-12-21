# L224 — Port the shadcn Chart without ChartStyle

Date: 2026-12-22 · Area: security · Source: security · Status: active
Keywords: shadcn, chart, recharts, ChartStyle, dangerouslySetInnerHTML, FSEC002, check:security

## Symptom

The first `check:security` run of `feature/it-dashboard-layout` failed with `FSEC002 apps/web/src/components/ui/chart.tsx:65`: `dangerouslySetInnerHTML` in `ChartStyle`.

## Cause

The shadcn/ui Chart source writes a `<style>` element with `dangerouslySetInnerHTML` to set the `--color-<key>` variables per theme. The repo bans the pattern (FS03), and the scan flags it even when the input is a static `ChartConfig`.

## Rule

When you add the shadcn Chart, drop ChartStyle and set the --color-<key> variables through the style prop.

## Guard

The scan `check:security` (FSEC002) fails the pattern. The port in `apps/web/src/components/ui/chart.tsx` (commit 3c8fb804) is the reference: `ChartContainer` sets the variables through `style`, light theme only. Fold candidate: `frontend-ui` → shadcn components.

## Evidence

`docs/reviews/2026-12-22-it-dashboard-layout-fe-security.md`; ledger row `T4 security` of `docs/plans/2026-12-22-it-dashboard-layout.md`.
