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

TP-16.6 Flow Consolidation is the current build: Library has a real Domains lane, Home separates Browse Domains from Browse Topics, loose lessons can be filed under domains without forcing a topic, and the app now labels those domain-filed loose lessons consistently across Home, Library, and Lesson detail.

Shipped foundations:

- Studio text-to-audio generation and Stream + Generate.
- Library with Inbox/Topics, draft lessons, topic drill-in, import/export, and player integration.
- Universal player with fullscreen source text.
- Voice profiles and previews.
- IndexedDB v3 stores for domains, topics, lessons, threads, messages, and cost logs.
- Claude-based drafting/context engine and OpenAI TTS generation.
- Anthropic/OpenAI curriculum drafting with provider-native web research and quiet source preservation.
- Netlify production deploy from `main`.
- Additive domain `plate` field and plate-owned TP-15.4 surfaces.
- Persistent topic/one-off chat foundation using the existing v3 `threads` and `messages` stores.
- Promote-to-lesson and bidirectional lesson/source-conversation links.
- TP-16.2.1 Studio usability repair, in-button generation progress, and audio-ready chat steering.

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

### TP-16.2.1 - Usability Repair

- Make explicit Studio auto-title re-enabling reliable.
- Put generation progress on the active Generate button.
- Prevent iOS focus zoom without disabling manual pinch zoom.
- Keep chat replies in connected, audio-ready prose.

### TP-16.3 - Curriculum Core

- New Topic proposes an editable ordered syllabus.
- Syllabus slots carry a title, objective/brief, and intended depth.
- Topic view shows the sequence and its progress clearly.
- Build a reviewable lesson script directly from a syllabus slot.
- Render audio deliberately from Lesson detail; Studio is not part of the core path.
- Library All rows show a compact, plate-colored `DOMAIN / TOPIC` filing slug in their metadata; Loose Leaf remains explicit.

### TP-16.4 - Generation Quality + Research

- Select current drafting models by task.
- Allow current web research for syllabi and lesson scripts.
- Show rough per-script model costs and a first local API Usage view.
- Stronger lesson-generation controls and output evaluation.

### TP-16.5 - Home Flow

- Continue Listening ranks pinned topics first, then unique recently played topics.
- Browse Domains stays prominent and links outward to Library.
- New Topic, New Domain, Ask Anything, and Open Studio share one clear start section.
- Continue Building surfaces unfinished topic work at the bottom.
- Library remembers its segment and sort, including a Recently played ordering.

### TP-16.5.1 - Home Flow Polish

- Fix Lesson-detail render persistence by saving clean lesson-shaped records to IndexedDB.
- Give Studio the same bold vermilion press-sheet header treatment as the other primary surfaces.
- Clarify syllabus-vs-lesson model cost labels and add a rough web-research cost note.
- Rename the visible one-off/catch-all destination to Loose Leaf while keeping the underlying data shape unchanged.

### TP-16.5.2 - Surface + Voice Polish

- Rebind top-level surfaces to Home vermilion, Studio cyan, Library yellow, and More magenta.
- Add a colored Home hero band.
- Replace the harsh waveform visual with a dynamic left-to-right progress fill.
- Simplify Lesson-detail render controls so the large Render action is not duplicated.
- Seed Sloane and Sterling as pinned default voice profiles and refresh the preview text.

### TP-16.5.3 - Entry Flow Polish

- Make Home start with a Keep Listening section of playable recent lessons.
- Use the seeded prompt lesson as the new-setup fallback when no playable audio exists yet.
- Simplify Home, Library, and More hero bars into compact headers; Studio keeps New Session.
- Move CMYK/registration marks into the page background instead of inside primary controls.
- Add one-off lesson continuation actions: build a syllabus from this lesson, or reopen the source conversation.
- Add Create new topic from this inside the Move to dialog.

### TP-16.5.4 - Domain Browsing + Install Polish

- Add a Domains segment to Library and allow Library domain drill-in.
- Split Home browsing into recent Domains and recent Topics shelves.
- Let loose lessons file under a domain while remaining outside any topic.
- Rework Lesson Move to destinations around Loose Leaf, Domains, and Specific Topics.
- Keep Studio's New Session action aligned on mobile and normalize pinned voice-chip color.
- Add Bindery favicon, Apple touch icon, and web app manifest assets.

### TP-16.6 - Flow Consolidation

- Clarify domain-filed loose lessons across Home, Library All, and Lesson detail.
- Route the Lesson back button for domain-filed loose lessons to that Domain view instead of generic Library.
- Refresh seeded example language from the old Unfiled wording to Loose Leaf / Domain filing.
- Keep the pass additive and polish-only: no DB bump, no persisted key changes.

Deferred beyond this sequence:

- All Chats index.
- Conversation forking.
- General conversational discovery as a primary interface.

### TP-17 - Polish

- Expand the local API Usage view into a fuller cost dashboard.
- Refine Home ranking and empty states after real use.
- Default landing setting.
- Rough-edge cleanup from TP-15/16.

### TP-18 - Cloud

Move from local-only, bring-your-own-key, single-browser storage toward a hosted backend. Cloud should wait until the product shape is proven.

## Open Product Questions

- Sharing unit: MP3, MP3 plus transcript, recreatable settings, or whole curriculum.
- Pricing: bring-your-own-key, hosted generation subscription, or both.
- Sync: backend and auth, local-first CRDT, or encrypted sync.
- Whether conversation forking is useful enough to build at all.
- Default voice behavior: default profile vs last-used vs explicit per-flow defaults.

## Recent Decisions

- TP-14 migration was separated from feature work to isolate mechanical risk.
- Framework is plain Svelte + Vite, not SvelteKit.
- Infrastructure name is Bindery now; visible brand changes with TP-15/16 UI.
- Chat lives at topic level plus a one-off lane; not at lesson level.
- Chat access is a persistent slide-over, not a top-level nav item.
- If forking returns, it remains capped at depth 1.
- Inbox folds into Library as an unfiled filter in the new IA.
