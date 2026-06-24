# TP-15.4 — Plate Ownership + Bespoke Controls

Design-review pass for the Defaced Grid skin.

## Changes

- Added a shared `VoiceGrid` component and used it for Studio voice picking, voice-profile Base voice, and Settings default reading voice.
- Replaced Studio's native `Save to` dropdown with a contoured domain/topic picker with plate swatches.
- Added additive domain `plate` data (`cyan`, `magenta`, `yellow`) with runtime, idempotent back-fill. DB remains `platen`, DB version remains `3`, and all `platen_*` keys are unchanged.
- Bound Domain, Topic, Lesson, Home domain cards, and Library topic cards to each domain's real plate instead of hardcoded cyan/magenta.
- Re-keyed Home to vermilion while leaving Generate/playback as the loud engine action.
- Added `--zone-wash` and full plate header bands for entered surfaces.
- Kept lesson reading bodies on clean paper.
- Bumped visible markers to `TP-15.4`.

## Verification

- `npm test`
- `npm run build`

## Deferred

- TP-16 chat/conversation surfaces remain out of scope.
- Player/generation logic was not re-architected.

