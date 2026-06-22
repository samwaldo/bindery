# TP-14 Manual Browser Checklist

Use this against Netlify production or a deploy preview after any TP-14 hardening change.

## Core Smoke

- App loads normally.
- Studio, Library, Voices, and Settings all open.
- Seeded example content appears in a fresh browser/storage profile.
- No obvious layout regression on desktop.

## Studio Generation

- Generate creates audio, saves to the chosen destination, and auto-loads into the player only if nothing else is playing.
- Stream + Generate starts the first chunk quickly, continues through later chunks, saves the final item, and swaps to the full file.
- Auto-title on generate works when the Studio toggle is on and no manual title is present.
- Generate-title button creates a title or falls back gracefully.
- With `gpt-4o-mini-tts`, an `audio/speech` request includes `instructions` when the field is non-empty.

## Auto-Title Settings Sync

- Turn auto-title default on in Settings.
- Go to Studio with a new or untouched session.
- Studio auto-title toggle is on.
- Type a manual title; Studio toggle turns off as a per-session override.
- New Session resets Studio toggle to the Settings default.

## Library

- Draft row expands.
- Render audio publishes the draft and collapses the render panel.
- Published row plays.
- Send to Studio populates Studio fields.
- Move to Inbox/topic works.
- Delete item works after confirmation.
- Topic drill-in, back button, and delete-topic-to-Inbox behavior still work.

## Player

- Bottom player play/pause works.
- Bottom player skip back/forward works.
- Fullscreen player opens and closes.
- Fullscreen skip controls work.
- Speed menus work and close on outside click.
- Playback rate persists across reload and does not reset when a new item loads.
- Scrubbers update visually while dragging and seek once on release.
- Mark-as-played updates after about 5 seconds.
- Fullscreen source text default and toggle work.

## Voices

- Gallery preview goes loading to playing to idle.
- Profile preview works.
- Profile editor Test preview works.
- Starting a new preview stops the previous one.
- Creating, editing, pinning, defaulting, and deleting profiles still work.

## Import / Export

- Export creates a zip with `manifest.json`.
- Audio files are under `audio/` and have readable names.
- Import restores items.
- Importing the same zip again skips duplicates.
- Clear examples disables after examples are removed.
- Clear library wipes lessons and topics after confirmation.

## Settings And Keys

- OpenAI key save, blur-save, show/hide, and clear behavior work.
- Anthropic key save, blur-save, show/hide, and clear behavior work.
- Studio key banner hides when OpenAI key is stored and reappears when cleared.
- Default voice instructions persist.
- Preview text reset works.

## Mobile Spot Check

- Bottom tab navigation works.
- Fullscreen player layout is usable.
- Wake lock/generation behavior does not obviously regress.
