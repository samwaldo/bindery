# Bindery

Bindery turns text into listenable lessons. You organise what you want to learn into domains and topics, draft lesson text with Claude, render it to audio with OpenAI text-to-speech, and listen back in a player that shows the source text alongside.

It is local-first: lessons, topics, voice profiles, settings and cost logs live in the browser (IndexedDB and localStorage). There is no server. API calls go straight from the browser using your own keys, which are stored only on your device.

## What it does

- Domains and topics to organise lessons, with a home dashboard of recent topics and work in progress.
- A chat panel for exploring a subject, with the option to promote a conversation into a lesson.
- Lesson drafting with Claude when an Anthropic API key is configured.
- MP3 audio from OpenAI text-to-speech, with saved voice profiles and per-request cost tracking.
- A universal player with fullscreen source text.
- Backup export and import as a zip containing a manifest plus the MP3 files.

## Development

```sh
npm install
npm run dev
```

Build and test:

```sh
npm run build
npm test
```

The test harness exercises the DOM-free data, API, engine, key and cost modules against `fake-indexeddb`. Browser-only flows such as audio playback, wake lock and live network calls need manual testing; see `docs/testing/`.

## Stack

Svelte 5 and Vite, with JSZip for backups. No backend.

## Notes

- Bindery grew out of an earlier single-file prototype called Platen. The IndexedDB database is still named `platen` and localStorage keys keep the `platen_*` prefix so existing data carries over.
- Design notes, the data schema and the build log are in [`docs/`](docs/README.md).
