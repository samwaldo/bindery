# TP-16.2.1 Usability Repair

## Scope

- Explicitly re-enabling Studio auto-title now works even when a title is already present.
- With auto-title enabled, Generate and Stream + Generate refresh the title before audio generation.
- The active generation button now carries one continuous left-to-right colored progress fill and elapsed label.
- Mobile text fields use a 16px minimum to avoid iOS focus zoom while preserving pinch zoom.
- Chat replies are steered toward connected spoken prose and away from headings, bullets, tables, and short list fragments.
- Visible version labels now read TP-16.2.1.
- `costLog` documentation now includes the shipped `chat` and `title` operations.

## Product Direction

- TP-16.3 is now Curriculum Core: editable syllabus -> reviewed lesson script -> deliberate audio render.
- All Chats, forking, and broad conversational discovery are deferred.
- Studio remains the manual workshop, not a required step in the curriculum flow.
- TP-16.3 will add a compact plate-colored `DOMAIN / TOPIC` filing slug to Library All rows.

## Compatibility

- No IndexedDB version bump.
- Database name remains `platen`.
- All `platen_*` storage keys remain unchanged.
- No lesson, topic, domain, thread, or message shape changes.

## Verification

- `npm test`
- `npm run build`
- Existing title present -> enable auto-title -> Generate refreshes the title.
- Typing a title still disables auto-title.
- Generate and Stream + Generate show progress inside the active button.
- Mobile form focus does not enlarge the page.
