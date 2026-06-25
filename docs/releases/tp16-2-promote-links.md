# TP-16.2 Promote + Source Links

## Scope
- Added Promote on assistant chat messages as the primary capture action.
- Promote creates a draft lesson only: no audio render, no auto-play, no hidden publish step.
- Topic chats promote into the current topic with the next lesson position and derived domain.
- One-off chats promote into Unfiled with topic/domain/position left null.

## Linkage
- Promoted messages now store `generatedLessonId` and switch from Promote to a `→ lesson` jump.
- Promoted lessons store `sourceThreadId`.
- Lesson detail activates the existing source-conversation slot and opens the exact source thread in the slide-over.

## Title Behavior
- Promotion tries one Haiku title call when an Anthropic key is available and logs it as `costLog.operation = "title"`.
- If the key is missing, offline, or the title call fails, promotion uses a deterministic fallback from the assistant content so capture never blocks.

## Verification
- `npm test`
- `npm run build`

## Deferred
- All Chats index remains TP-16.3.
- Forking remains TP-16.4.
- Conversational New Topic remains TP-16.5.
