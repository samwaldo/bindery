# Bindery — TP-16 Build Spec

> **Sequencing update, 2026-07-05:** TP-16.1 and TP-16.2 shipped. Product testing moved
> All Chats, forking, and general conversational discovery out of the near-term
> sequence. The numbered TP-16.3–16.5 sections below are retained as historical
> design context but are superseded by `docs/roadmap.md`. TP-16.3 is now the
> curriculum-core syllabus -> reviewed script -> deliberate audio flow.
## Chat Surface + Promote-To-Lesson

---

## 0. What this is

TP-16 turns the TP-15 structure into the first real conversation loop:

**Converse -> promote a useful assistant answer to a draft lesson -> render it later -> listen.**

TP-16 should be built in small PRs. The goal is not to ship every future chat idea at once. The goal is to make chat persistent, useful, connected to Topics, and able to produce Lessons without disturbing the generation/player/library work that is already stable.

Source docs:

- `docs/roadmap.md`
- `docs/data-schema.md`
- `docs/design/platen-design-direction-tp15-16.md`
- `docs/releases/tp15-4-plate-ownership.md`

Non-negotiables:

- Preserve IndexedDB name `platen`.
- Preserve all `platen_*` localStorage keys.
- No cloud/backend/auth work.
- No player or generation re-architecture.
- Chat is not a top-level nav tab. It lives as a contextual surface plus an All Chats index under More.
- Chat lives in two lanes only: topic-scoped threads and one-off clean-context threads.
- No domain-level chat and no per-lesson chat.
- Forking is depth 1 only, and is not part of the first TP-16 slice unless explicitly pulled in later.
- Promoted lessons are drafts. Audio rendering remains a deliberate later step.

---

## 1. Current starting point

Already shipped in TP-15:

- Home / Studio / Library / More IA.
- Domain -> Topic -> Lesson hierarchy.
- Domain `plate` field and plate-owned surfaces.
- Lesson detail includes an inert "Source conversation" slot.
- `lessons.sourceThreadId` exists and defaults to `null`.
- IndexedDB v3 already has `threads` and `messages` stores.
- `engine.composeContext({ operation: 'chat' })` exists and already composes domain/topic/thread context.
- Dormant summary helpers exist:
  - `generateThreadSummary(threadId)`
  - `generateTopicSummary(topicId)`
  - `generateDomainSummary(domainId)`

Important consequence: TP-16 is mostly activation and UI. It should not need a DB version bump for the first slices.

---

## 2. Product decisions

### Chat lanes

1. **Topic-scoped chat**
   - Entered from a Topic view.
   - Threads attach to `{ type: 'topic', id: topicId }`.
   - Context includes topic summary, domain memory, thread summary, and recent messages.
   - Promoted assistant messages land as draft lessons inside that topic at the next position.

2. **One-off chat**
   - Entered from Home or All Chats.
   - Threads attach to `{ type: 'oneoff', id: null }` or use `attachedTo: null`.
   - Clean context.
   - Promoted assistant messages land as Unfiled draft lessons.

No domain-scoped chat. Domain memory is context, not a separate conversation room.

### Chat entry

Use a persistent contextual chat affordance, not a new nav tab. This access pattern is a design requirement, not an interchangeable implementation detail.

First shippable version:

- A fixed edge button/handle on the right side of the app.
- Opens a slide-over panel.
- In a Topic view, the panel starts with that Topic's thread list.
- Outside a Topic, the panel starts with All Chats / recent one-off and topic threads.
- The first version may be tap-open / tap-close only, but it should be shaped so later peek, partial/full, and swipe states can land without replacing the component.

Do not overbuild gestures in the first pass. Tap-open / close is enough. Swipe and peek states can polish later.

### Thread list first

Entering chat from a topic should show a thread list, not dump the user into a random existing thread.

Topic thread list:

- Header: topic name + domain crumb.
- `+ New thread` button.
- Recent threads first.
- Each row shows name, message count, last activity, and generated lesson count if any.

### Promote-to-lesson

Promoting an assistant message creates a draft lesson:

