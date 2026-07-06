# TP-16.4 Generation Quality + Research

## Product

- New curricula default to Claude Sonnet 5.
- Syllabus and lesson drafting models are selected independently from Sonnet 5, Opus 4.8, GPT-5.5, and GPT-5.4 mini.
- Each model choice shows a compact rough price range for a five-minute script.
- Web research defaults on for new curricula and can be disabled; source links stay outside the spoken script.
- Syllabus sources remain visible in the review and Topic surfaces.
- Lesson sources remain visible in Lesson detail and stay outside the spoken script.
- Lesson prompts now target listening length in words and silently check spoken structure before returning.
- The model picker links to More → API Usage for comparison details instead of crowding the creation flow.

## Data + Cost

- `topic.syllabus` additively carries `syllabusModel`, `lessonModel`, `researchEnabled`, and `sources`.
- Generated lessons additively carry `draftModel` and `researchSources`.
- `costLog` now records provider and web-search counts.
- Search charges are included in estimated cost at the provider rate.
- Sonnet 5 introductory pricing changes automatically to its published standard rate on September 1, 2026.
- More → API Usage shows local estimated totals, recent calls, model comparisons, and the separate audio estimate.
- Backup export/import preserves lesson drafting model and research sources.

## Compatibility

- IndexedDB remains v3.
- Database name remains `platen`.
- All `platen_*` keys remain unchanged.
- Existing topics missing model metadata normalize to Sonnet 5; an explicitly saved valid model remains unchanged.
- Existing topics keep their saved research setting, while new curricula start with research enabled.
- Audio is never generated automatically.

## Verification

- `npm test` - 118 checks.
- `npm run build`.
- Desktop and mobile New Topic layouts checked with no console errors.
- API harness confirms Anthropic and OpenAI payloads, source extraction, search usage, model routing, cost logging, and persisted lesson metadata.

## Provider References

- Claude models: <https://platform.claude.com/docs/en/about-claude/models/overview>
- Claude pricing: <https://platform.claude.com/docs/en/about-claude/pricing>
- Claude web search: <https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool>
- OpenAI models: <https://developers.openai.com/api/docs/models>
- OpenAI pricing: <https://developers.openai.com/api/docs/pricing>
- OpenAI web search: <https://developers.openai.com/api/docs/guides/tools-web-search>
