# TP-16.5.2 — Surface + Voice Polish

## Summary

Small visual and defaults pass on top of TP-16.5.1.

## Changes

- Added a colored Home hero band and rebound top-level surfaces:
  - Home: vermilion
  - Studio: cyan
  - Library: yellow
  - More: magenta
- Simplified Lesson-detail render controls so the large Render button opens the panel and does not remain duplicated above the panel.
- Reworked the player waveform visual into calmer bars with a dynamic left-to-right played progress fill.
- Seeded two pinned default voice profiles:
  - Sloane: Marin with warm, sharp editorial instructions.
  - Sterling: Onyx with warm, measured mentor instructions.
- Replaced the default preview text with the new concise “clear away the noise” passage.

## Compatibility

- IndexedDB remains v3.
- Database name remains `platen`.
- All `platen_*` keys remain unchanged.
- Default voices are localStorage-backed profile seeds only.

## Verification

- Run `npm test` and `npm run build`.
- Browser-check Home, Studio, Library, More, Lesson render panel, player waveform progress, and Voices profile defaults.
