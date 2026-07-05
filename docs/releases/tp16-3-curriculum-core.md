# TP-16.3 Curriculum Core

## Product Loop

TP-16.3 makes the curriculum the primary creation path:

1. Describe what you want to learn.
2. Draft an ordered syllabus with editable title, purpose, depth, target duration, and lesson briefs.
3. Create the Topic with planned lesson slots.
4. Build a complete audio-ready script directly from a slot.
5. Review and edit the script in Lesson detail.
6. Render audio deliberately from Lesson detail.

Studio remains available as a manual workshop but is not part of this path.

## Surfaces

- New Topic now offers AI syllabus drafting or a manual starting point.
- The review step supports editing, adding, removing, and reordering lesson slots.
- Topic shows the syllabus sequence with Planned, Script ready, Audio ready, and Played states.
- Existing topics can create or edit a syllabus.
- Existing lessons that are not linked to slots remain available under Other lessons.
- Domain and Library topic counts include planned syllabus slots.
- Library All rows show a compact plate-colored `DOMAIN / TOPIC` filing slug.
- Topic chat is visually and verbally secondary to curriculum actions.

## Data + Engine

- `topic.syllabus` adds `depth`, `targetMinutes`, and ordered stable `slots`.
- Each slot stores `id`, `title`, `brief`, `position`, and optional `lessonId`.
- Lessons generated from slots add `syllabusSlotId`.
- Syllabus drafting uses Sonnet and logs the `syllabus` cost operation.
- Script generation reuses the existing audio-first lesson prompt and `lesson_text` cost path.
- Moving or deleting a linked lesson releases its syllabus slot.

## Compatibility

- IndexedDB remains v3.
- Database name remains `platen`.
- All `platen_*` keys remain unchanged.
- Description-only legacy syllabi normalize without migration.
- No audio is generated automatically.

## Verification

- `npm test`
- `npm run build`
- New Topic -> draft syllabus -> edit/reorder -> create.
- Planned slot -> build script -> Lesson detail.
- Edit script -> render using the existing Lesson-detail flow.
- Existing description-only topic -> create/edit syllabus.
- Library All shows filing metadata.
