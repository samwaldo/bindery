# Data Schema

This document describes the app's local data contracts as of TP-16.6.

## Storage Authorities

- IndexedDB database: `platen`
- Current IndexedDB version: `3`
- localStorage keys keep the `platen_*` prefix for compatibility.
- API keys are stored locally in this browser only:
  - OpenAI: `platen_apikey`
  - Anthropic: `platen_anthropic_key`
- Home/Library UI preferences:
  - `platen_home_pinned_topics`: up to four topic ids pinned to Continue Listening
  - `platen_library_segment`: last Library segment
  - `platen_library_sort`: last Library lesson ordering
- Voice defaults:
  - `platen_default_voice_profiles_seeded`: one-time marker for seeding Sloane and Sterling into `platen_voice_profiles`

Do not rename persisted keys or bump the DB version without a migration plan.

## Current IndexedDB Stores

### `domains`

Purpose: active top-level learning containers with shared memory.

Current fields:

- `id`: string UUID
- `name`: string
- `plate`: `cyan`, `magenta`, or `yellow`
- `seedPrompt`: initial user prompt or empty string
- `folder`: optional string
- `purposeText`: optional string
- `summary`: string or null
- `memory`: string or null
- `archivedAt`, `deletedAt`: optional timestamps
- `createdAt`, `updatedAt`: ISO timestamps

Indexes: `name`, `folder`, `updatedAt`, `archivedAt`, `deletedAt`.

### `topics`

Purpose: ordered lesson containers, optionally inside domains.

Current fields:

- `id`: string UUID
- `name`: string
- `domainId`: string or null
- `syllabus`: object or null. TP-16.4 shape:
  - `description`: course purpose
  - `depth`: `overview`, `standard`, or `deep`
  - `targetMinutes`: intended listening length per lesson
  - `syllabusModel`, `lessonModel`: Anthropic or OpenAI model ids used for curriculum drafting
  - `researchEnabled`: boolean; allows provider-native web research
  - `sources`: deduplicated `{ url, title }` records used for the syllabus
  - `slots`: ordered objects with `id`, `title`, `brief`, `position`, and `lessonId`
- `summary`: string or null
- `archivedAt`, `deletedAt`: optional timestamps
- `createdAt`, `updatedAt`: ISO timestamps

Indexes: `domainId`, `name`, `updatedAt`, `archivedAt`, `deletedAt`.

### `lessons`

Purpose: first-class lesson records with source text and optional generated audio.

Current fields:

- `id`: string UUID
- `title`: string
- `text`: string. This is the current source text field. Do not use old `sourceText` in new code.
- `status`: `draft` or `published`
- `topicId`: string or null
- `domainId`: string or null. Topic lessons mirror their topic's domain; loose lessons may be null for global Loose Leaf or set when filed directly under a domain.
- `sourceThreadId`: string or null. Present for TP-16 source conversations; null in TP-15.
- `syllabusSlotId`: string or null. Links a generated lesson script back to its syllabus slot.
- `draftModel`: Claude model id used to write the lesson, or null
- `researchSources`: deduplicated `{ url, title }` records used to write the lesson
- `position`: number or null
- `previousLessonIds`: array
- `audioBlob`: Blob or null
- `voice`, `model`, `speed`, `instructions`: generation settings or null
- `durationSeconds`, `generationSeconds`, `fileSizeBytes`: generation metadata or null
- `audioRenderedAt`: ISO timestamp or null
- `audioIsStale`: boolean
- `lastPlayedAt`: ISO timestamp or null
- `generatedSummary`: string or null
- `starred`: boolean
- `archivedAt`, `deletedAt`: optional timestamps
- `createdAt`, `updatedAt`: ISO timestamps

Indexes: `domainId`, `topicId`, `sourceThreadId`, `position`, `createdAt`, `lastPlayedAt`, `status`, `archivedAt`, `deletedAt`.

### `threads`