- `title`: AI-suggested short title or a deterministic fallback from message content.
- `text`: assistant message content.
- `status`: `draft`.
- `topicId`: current topic for topic-scoped threads, otherwise `null`.
- `domainId`: current topic's domain for topic-scoped threads, otherwise `null`.
- `sourceThreadId`: current thread id.
- `position`: next topic position for topic-scoped threads, otherwise `null`.
- No audio generation on promote.

After promote:

- The message stores `generatedLessonId`.
- The chat UI shows a jump link to the lesson.
- The lesson detail source slot links back to the source conversation.

---

## 3. Data notes

No DB version bump for TP-16.1 unless implementation discovers a hard requirement.

Thread record shape to use:

```js
{
  id,
  name,
  attachedTo,          // { type: 'topic', id } or null for one-off
  parentThreadId,      // null in TP-16.1
  contributesToParent, // null/undefined in TP-16.1
  summary,
  contextMode,         // 'universal' by default
  lastMessageAt,
  lastSummarizedAt,
  archivedAt,
  deletedAt,
  createdAt,
  updatedAt
}
```

Message record shape to use:

```js
{
  id,
  threadId,
  role,                // 'user' | 'assistant' | 'system'
  content,
  generatedLessonId,
  forkedThreadId,      // null in TP-16.1
  createdAt
}
```

Add factory/helper functions if useful:

- `makeThread(fields)`
- `makeMessage(fields)`
- `dbGetThreadsForTopic(topicId)`
- `dbGetMessagesForThread(threadId)`
- `dbPutThread(thread)`
- `dbPutMessage(message)`

Keep these as plain helper additions over existing stores.

---

## 4. Phasing

### TP-16.1 — Chat foundation

Build the smallest useful persistent chat loop.

Scope:

- Add chat store/helpers for threads and messages.
- Add a contextual chat handle and slide-over shell.
- Add topic-scoped thread list.
- Add open/new thread.
- Add message composer.
- On send:
  - persist user message
  - call Claude via `composeContext({ operation: 'chat' })`
  - pass the real `topicId`, derived `domainId`, and `threadId` into context composition for topic-scoped threads
  - persist assistant response
  - update thread name/lastMessageAt
  - log cost through existing Claude cost path
- Add loading/error states.
- Add empty states.
- Add tests for thread/message helpers and chat context composition.

The hard part of TP-16.1 is the memory plumbing, not the panel chrome. The UI may be simple, but it must exercise the real context route: topic summary, domain memory, thread summary, and recent messages where available. If summaries remain dormant in TP-16.1, the data shape and call path still need to preserve them so later summary triggers can slot in without a rewrite.

Deferrals:

- Promote-to-lesson.
- Forking.
- All Chats index polish.
- Conversational New Topic.
- Summary auto-updates.

Verification:

- Topic view -> open chat -> create thread -> send message -> assistant reply persists.
- Reload app -> same thread/messages still visible.
- Missing Anthropic key gives a clear Settings link.
- Existing Studio generation, Library, Lesson detail, player, and Settings still work.
- `npm test`
- `npm run build`

### TP-16.2 — Promote-to-lesson + source links

Scope:

- Add promote action on assistant messages.
- Create draft lesson from assistant content.
- Link message -> lesson through `generatedLessonId`.
- Link lesson -> source thread through `sourceThreadId`.
- Activate Lesson detail's existing inert source conversation slot; do not rebuild it as a separate pattern.
- Add jump-to-lesson and jump-back-to-thread behavior.
- Add tests for promote helper shape.

Verification:

- Topic thread assistant answer promotes to a draft lesson in that topic.
- One-off thread assistant answer promotes to Unfiled.
- Draft lesson can render audio using existing Lesson detail render flow.
- Source conversation link opens the thread.
- No auto-render on promote.

### TP-16.3 — All Chats index

Scope:

- Add All Chats under More.
- List topic and one-off threads.
- Recent-first sorting.
- Show topic/domain crumbs.
- Show generated lesson count / jump links.
- Keep fork display deferred unless TP-16.4 is approved.

Verification:

- More -> All Chats lists recent threads.
- Topic thread opens from the index.
- One-off thread opens from the index.

### TP-16.4 — Forking, only if still wanted

Scope:

- Depth-1 fork creation from a message.
- Fork carries parent context up to branch point.
- No fork-of-a-fork. If a tangent appears inside a fork, capture it by promoting to a lesson instead of nesting another fork.
- Return options: fold summary back or keep separate.
- `parentThreadId`, `forkedThreadId`, and `contributesToParent` become active.

