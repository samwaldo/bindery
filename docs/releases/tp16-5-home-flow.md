# TP-16.5 Home Flow

## Product

- Home is now a working dashboard ordered around listening, browsing, starting, and building.
- Continue Listening shows up to four unique topics, with pinned topics first and recently played topics after them.
- Topics can be pinned from Home or Topic detail. Pins persist in this browser.
- Browse Domains remains the second band and keeps each domain's real plate colour.
- Start Something exposes New Topic, New Domain, Ask Anything, and Open Studio together.
- Continue Building surfaces the next review, lesson-build, or syllabus task for recent unfinished topics.

## Library Bridge

- Continue Listening opens Library All without replacing the user's saved Library ordering.
- Browse Domains opens the user's last Library segment.
- Continue Building opens Library Topics.
- Library now persists its sort choice and adds a dedicated Recently played ordering.

## Compatibility

- IndexedDB remains v3.
- Database name remains `platen`.
- All existing `platen_*` keys remain unchanged.
- New preferences use `platen_home_pinned_topics` and `platen_library_sort`.
- No lesson, topic, domain, player, generation, or chat data shape changes.

## Verification

- `npm test` - 125 checks.
- `npm run build`.
- Home checked at desktop and mobile widths with no horizontal overflow.
- Pinning, one-off chat launch, Home-to-Library segment routing, and Library sort persistence checked in-browser.
- Browser console has no errors.
