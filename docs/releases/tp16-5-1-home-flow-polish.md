# TP-16.5.1 — Home Flow Polish

## Summary

Small polish and bug-fix patch on top of TP-16.5.

## Changes

- Fixed Lesson-detail render persistence by normalizing lesson records before IndexedDB writes. This prevents reactive/browser-only values from being saved and addresses the `IDBObjectStore.put` clone failure seen during re-render.
- Restyled Studio with a vermilion press-sheet header so it matches the visual weight of Home, Library, and entered content surfaces.
- Clarified New Topic model pricing: Syllabus Model now shows an estimated cost per syllabus, while Lesson Model remains per 5-minute script.
- Added a concise web-research cost note: `adds ~$0.01–0.04 per draft`.
- Renamed the visible one-off destination from Unfiled to Loose Leaf in Studio, Library, and Lesson move controls. Data remains `topicId: null`; no migration.

## Compatibility

- IndexedDB remains v3.
- Database name remains `platen`.
- All `platen_*` keys remain unchanged.
- Loose Leaf is a product label only; import/export and stored lesson shape are unchanged.

## Verification

- Adds a proxy-save regression around lesson persistence.
- Run `npm test` and `npm run build` before merge/deploy.
