# Bindery

Bindery is the Svelte + Vite foundation for Platen, a local-first tool for turning text into listenable lessons. The current visible app still carries the Platen TP-13.1 brand while the repo prepares for the Bindery learning-engine UI.

## What It Does

- Draft lesson text with Claude when an Anthropic API key is configured.
- Generate MP3 audio with OpenAI text-to-speech using the user's own API key.
- Store lessons, topics, voice profiles, settings, and cost logs locally in the browser.
- Play generated audio through a universal player with fullscreen source text.
- Export and import a backup zip containing a manifest plus MP3 audio files.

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

The test harness exercises the DOM-free data, API, engine, key, and cost modules against `fake-indexeddb`. Browser-only flows such as real audio playback, wake lock behavior, and live network calls still need manual testing.

## Project Notes

- IndexedDB database name is `platen`; localStorage keys intentionally keep the `platen_*` prefix for compatibility.
- The current migration goal is behavior parity with TP-13.1, with small hardening fixes only.
- The broader roadmap moves the product toward Domains, Topics, Threads, and conversation-to-lesson workflows.
- Shared project documentation lives in [`docs/`](docs/README.md).
