// Voice preview playback + cache. Reactive replacement for the single file's
// imperative preview button state. Components key off `preview.loadingKey` /
// `preview.playingKey` to render their own button states.
import { getPreviewText } from './constants.js';
import { getOpenAIKey } from './keys.js';
import { ttsGenerate } from './api.js';

const previewAudio = typeof Audio !== 'undefined' ? new Audio() : null;
const cache = new Map();

export const preview = $state({ loadingKey: null, playingKey: null });

export function stopPreview() {
  if (previewAudio) { previewAudio.pause(); previewAudio.currentTime = 0; }
  preview.loadingKey = null;
  preview.playingKey = null;
}
export function invalidatePreviewCache() {
  cache.clear();
  stopPreview();
}

// key: unique id for the button (voice id, profile id, or 'profile-test')
export async function playPreview({ key, voiceId, model, speed, instructions, text, onError }) {
  if (preview.playingKey === key) { stopPreview(); return; }
  if (preview.playingKey || preview.loadingKey) stopPreview();
  const apiKey = getOpenAIKey();
  if (!apiKey) { onError && onError('Set your OpenAI API key in Settings to preview voices.'); return; }
  const t = text || getPreviewText();
  const instr = (instructions || '').trim();
  const cacheKey = `${model}:${voiceId}:${speed}:${instr}:${t.length}`;
  let url = cache.get(cacheKey);
  if (!url) {
    preview.loadingKey = key;
    try {
      const buf = await ttsGenerate({
        apiKey, model, voice: voiceId, input: t, speed,
        instructions: instr, errorPrefix: 'Preview failed: ',
      });
      url = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
      cache.set(cacheKey, url);
    } catch (e) {
      preview.loadingKey = null;
      onError && onError(e.message || 'Preview generation failed.');
      return;
    }
  }
  preview.loadingKey = null;
  preview.playingKey = key;
  previewAudio.src = url;
  previewAudio.onended = () => { if (preview.playingKey === key) preview.playingKey = null; };
  previewAudio.onerror = () => { preview.playingKey = null; };
  previewAudio.play().catch(err => {
    preview.playingKey = null;
    onError && onError('Could not play preview: ' + err.message);
  });
}
