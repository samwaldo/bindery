# TP-16.1 Chat Foundation

Status: implementation branch `codex/tp16-1-chat-foundation`.

## Scope

TP-16.1 activates the existing v3 `threads` and `messages` stores without a DB version bump. It adds the first persistent chat surface and routes all chat replies through the existing engine context path.

## What Changed

- Added a persistent right-edge chat handle and slide-over panel.
- Added topic-scoped chat from Topic pages.
- Added a Home "Ask anything" entry for one-off clean-context threads.
- Added chat service helpers for:
  - one-off threads with `attachedTo: null`
  - topic threads with `attachedTo: { type: 'topic', id }`
  - message persistence
  - recent-thread loading
- Added `generateChatReply()` in `engine.js`.
- Chat calls use `composeContext({ operation: 'chat' })`; the UI does not call Claude directly.
- Chat replies use Sonnet.
- Summary helpers remain dormant; no after-N-message or close-thread trigger yet.
- Recent-message context remains capped.

## Context Rules

Topic chat includes, when present:

- domain summary
- topic summary
- thread summary
- capped recent messages

One-off chat stays clean:

- no topic
- no domain
- `attachedTo: null`
- ready for TP-16.2 promote-to-Unfiled draft

## Explicitly Deferred

- Promote-to-lesson.
- Source-thread lesson linking beyond the existing inert slot.
- All Chats index.
- Forking.
- Conversational New Topic.
- Thread-summary auto-trigger.

## Verification

- `npm test`
- `npm run build`

Manual smoke recommended:

- Home -> Ask anything -> send message -> reload -> same one-off thread appears.
- Topic -> Open chat -> send message -> reload -> same topic thread appears.
- Missing Anthropic key shows Settings link.
- Long assistant text stays on clean paper.
- Existing Generate, Stream + Generate, player, Library, and topic navigation still behave.
