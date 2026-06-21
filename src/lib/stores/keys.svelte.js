// Live key-field values + reactive "is a key saved in storage" flags. main.js
// registers providers that read the live field (falling back to storage),
// preserving TP-13.1's "typed-but-unsaved key still works for an immediate
// generation" behavior. The *Stored flags are the shared source for the Studio
// key banner and the Settings status text (kept in sync by Settings' handlers).
import { getStoredOpenAIKey, getStoredAnthropicKey } from '../keys.js';

export const keyState = $state({
  openaiField: getStoredOpenAIKey(),
  anthropicField: getStoredAnthropicKey(),
  openaiStored: !!getStoredOpenAIKey(),
  anthropicStored: !!getStoredAnthropicKey(),
});
