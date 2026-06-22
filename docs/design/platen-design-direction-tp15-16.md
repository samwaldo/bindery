# Platen Learning-Engine — Design Direction (TP-15 / TP-16)

*The reference that banks the design work done across the wireframing sessions. Read alongside the wireframes (`platen-wireframe-c-navigation.html`, `platen-wireframe-d-full.html`) and `platen-data-schema.md`. This feeds TP-15 (where the learning engine gets built) and TP-16 (polish + cost). It is NOT needed for TP-14, which is the framework migration and ports the current app's behavior unchanged.*

---

## Where this fits

- **TP-14 — migration.** Port the single-file app to a framework + build pipeline, identical behavior, no new features. Sets up the clean foundation. (Does not depend on this doc.)
- **TP-15 — the learning engine.** Build the surfaces and flows described here, on the migrated foundation.
- **TP-16 — polish + cost dashboard + modular home.**

---

## 1. Information architecture

**Tiers (deliberate):**
- **Home — tier 1.** The learning hub: the domain launcher.
- **Studio & Library — tier 2.** Proud, first-class, but below Home. Studio stays a complete TTS tool in its own right (some people will use Platen primarily for it).
- **Voices, Settings, All Chats, Cost — tucked** in a "More" menu.

**Persistent navigation:** a bottom bar — **Home · Studio · Library · More**. The whole Domain → Topic → Lesson hierarchy lives under Home.

**Default-landing setting:** the user can choose which tier-1/2 page opens by default (Home, Studio, or Library) — someone who mostly listens might default to Library.

**Modular Home (later, TP-16+):** make Home's contents configurable rather than fixed. Noted, not now.

**Drill path:** Home → Domain → Topic → lessons; tapping a lesson opens a **lesson detail** view.

---

## 2. The core loop

**Converse → promote a good answer to a lesson → render it to audio → listen.**

This is the inversion that makes Platen a learning engine rather than a TTS tool with an AI helper bolted on: generation is the natural *output of a conversation*, and promoting is the deliberate capture step. Studio (paste-text → speech) remains as the parallel manual lane for "I already have text I want spoken."

---

## 3. Chat model

