# L191 — Form dom id per page

Date: 2026-12-17 · Area: frontend · Source: browser · Status: active
Keywords: form, dom, id, per, page

## Symptom

Two forms on one page used the same field id. A label click focused the field of the other form.

## Cause

`TextareaForm` derived the DOM id from the field name only. Two forms with one field name shared one id.

## Rule

Give each form field on one page a distinct DOM id; pass the id prop of TextareaForm.

## Guard

Row in `.agents/skills/frontend-forms/SKILL.md` → Input types: `TextareaForm` has an `id` prop.

## Evidence

FE takeover runs, 2026-12-17: `TextareaForm` got an `id` prop.