Deferral is acceptable. Do not let fork complexity block TP-16.1/16.2.

### TP-16.5 — Conversational New Topic

Scope:

- Replace the current simple New Topic modal with a conversational syllabus flow.
- User describes what they want to learn.
- Claude proposes topic name, description, and lesson-slot outline.
- User confirms/refines.
- Topic is created with syllabus data and optional draft lesson slots if approved.

This can move earlier only if Sam explicitly chooses topic creation over chat/promote as the first TP-16 value.

---

## 5. UI contract

Use the TP-15.4 Defaced Grid skin.

Chat panel:

- Right-side fixed handle, visible across app surfaces.
- Slide-over panel on top of current screen.
- Tap open / close is sufficient for TP-16.1, but the component should be structurally ready for PiP-style peek, partial/full, and swipe later.
- Contoured boxes, plate accents from current context.
- Topic chat inherits the topic/domain plate.
- One-off / All Chats can use neutral or vermilion accent sparingly.
- Composer stays dense and calm.
- Assistant messages should be readable on clean paper.

Hard readability rule:

- Long assistant responses and promoted lesson bodies must remain on clean paper.
- Colour owns chrome, headers, handles, rows, and affordances.

Mobile:

- Panel should take most of the viewport width.
- Bottom nav and player must remain usable / not permanently hidden.
- Composer must not be clipped by the keyboard where feasible.

---

## 6. Context and model behavior

Use existing `composeContext({ operation: 'chat' })`.

Expected context:

- Topic thread:
  - topic summary if present
  - domain memory if present
  - thread summary if present
  - recent messages
- One-off:
  - clean context
  - recent messages in that thread

Do not invent a separate prompt system unless the existing engine proves insufficient.

Implementation rule: do not bypass `composeContext` with an ad hoc Claude call from the UI. TP-16 is where the domain/topic/thread memory path becomes real, so the first chat call must go through the engine even if summaries are still sparse.

Cost:

- Log chat calls with operation `chat`.
- Use existing Claude model/cost helpers.

Summaries:

- TP-16.1 may leave summaries manual/dormant.
- Do not auto-summarize every message turn in the first slice unless performance/cost is explicitly accepted.
- A reasonable later trigger: summarize after N messages or when closing a thread.
- Topic/domain summary generation should remain callable and compatible with the records produced by TP-16.1.

---

## 7. Testing checklist

Automated:

- Thread factory defaults.
- Message factory defaults.
- Thread/message CRUD helpers.
- Topic-scoped `composeContext` includes topic/domain/thread context.
- One-off `composeContext` stays clean.
- Promote helper creates the right draft lesson shape when TP-16.2 lands.

Manual:

- Open topic chat from Topic view.
- Create thread and send a message.
- Reload and return to the same thread.
- Missing Anthropic key path.
- Promote assistant answer to draft lesson.
- Render promoted draft with existing render flow.
- Open lesson source conversation link.
- All Chats index once built.
- Mobile slide-over usability.
- Regression: Studio Generate, Stream + Generate, Library, Lesson detail, player, Settings.

---

## 8. Explicitly out of scope for TP-16.1

- Cloud sync.
- User accounts.
- Multiple devices.
- Hosted key management.
- Audio auto-render on promote.
- Forking.
- Cost dashboard.
- Modular Home.
- Notes/highlights.
- A new IndexedDB version unless a concrete index requirement appears.

---

## 9. Open decisions for Sam

Before coding TP-16.1, confirm:

1. Should TP-16 start with **topic-scoped chat foundation** or **conversational New Topic**?
   - Recommendation: topic-scoped chat foundation first, because promote-to-lesson is the core loop.
2. For one-off threads, should `attachedTo` be `null` or `{ type: 'oneoff', id: null }`?
   - Recommendation: `null` for simpler filtering unless the UI benefits from an explicit lane marker.
3. Should assistant replies use Sonnet by default?
   - Recommendation: yes; Haiku remains for summaries.
4. Should thread summaries auto-run in TP-16.1?
   - Recommendation: no. Keep summaries dormant until the chat loop works and cost feels predictable.