**Two lanes, and only two:**
- **Topic-scoped chat** — threaded, persistent, carries full context (topic + domain shared memory + the thread's own rolling summary).
- **One-off chat** — from Home's "ask anything," clean context, no topic. Lands as an unfiled lesson.

No domain-level chat and no per-lesson chat. Cross-topic awareness is carried by the *domain shared memory*, not by a separate domain chat surface.

**Chat access — the persistent slide-over sidebar (the intended model for TP-15):**
- A visible edge handle (PiP-style) on the right, openable by tap or swipe, in a partial-peek or full state.
- **Context-aware contents:** inside a Topic it shows that topic's threads; anywhere else it shows All Chats.
- This *replaces* the topic-view bottom dock and makes chat reachable from everywhere without a bottom-nav slot — the "special promotion" its centrality warrants.
- The exact gesture feel and peek-vs-full states are to be prototyped live in TP-15; static wireframes can't convey swipe. (Wireframe-d still shows the old dock as a stand-in.)

**Threads:** persistent, nameable, per-topic. Entering chat from a topic opens the **thread list** (New thread prominent at top, recent first, sortable) — never a blind hop into an arbitrary thread.

---

## 4. Forking

- **Depth 1 only.** Forks branch off the main thread; you cannot fork a fork. This kills the "fork a hundred times" maze and keeps the chat tree exactly two levels (threads + their forks). If a tangent-within-a-tangent appears, the move is to *capture* it (promote to a lesson), not nest. (Loosening to depth 2 is trivial if depth 1 ever feels tight; ship at 1.)
- A fork **carries the parent's context** up to the branch point.
- **Return options** (the `contributesToParent` flag as a human moment):
  - *Fold a summary back* — a one-line takeaway returns to the parent thread; the fork stays available. (`contributesToParent = true`)
  - *Keep separate* — a clean perma-fork that becomes its own thread; nothing folds back. (`contributesToParent = false`)
- A fork's exit/payoff is usually **promote-to-lesson**.

---

## 5. Promote to lesson

- A message → a **draft lesson**: editable title, lands in the topic at the next position, status `draft`. Audio is rendered as a **separate deliberate step** (never auto-rendered).
- **Promote-to-topic** is a future, rarer secondary action — for when a fork has outgrown a single lesson and deserves its own topic (pairs naturally with the perma-fork: "this branch became its own thing — make it a topic"). Default is promote-to-lesson.

---

## 6. Lessons

- **Lesson detail view:** the full text, a player (or a render button if still a draft), edit, generation metadata, and a **link back to the source conversation**.
- Draft vs. generated (published) states, as today.

---

## 7. Library & Inbox

- **Library = all audio.** **Inbox is folded in** as the "Unfiled" filter — not a separate destination. Filters: All / Unfiled / By topic / Unplayed.
- A one-off generation lands here, tagged Unfiled, until (optionally) filed into a topic.

---

## 8. All Chats index

- Lives in **More**. The de-tangler for the whole chat surface.
- Forks nested under their parents; **jump-to-lesson** from any conversation.
- **Sorting:** Recent (date desc) by default; also by topic, oldest, most-lessons. Same sort on the topic thread list.

---

## 9. Creation flows

- **New Topic → conversational.** Describe what you want to learn → Claude proposes a syllabus → confirm/refine → topic created with lesson slots (ungenerated), which you then fill.
- **New Domain → a deliberately low-friction prompt, not a brief.** Name + a single casual question ("What are you getting into?"). Critically, the domain's shared memory is *not* built here — it grows from actual conversations over time — so this input is a low-stakes **seed, not a specification**. The feel must read as "prompting the AI," never "define your domain's scope or everything downstream will be poor." A one-line throwaway answer should be completely fine; ideally a domain can be created with just a name, the purpose filling itself in from the first few chats. The *feel* of this input is itself a design requirement, not a detail.

---

## 10. Capture family (roadmap)

Platen has a coherent family of "capture something valuable out of the flow" actions:
- **Promote** a message → a lesson (TP-15).
- **Highlight** a span (yours or the model's) → a note (roadmap, TP-16+). Would populate a notes surface, likely attached to the lesson or thread it came from. For now, assume a separate notes app alongside.

---

## 11. Cross-cutting architecture requirements

- **State persistence / "remembers its place" (first-class).** Mobile browsers unload the page on app-switch under memory pressure; the app must persist navigation + key UI state (current screen, current domain/topic/thread, scroll position, unsaved draft text) and restore on resume so the user is never dumped back to a cold home screen. Bake into the migration's architecture from the start.
- **Offline / IndexedDB / PWA** posture continues.

---

## 12. Schema notes for TP-15

- Add **`sourceThreadId`** (and optionally `sourceMessageId`) on the lesson record — the chat → lesson back-link that powers "see the conversation this came from." (Forward link `generatedLessonId` already exists on messages.)
- Existing fields this design relies on: `parentThreadId`, `contributesToParent`, `lastSummarizedAt` (threads); `generatedLessonId`, `forkedThreadId` (messages); `domainId`, `purposeText` (domains); `position`, `status`, `generatedSummary`, `topicId` (lessons).
- **Carry-over fix from the TP-13 review:** thread the topic's `domainId` through `composeContext` for lesson generation (currently not passed, so domain context wouldn't inject once domains exist).

---

## 13. Open questions / WIP

- **Chat-sidebar gesture + states** — prototype the feel live in TP-15.
- **Fork depth** — ship at 1; revisit only if it feels cramped.
- **Cost dashboard** — TP-16 (data already accumulating in `costLog`).
- **Modular Home** — TP-16+.
- **Notes / highlights** — roadmap.
- **Default-landing setting** — small, fits whenever convenient.

---

## 14. Guiding principles carried forward

- **Lessons are the product; chat is the workflow.** Surfaces should each have one clear job (the antidote to the Studio-state messiness seen in TP-13).
- **Light prompts, trust the model; outcome-oriented summaries** (from the context-engine design) — unchanged.
- **A feature you find compelling but not essential (forking) should cost nothing when unused** — hence depth-1 and slim, out-of-the-way fork indicators.
- **Plumbing-first, slow and calculated** — the sequencing principle that put the migration before the features.
