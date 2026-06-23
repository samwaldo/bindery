# TP-15.25: GitHub Push Smoke Test

Branch: `codex/tp15-25-version-smoke`

## Scope

Small visible marker bump to confirm Codex can now push branches through GitHub CLI without GitHub Desktop.
This branch also carries forward the TP-15.2 migration-test follow-up that was pushed after PR #7 merged.

## Included

- Updated browser title, header badge, footer stamp, and Settings About marker to `TP-15.25`.
- Included the explicit v2→v3 IndexedDB migration fixture in `tests/stage1.test.mjs`.

## Verification

- `npm test` passes 69/69 checks.
- `npm run build`

## Notes

No schema, behavior, IA, or styling changes are intended in this branch.
