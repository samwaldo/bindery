# Platen / Bindery Roadmap

Platen Magnetics is the company. The app is becoming Bindery. The repository and infrastructure are already named `bindery`; the visible product brand changes with the new UI.

## Long Arc

The app began as a local-first text-to-MP3 workshop. It is becoming a curriculum-first learning engine:

- Domains: bounded areas of inquiry with shared memory.
- Topics: long-running learning threads inside a domain.
- Lessons: generated text plus audio for listening away from the screen.
- Conversation: chat with the model, promote good answers into lessons, render them to audio.
- Forking: pursue a tangent without derailing the main thread.
- Agentic generation: describe a topic, draft a syllabus, and fill it with lessons.

The design direction stays tactile, durable, and intentional: permanence over disposability.

## Current State

TP-16.1 is the current build target. The app is now a Svelte + Vite Bindery surface with the Domain -> Topic -> Lesson structure, the Defaced Grid skin, and the first persistent chat foundation in place. TP-16.2 is the next product slice: promote-to-lesson and source links.

Shipped foundations:

- Studio text-to-audio generation and Stream + Generate.
- Library with Inbox/Topics, draft lessons, topic drill-in, import/export, and player integration.
- Universal player with fullscreen source text.
- Voice profiles and previews.
- IndexedDB v3 stores for domains, topics, lessons, threads, messages, and cost logs.
- Claude-based drafting/context engine and OpenAI TTS generation.
- Netlify production deploy from `main`.
- Additive domain `plate` field and plate-owned TP-15.4 surfaces.
- Persistent topic/one-off chat foundation using the existing v3 `threads` and `messages` stores.
- Lesson detail source-conversation slot is present but inert until TP-16.2.

## Near-Term Sequence

### TP-15 - Structure

Make the app organized around learning:

- Domain/topic hierarchy.
- New navigation and information architecture.
- Conversational New Topic flow.
- Low-friction New Domain flow.
- Lesson detail surface.
- Library/Inbox rework.
- Bindery visual language begins landing with new surfaces.

Status: shipped through TP-15.4.

### TP-16 - Chat Surface

Fill the structure with conversation:

- Persistent slide-over chat.
- Topic-level and one-off threads.
- Depth-1 forking.
- Promote assistant messages to lessons.
- All-chats index.
- Summary updates and context composition through domain/topic/thread memory.

### TP-17 - Polish

- Cost dashboard using existing `costLog`.
- Modular Home.
- Default landing setting.
- Rough-edge cleanup from TP-15/16.

### TP-18 - Cloud

Move from local-only, bring-your-own-key, single-browser storage toward a hosted backend. Cloud should wait until the product shape is proven.

## Open Product Questions

- Sharing unit: MP3, MP3 plus transcript, recreatable settings, or whole curriculum.
- Pricing: bring-your-own-key, hosted generation subscription, or both.
- Sync: backend and auth, local-first CRDT, or encrypted sync.
- Fork depth: ship depth 1 first, revisit only if it feels too tight.
- Default voice behavior: default profile vs last-used vs explicit per-flow defaults.

## Recent Decisions

- TP-14 migration was separated from feature work to isolate mechanical risk.
- Framework is plain Svelte + Vite, not SvelteKit.
- Infrastructure name is Bindery now; visible brand changes with TP-15/16 UI.
- Chat lives at topic level plus a one-off lane; not at lesson level.
- Chat access is a persistent slide-over, not a top-level nav item.
- Forking is capped at depth 1 for the first version.
- Inbox folds into Library as an unfiled filter in the new IA.
