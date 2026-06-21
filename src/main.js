import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { openDB, seedExampleContentIfEmpty } from './lib/db.js';
import { setKeyProviders, getStoredOpenAIKey, getStoredAnthropicKey } from './lib/keys.js';
import { keyState } from './lib/stores/keys.svelte.js';
import { initRouter } from './lib/stores/app.svelte.js';
import { installGenVisibility } from './lib/generate.js';
import './lib/engine.js'; // installs window.platenDev on import (browser only)

// Preserve TP-13.1: the effective key is "live field value || stored key", so a
// key typed into Settings but not yet saved still works for an immediate call.
setKeyProviders({
  openai: () => keyState.openaiField || getStoredOpenAIKey(),
  anthropic: () => keyState.anthropicField || getStoredAnthropicKey(),
});

async function boot() {
  installGenVisibility();
  await openDB();
  await seedExampleContentIfEmpty();
  initRouter();
  mount(App, { target: document.getElementById('app') });
}
boot();
