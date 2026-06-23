# TP-15 Phase 3: Content Surfaces

Branch: `codex/tp15-content-surfaces`

## Scope

Phase 3 builds the real content surfaces in the Bindery "Defaced Grid" skin, on the
schema and IA shell from Phase 2. It follows the real IA — `Home · Studio · Library · More`
with a `Domain → Topic → Lesson` hierarchy — not the old mockup navigation. No schema
change, no DB bump, no chat/TP-16 work, and the player is reused, not re-architected.

## Information architecture

The `Domain → Topic → Lesson` hierarchy now lives under **Home**; **Library** is the
cross-cutting browser. Hash routes:

- `#home` — domain launcher
- `#home/domain/{id}` — Domain view
- `#home/topic/{id}` / `#library/topic/{id}` — Topic view
- `#home/lesson/{id}` / `#library/lesson/{id}` — Lesson detail
- `#library` — All / Unfiled / Topics browse
- Legacy `#voices`, `#settings`, `#more/*`, and `#library/domain/{id}` still resolve
  (domain links route to the Home tab).

## Included

- **Domain view** (cyan): back-to-Home header with a spot-stamp, the domain seed line,
  domain-level stats (topics · lessons · played · audio length), a topics grid with
  per-topic stats, and `+ New topic`.
- **Topic view** (magenta): header with delete-topic, optional syllabus blurb, topic stats,
  position-ordered lesson rows, and an `+ Add lesson` path into Studio (unchanged
  `pendingSaveToTopic` flow).
- **Lesson detail** (magenta in a topic / yellow when unfiled): full text in Newsreader,
  edit title + edit text (editing a rendered lesson marks audio `stale`), play for published
  lessons, render/re-render audio (engine actions are vermilion), generation metadata,
  move/send-to-Studio/auto-title/delete, and an **inert "source conversation" slot** keyed
  off `sourceThreadId` (dark until TP-16).
- **Library / Unfiled rework**: a skinned cross-cutting browser with All / Unfiled / Topics,
  search / sort / favorites, topic cards, and compact lesson rows that open Lesson detail.
  Unfiled flips the zone accent to **yellow**; unfiled lesson markers are always yellow.
- **New Domain flow**: a deliberately low-friction seed prompt ("What are you getting
  into?"), not a brief — a name alone is enough.
- **New Topic flow**: domain-aware creation; an optional one-line description seeds
  `topic.syllabus.description` so the existing context engine can use it. The richer
  conversational syllabus is deferred to TP-16.
- **Zone colors**: Home/Library/Domains cyan, Topic magenta, Studio/Generate/Player
  vermilion, Unfiled yellow, More/Settings/Voices neutral — via `.zone-*` utility classes
  that rebind `--zone` per surface subtree.
- Restyled every remaining dark TP-14 Library class (segments, topic cards, lesson rows,
  render panel, move picker, badges, played indicator) into the skin.
- Visible marker bumped to `TP-15.3` / `Test Press 15.3`.

## New / changed files

- New components: `Domain.svelte`, `Topic.svelte`, `Lesson.svelte`, `LessonRow.svelte`,
  `NewDomainModal.svelte`, `NewTopicModal.svelte`.
- New modules: `render.js` (shared draft → audio render core + settings resolver),
  `stats.js` (pure domain/topic aggregation helpers).
- Rewritten: `Home.svelte` (owns the hierarchy + launcher), `Library.svelte` (browser +
  mounts the shared Topic/Lesson surfaces), router in `stores/app.svelte.js`.

## Deliberately not included

- No chat, threads, promote-to-lesson, or All-Chats (TP-16).
- No conversational/AI syllabus generation for New Topic (TP-16).
- No domain delete (the default `General` domain must persist); domains can be renamed.
- No player re-architecture; the waveform/full parity pass remains Phase 4.

## Data-shape

- DB name stays `platen`; DB version stays **3** (no bump). All `platen_*` localStorage
  keys are verbatim. `default_domain_general` / `General` unchanged. Unfiled lessons remain
  `topicId: null` / `domainId: null`. `sourceThreadId` stays inert/null.

## Verification

- `npm test` passes **76/76** checks (adds pure-helper coverage for `stats.js`, including
  the v2→v3 migration fixture carried forward).
- `npm run build` passes with no warnings.
- Local browser smoke check (Home → Domain → Topic → Lesson, Library All/Unfiled, Studio
  parity, New Domain modal): surfaces render with correct zone colors, existing example
  library survives, no console errors.

## Next phase

Phase 4 — polish + parity: finish the waveform player, spot-stamps across all content,
confirm the two TP-14 fixes, and the screen-by-screen parity pass (`tp15-checklist.md`).
