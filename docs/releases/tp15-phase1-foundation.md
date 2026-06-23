# TP-15 Phase 1: Design-System Foundation

Branch: `codex/tp15-foundation`

## Scope

Phase 1 applies the Bindery "Defaced Grid" skin foundation without changing the TP-14 data model, storage keys, lesson/topic shape, or navigation structure.

## Included

- Swapped the app font stack to Space Grotesk, Newsreader, and Space Mono.
- Added TP-15 skin tokens in `src/app.css`: paper backgrounds, contour borders, zone colors, misregistered shadows, halftone/hatch primitives, spot-stamp badges, and primary CTA styling.
- Restyled the stable TP-14 surfaces: Studio, Voices, Settings, modals, toasts, and the existing player shell.
- Added a visual waveform layer over the existing mini/fullscreen player scrubbers. The player engine and seek behavior are unchanged.
- Updated the visible build marker to `TP-15.1` / `Test Press 15.1` for deploy confirmation.
- Kept voice-instructions copy experimental/variable while preserving the existing request payload path.

## Deliberately Not Included

- No IndexedDB schema bump.
- No `domains` store, `domainId`, or `sourceThreadId`.
- No Home / Domain / Topic / Lesson IA changes.
- No Library Inbox-to-Unfiled rename.
- No player re-architecture.

## Verification

- `npm test` passed: 55/55 checks.
- `npm run build` passed.
- Local browser sanity check passed for Studio, Voices, and Settings:
  - TP-15.1 marker visible.
  - New font tokens present.
  - 2.5px contour cards visible.
  - Studio Generate uses vermilion zone color.
  - Settings About reads `Platen TP-15.1 · Test Press 15.1`.
  - No browser console errors.

## Next Phase

Phase 2 should start from this branch after review/merge and implement the schema v2-to-v3 migration plus the real IA shell from `docs/releases/bindery-tp15-build-spec.md`.
