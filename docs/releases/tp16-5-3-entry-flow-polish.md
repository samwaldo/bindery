# TP-16.5.3 - Entry Flow Polish

## Summary

- Reworked Home so the first actionable surface is Keep Listening with playable recent lessons.
- Added a starter fallback that opens the seeded prompt lesson when there is no playable audio yet.
- Simplified Home, Library, Studio, and More headers; Studio keeps the New Session action.
- Moved CMYK/registration marks out of primary header controls and into the page background.
- Added deeper follow-on actions for loose/source-linked lessons: build a syllabus from this lesson and reopen the source conversation.
- Added Create new topic from this inside the Lesson Move to dialog.

## Compatibility

- IndexedDB remains v3.
- Database remains `platen`; all `platen_*` keys are unchanged.
- No stored lesson/topic/domain shape changes.

## Verification

- `npm test` - 128/128
- `npm run build`