Purpose: persistent conversations for TP-16.

Current/planned fields:

- `id`: string UUID
- `name`: optional string
- `attachedTo`: object such as `{ type: 'topic', id: string }`
- `parentThreadId`: string or null
- `contributesToParent`: boolean, planned
- `summary`: string or null
- `contextMode`: `universal`, `clean`, `topic`, or `domain`, planned
- `lastMessageAt`: ISO timestamp or null
- `archivedAt`, `deletedAt`: optional timestamps
- `createdAt`, `updatedAt`: ISO timestamps

Indexes: `parentThreadId`, `lastMessageAt`, `archivedAt`, `deletedAt`.

Note: a compound `attachedTo` index is still deferred.

### `messages`

Purpose: individual chat messages for TP-16.

Current/planned fields:

- `id`: string UUID
- `threadId`: string
- `role`: `user`, `assistant`, or `system`
- `content`: string
- `generatedLessonId`: lesson id or null, planned
- `forkedThreadId`: thread id or null, planned
- `createdAt`: ISO timestamp

Indexes: `threadId`.

### `costLog`

Purpose: record billable API calls for future cost dashboard.

Current fields:

- `id`: string UUID
- `timestamp`: ISO timestamp
- `operation`: string such as `lesson_text`, `lesson_audio`, `lesson_summary`, `summary_thread`, `summary_topic`, `summary_domain`, `chat`, `title`, `syllabus`
- `provider`: `anthropic` or `openai`
- `model`: string
- `inputTokens`, `outputTokens`, `charsGenerated`: numbers or null
- `webSearchRequests`: number
- `estimatedCost`: number
- `lessonId`, `threadId`, `topicId`, `domainId`: ids or null

Indexes: `timestamp`, `operation`, `domainId`, `topicId`.

## Import / Export Contract

Exports are backup zips:

- `manifest.json` is the source of truth.
- Audio files live under `audio/`.
- `manifest.items[].audioFile` points to the audio path.
- Newer exports use readable audio filenames plus a short id for uniqueness.
- Imports must continue to support older UUID-only filenames.
- Current import intentionally lands lessons in Loose Leaf and does not restore topic structure.

## Migration Notes

- TP-14 did not bump DB version.
- TP-15.2 bumps v2 to v3 additively:
  - creates/activates the `domains` store
  - creates one default domain, `General` (`default_domain_general`)
  - assigns existing topics to `General`
  - adds `domainId` and `sourceThreadId` to lessons
  - leaves unfiled lessons unfiled
  - deletes nothing and keeps DB name `platen`
- The code already uses UUID lesson ids, not TP-11 autoincrement numeric ids.
- TP-15.3 (content surfaces) is UI-only: no schema change and no DB-version bump (stays v3). New Topic stores its optional description under `topic.syllabus.description`, an already-defined field the context engine reads.
- TP-16.3 expands the existing unindexed `topic.syllabus` object and adds unindexed `lesson.syllabusSlotId`. IndexedDB remains v3.
- TP-16.4 adds unindexed curriculum model/research fields and richer cost-log records. IndexedDB remains v3.
- TP-16.5 adds only localStorage-backed Home/Library preferences. IndexedDB remains v3.
- TP-16.5.1 renames the visible one-off destination to Loose Leaf but keeps lessons with no topic stored as `topicId: null`. IndexedDB remains v3.
- TP-16.5.3 adds Home entry-flow and Lesson continuation UI only. IndexedDB remains v3.
- TP-16.5.4 uses the existing lesson `domainId` field for domain-filed loose lessons (`topicId: null`) and adds install icons/manifest. IndexedDB remains v3.
- TP-16.6 clarifies the UI and seeded copy around domain-filed loose lessons. IndexedDB remains v3.
- TP-15.4 adds an optional `plate` field to domains and back-fills missing values at runtime. No index or DB-version bump is required.
- Future cloud/sync work may require soft-delete policy and stronger migration tooling.
