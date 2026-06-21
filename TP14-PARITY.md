# TP-14 — Svelte 5 + Vite migration: parity write-up

This is a **structural port** of the single-file `platen-tp13_1.html` into a Svelte 5 + Vite
project (`bindery`). Goal: **identical behavior**, no new features, no redesign, no schema or
UX changes. Where idiom and behavior conflicted, behavior won. On-screen version markers are
unchanged ("Platen TP-13.1 / Test Press 13.1"); TP-14 is invisible to the user.

Everything compiles (`npm run build` is clean — only harmless Svelte a11y lint warnings on the
original's `<a onclick>`/clickable-row markup). The logic layer passed a 55-check Node harness
in Stage 1. What a build **cannot** prove is live browser behavior — see the checklist at the end.

---

## How it's organized

**Logic modules** (`src/lib/`, DOM-free, ported near-verbatim, unit-tested in Stage 1):
- `constants.js` — voices, TTS models, Claude model IDs + pricing, `claudeCost`, preview text.
- `keys.js` — both API keys' storage + the effective-key getters (provider indirection, below).
- `db.js` — IndexedDB v2 (6 stores), CRUD helpers, `makeLesson`/`makeTopic`, example seed.
- `cost.js` — `logCost` / `logTtsCost`.
- `api.js` — `callClaude` (CORS header, retry), `ttsGenerate`, the text splitters.
- `engine.js` — prompts, `composeContext`, lesson + summary generation, dormant summaries, `window.platenDev`.
- `generate.js` — shared TTS core (chunk→call→concat→measure), wake lock, gen-lock, gen-progress timer, `computeNextPosition`.
- `format.js` — pure formatters + the log-scale speed mapping.
- `preview.svelte.js` — reactive voice-preview cache + playback.

**Stores** (`src/lib/stores/`, Svelte 5 runes):
- `app.svelte.js` — route/tab/topicId, the hash router, generation status (`gen`).
- `ui.svelte.js` — toasts + confirm modal.
- `keys.svelte.js` — live key-field values + reactive "is a key stored" flags.
- `player.svelte.js` — the player controller + streaming state (see below).
- `studio.svelte.js` — Studio fields (shared so Library can populate them).
- `profiles.svelte.js` — voice profiles + pinned voices.

**Components** (`src/lib/components/`): `App` (shell) → `Nav`, `Studio`, `Library`, `Voices`,
`Settings`, `Player`, `Modal`, `Toasts`. All four tabs stay mounted and toggle via the `.active`
class (matches TP-13.1 — state survives tab switches).

---

## Screen-by-screen parity map

**Settings** — both API-key fields with the TP-13.1 coherence fixes (remove clears field +
storage; empty-field blur clears storage; save/saved state). Default instructions, auto-title
default, fullscreen-source default, preview text + reset. Library management: storage info,
export/import (JSZip), clear-examples (disabled when none), clear-library.

**Studio** — New Session (with the saved-vs-unsaved confirm), key banner, title + filename
preview with Platen/date toggles, auto-title-on-generate, Generate-title button, char/cost
estimate, the pinned voice strip, model stack, log-scale speed slider, instructions (shown only
for gpt-4o-mini-tts), Save-to, Draft-with-AI (Sonnet/Opus, context note), and **Generate** +
**Stream+Generate**.

**Library** — All/Inbox/Topics segments, search/sort/star-filter, topic cards, topic drill-in
(back + delete-topic → lessons to Inbox). Published rows (play, expand, star, download,
send-to-Studio, auto-title, edit-title, delete, move) and draft rows (expand, star, edit-title,
delete, move, + the inline render panel). Move picker and New-topic modals.

**Voices** — saved-profiles list (preview, pin/unpin, set-default, edit, delete), voice gallery
(preview, pin/unpin), and the profile editor modal (name/voice/model/speed/instructions, the
collapsible optional-details, set-as-default, and a Test-preview button).

**Player** — universal bar + fullscreen "now playing": play/pause, ±15/±30 skip, the
logical-time scrubber, speed menus, source-text toggle, the `platen_fs_source_default` setting,
mark-as-played at 5s, and Stream+Generate's chunk-by-chunk playback.

---

## Deliberate structural changes (all behavior-preserving)

1. **Player as an imperative controller.** The audio engine drives a real `<audio>` element and
   object URLs, so it's ported as a plain controller (`player.svelte.js`) with `Player.svelte` as
   a thin view — not re-expressed as Svelte reactivity. Lowest-drift way to keep the streaming
   logic faithful.
2. **Row/preview/"playing" state is reactive, not imperative.** The single file poked the DOM to
   mark the playing row, the played indicator, and preview-button states. Those are now derived
   from store state (`player.current`, `player.playing`, `preview.loadingKey/playingKey`). Same
   visual result.
3. **Key provider indirection.** `keys.js` resolves the effective key through a provider that
   defaults to storage; `main.js` registers a "live field value || storage" provider. This
   preserves TP-13.1's "a key typed but not yet saved still works for an immediate generation,"
   while the save/saved button still tracks field-vs-storage divergence.
4. **Shared generation core.** Library's draft render and Studio's Generate both call
   `generate.js` (one chunk-loop, one wake-lock path) instead of duplicating it.
5. **Global CSS.** The entire stylesheet is `src/app.css` (unscoped), not per-component — avoids
   Svelte's scoped-style pruning silently dropping class-based rules.
6. **CDN dependencies unchanged.** JSZip and the Google Fonts load via tags in `index.html`
   exactly as before — zero new npm runtime dependencies.

## Data-shape preserved (verbatim)

- IndexedDB name `platen`, version `2`, all six stores + indexes.
- All `platen_*` localStorage keys, unchanged — including the OpenAI key `platen_apikey` (the
  migration spec's `platen_openai_key` was a typo; the source is the source of truth) and
  `platen_anthropic_key`. **Nothing renamed to `bindery_*`.**
- Lesson/topic record shapes (`text`, not `sourceText`), the cost-log enum, voice-profile shape.

## Minor, intentional deviations (flagged for your pass)

- The generating timer label sits on whichever button you pressed (Generate vs Stream+Generate),
  tracked by a `genMode` flag — matches the original's "active button shows the timer."
- During streaming, the player shows the in-progress title/meta via a `streamTitle`/`streamMeta`
  override (no library item exists yet), then swaps to the real item once saved — same end state.
- Voice-preview errors surface as a toast. In the single file they were written to Studio's error
  box, which was on a different tab during a Voices-tab preview and so effectively invisible; a
  toast is the visible equivalent.
- A library row's **Download** builds `title_date.mp3`; the Studio Platen-prefix/date toggles are
  a Studio-only concern, as in the source.

---

## ✅ Browser test checklist (only a live browser can confirm these)

Everything below depends on a real browser, a real `<audio>` element, real network calls, or
mobile APIs — none of it is exercised by the build or the Node harness. Walk these with an OpenAI
key (and an Anthropic key for the one Claude item) set in Settings.

**The two you called out first:**
- [ ] **Draft-render flow** — Library → a draft row → expand → render panel → pick a voice →
      *Render audio* → it publishes, collapses, and appears as a played-from row.
- [ ] **play → Player wiring** — play a published library row → universal bar appears with correct
      title/meta → tap the bar → fullscreen opens → controls work → close returns cleanly.

**Audio generation (OpenAI TTS):**
- [ ] **Generate** (Studio) — produces audio, saves to the chosen destination, auto-loads into the
      player only if nothing was already playing, toast "Saved to library · View".
- [ ] **Stream + Generate** — first chunk starts playing within a few seconds; later chunks
      continue seamlessly; final item saves; player swaps to the full blob at the end.
- [ ] **Streaming scrubber** — during streaming, the scrubber shows logical time across all chunks,
      total duration is estimated, and scrubbing is clamped to the current chunk (can't seek into
      not-yet-generated audio).
- [ ] **Auto-title on generate** and the **Generate-title** button (both call OpenAI chat).
- [ ] **Generation interrupted** messaging if you lock the screen / background the app mid-generate
      (wake lock is requested; iOS may still suspend).

**Live Claude (CORS — the one thing the harness mocks):**
- [ ] **Draft with AI** with an Anthropic key set — confirms the
      `anthropic-dangerous-direct-browser-access` header actually works from the browser, the
      draft populates the text box, and the Sonnet/Opus toggle + topic-context note behave.

**Player details:**
- [ ] Play/pause, ±15s (bar), ±15/±30s (fullscreen), speed menu (bar + fullscreen) and the
      speed-menu **close-on-outside-click** and **Esc-to-close fullscreen**.
- [ ] **Playback speed persists** across reloads; the `loadedmetadata` re-apply means speed isn't
      reset to 1× when a new track loads.
- [ ] **Mark-as-played** — after ~5s of playback the row's played dot turns on (and the topic
      "x/y played" count updates).
- [ ] **Fullscreen source-text** default (Settings: expanded/collapsed/remember) and the toggle.

**Voice previews (all hit OpenAI TTS):**
- [ ] Voice **gallery** previews, **profile-card** previews, and the profile editor's **Test
      preview** — each button shows loading → playing → idle, and starting one stops another.

**Persistence & data:**
- [ ] **Tab state survives switching** (typed Studio text, expanded library rows) — always-mounted.
- [ ] **Pinned-profile default** chip selection and last-used voice/model/speed/instructions
      persist; picking a voice chip clears the active-profile highlight.
- [ ] **Filename toggles** (Platen prefix / date suffix) update the preview and the download name.
- [ ] **Export library** (.zip) and **Import** (lands in Inbox, skips duplicates).
- [ ] **Clear examples** (disabled once gone) and **Clear library** (wipes lessons + topics).
- [ ] **Settings key coherence** — save / tab-away-saves / remove-clears-both; the Studio key
      banner hides the moment a key is saved and reappears when removed.
- [ ] Seeded **example content** appears on a fresh profile (new browser / cleared storage).

**Mobile (if you test on a phone):**
- [ ] Bottom tab-bar navigation, the fullscreen player layout, and wake-lock during generation.

---

## Build & run

```
npm install        # picks up fake-indexeddb (dev-only, for the Stage 1 harness)
npm run build      # clean build → dist/
npm run dev        # local dev server
node tests/stage1.test.mjs   # optional: re-run the 55-check logic harness
```

**Scaffold cleanup:** this drop is a fresh `src/`. When you unzip over the existing `bindery`
repo, the Vite/Svelte demo leftovers (`src/lib/Counter.svelte`, `src/assets/`) are *not* in this
drop, so delete them once for tidiness — they're unreferenced, so harmless if left. `index.html`,
`package.json`, `vite.config.js`, and `.gitignore` are included and match the scaffold (plus the
fonts/JSZip tags and the `fake-indexeddb` dev-dep).
