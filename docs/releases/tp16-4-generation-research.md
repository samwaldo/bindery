# TP-16.4 Generation Quality + Research

## Product

- New curricula default to Claude Sonnet 5.
- Syllabus and lesson drafting models are selected independently from Sonnet 4.6, Sonnet 5, and Opus 4.8.
- Cited web research is optional and capped at three searches per draft.
- Syllabus sources remain visible in the review and Topic surfaces.
- Lesson sources remain visible in Lesson detail and stay outside the spoken script.
- Lesson prompts now target listening length in words and silently check spoken structure before returning.

## Data + Cost

- `topic.syllabus` additively carries `syllabusModel`, `lessonModel`, `researchEnabled`, and `sources`.
- Generated lessons additively carry `draftModel` and `researchSources`.
- `costLog` now records provider and web-search counts.
- Search charges are included in estimated cost at the provider rate.
- Sonnet 5 introductory pricing changes automatically to its published standard rate on September 1, 2026.
- Backup export/import preserves lesson drafting model and research sources.

## Compatibility

- IndexedDB remains v3.
- Database name remains `platen`.
- All `platen_*` keys remain unchanged.
- Existing topics normalize to their prior Sonnet 4.6 behavior with research off.
- Research remains opt-in and audio is never generated automatically.

## Verification

- `npm test` - 111 checks.
- `npm run build`.
- Desktop and mobile New Topic layouts checked with no console errors.
- API harness confirms tool payload, source extraction, search usage, model routing, and persisted lesson metadata.

## Provider References

- Claude models: <https://platform.claude.com/docs/en/about-claude/models/overview>
- Claude pricing: <https://platform.claude.com/docs/en/about-claude/pricing>
- Claude web search: <https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool>
