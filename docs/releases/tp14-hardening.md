# Release Note: TP-14 Hardening

## Goal

Apply the first post-migration hardening pass after manual TP-14 testing, without starting TP-15 feature work.

Branch: `codex/tp14-hardening`

Merged to production `main` in pull request #2.

## User-Facing Changes

- Studio auto-title default now stays in sync with Settings for new or untouched sessions.
- Visible app marker is now TP-13.2 / Test Press 13.2 for quick deploy confirmation.
- Studio shows the active voice and clarifies the fresh-session default is Nova.
- Voice instructions are labeled as experimental because model response can be subtle.
- Player scrubbers seek on release rather than continuously while dragging.
- Exported MP3 files use readable names plus short ids.
- Toast actions still work, but toast text is rendered safely.

## Technical Changes

- Added `npm test`.
- Replaced CDN JSZip with an npm dependency.
- Preview cache keys now include actual preview text, not only text length.
- Removed raw HTML toast rendering.
- Cleaned up major Svelte accessibility warnings from clickable non-controls.
- Replaced scaffold README with a project README.

## Verification

- `npm test` passed: 55/55 checks.
- `npm run build` passed cleanly.
- Netlify production deployed from merged `main`.

## Manual Checks

Use `docs/testing/tp14-checklist.md`, with special attention to:

- Auto-title Settings to Studio sync.
- Scrubber behavior in bottom and fullscreen player.
- Export/import round trip.
- Live OpenAI TTS request payload still includes `instructions` for `gpt-4o-mini-tts`.

## Deferrals

- Library draft rows still have one Render audio action; Generate and Stream + Generate in Library are TP-15 work.
- Import still lands lessons in Inbox and does not preserve topic structure.
- Voice instructions remain available but are not guaranteed to produce strong emotional changes.
