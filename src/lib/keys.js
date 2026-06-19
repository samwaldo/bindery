// API key management for both providers. Ported from platen-tp13_1.html.
//
// localStorage names are preserved VERBATIM from the source (data-shape
// identity per the migration golden rule): do NOT rename to bindery_*.
//
// In the single-file app the "effective" key was read as
//   field.value.trim() || localStorage.getItem(NAME)
// so a key typed-but-not-yet-saved still worked for a generation, while the
// save/saved button state depended on field-vs-storage divergence. To keep
// that exact behavior in a DOM-free module, the effective getters route
// through a provider. The default provider is storage-only (used by tests and
// the window.platenDev console hooks); the UI registers a provider that
// returns "live field value || storage" in Stage 2. Observable behavior is
// identical to TP-13.1.

export const OPENAI_KEY = 'platen_apikey';
export const ANTHROPIC_KEY = 'platen_anthropic_key';

// --- storage authority (localStorage) ---
export function getStoredOpenAIKey() { return localStorage.getItem(OPENAI_KEY) || ''; }
export function setStoredOpenAIKey(v) { localStorage.setItem(OPENAI_KEY, v); }
export function clearStoredOpenAIKey() { localStorage.removeItem(OPENAI_KEY); }

export function getStoredAnthropicKey() { return localStorage.getItem(ANTHROPIC_KEY) || ''; }
export function setStoredAnthropicKey(v) { localStorage.setItem(ANTHROPIC_KEY, v); }
export function clearStoredAnthropicKey() { localStorage.removeItem(ANTHROPIC_KEY); }

// --- effective-key providers (default: storage-only) ---
let _openaiProvider = () => getStoredOpenAIKey();
let _anthropicProvider = () => getStoredAnthropicKey();

export function setKeyProviders({ openai, anthropic } = {}) {
  if (typeof openai === 'function') _openaiProvider = openai;
  if (typeof anthropic === 'function') _anthropicProvider = anthropic;
}

// Mirrors tp13.1's inline `field || storage` read used by generation paths.
export function getOpenAIKey() { return (_openaiProvider() || '').trim(); }
export function getAnthropicKey() { return (_anthropicProvider() || '').trim(); }
