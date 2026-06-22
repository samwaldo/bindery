# Data Schema

This document describes the app's local data contracts as of TP-14 hardening and the planned learning-engine shape.

## Storage Authorities

- IndexedDB database: `platen`
- Current IndexedDB version: `2`
- localStorage keys keep the `platen_*` prefix for compatibility.
- API keys are stored locally in this browser only:
  - OpenAI: `platen_apikey`
  - Anthropic: `platen_anthropic_key`

Do not rename persisted keys or bump the DB version without a migration plan.

## Current IndexedDB Stores

### `domains`

Purpose: future domain containers with shared memory.

Current fields used/planned:

- `id`: string UUID
- `name`: string
- `folder`: optional string
- `purposeText`: optional string
- `summary`: optional string
- `archivedAt`, `deletedAt`: optional timestamps
- `createdAt`, `updatedAt`: ISO timestamps

Indexes: `name`, `folder`, `updatedAt`, `archivedAt`, `deletedAt`.

### `topics`

Purpose: ordered lesson containers, optionally inside domains.

Current fields:

- `id`: string UUID
- `name`: string
- `domainId`: string or null
- `syllabus`: object or null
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

Indexes: `topicId`, `position`, `createdAt`, `lastPlayedAt`, `status`, `archivedAt`, `deletedAt`.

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
- `operation`: string such as `lesson_text`, `lesson_audio`, `lesson_summary`, `summary_thread`, `summary_topic`, `summary_domain`
- `model`: string
- `inputTokens`, `outputTokens`, `charsGenerated`: numbers or null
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
- Current import intentionally lands lessons in Inbox and does not restore topic structure.

## Migration Notes

- TP-14 did not bump DB version.
- The code already uses UUID lesson ids, not TP-11 autoincrement numeric ids.
- Future cloud/sync work may require soft-delete policy and stronger migration tooling.
