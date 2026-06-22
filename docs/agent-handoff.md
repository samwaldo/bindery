# Agent Handoff Guide

Use this before starting work in Codex, Claude Code, or another coding agent.

## Start Here

1. Pull or fetch the latest GitHub state in GitHub Desktop.
2. Create a branch from current `main`.
3. Read `docs/README.md`, `docs/roadmap.md`, `docs/data-schema.md`, and the latest release note.
4. Confirm whether the task is a parity fix, hardening pass, or product feature.

## Branch Flow

- Use short, descriptive branches, for example `codex/tp15-structure-spec` or `claude/topic-chat-shell`.
- Keep `main` production-ready. Work branches should be tested before merge.
- Prefer pull requests even for solo work, because Netlify previews and PR diffs are useful checkpoints.
- After merging, pull `main` locally before starting the next branch.

## What Agents Should Update

- Add or update a release note for meaningful changes.
- Update `docs/testing/` when manual browser behavior changes.
- Update `docs/data-schema.md` before changing IndexedDB stores, localStorage contracts, import/export shape, or record fields.
- Update `docs/roadmap.md` only when product sequencing or decisions change.

## Implementation Guardrails

- Do not bump IndexedDB versions or rename persisted keys unless the task explicitly calls for a migration.
- Preserve `platen_*` localStorage keys until there is a planned migration.
- Do not mix broad product work with TP-14 parity/hardening fixes.
- Run `npm test` and `npm run build` before handing back code.
- Call out browser-only checks that cannot be proven by the Node harness.

## Handoff Note Template

Use this structure in PR descriptions, release notes, or final agent summaries:

```md
## Goal

## User-facing changes

## Technical changes

## Tests run

## Manual checks still needed

## Deferrals / known issues
```
