// Shared draft → audio render core, used by Lesson detail and Library's quick
// render so both surfaces behave identically. The network call, persistence, and
// cost logging live here; UI concerns (progress label/timer, panel open state)
// stay in the calling component. Imports rune stores, so this is browser-only
// (not exercised by the DOM-free node test harness — same as the components).
import { ttsToBlob, measureDuration, wasHiddenDuringGen } from './generate.js';
import { dbUpdateItem } from './db.js';
import { logTtsCost } from './cost.js';
import { voiceProfiles } from './stores/profiles.svelte.js';
import { studio } from './stores/studio.svelte.js';

function modelShort(m) { return (m || '').replace('gpt-4o-mini-tts', '4o-mini'); }

// "Last used (voice · model · speed)" label shown as the default render option.
export function lastUsedRenderLabel() {
  const v = localStorage.getItem('platen_last_voice') || studio.voice || 'nova';
  const m = localStorage.getItem('platen_last_model') || studio.model || 'gpt-4o-mini-tts';
  const s = parseFloat(localStorage.getItem('platen_last_speed')) || studio.speed || 1.0;
  return `Last used (${v} · ${modelShort(m)} · ${s.toFixed(2)}×)`;
}

// Resolve render settings from a selected voice-profile id, falling back to the
// last-used voice/model/speed/instructions (verbatim from the TP-14 Library path).
export function resolveRenderSettings(selectValue) {
  if (selectValue) {
    const p = voiceProfiles.find(x => x.id === selectValue);
    if (p) return { voice: p.voice, model: p.model, speed: p.speed, instructions: p.instructions || '' };
  }
  return {
    voice: localStorage.getItem('platen_last_voice') || studio.voice || 'nova',
    model: localStorage.getItem('platen_last_model') || studio.model || 'gpt-4o-mini-tts',
    speed: parseFloat(localStorage.getItem('platen_last_speed')) || studio.speed || 1.0,
    instructions: localStorage.getItem('platen_last_instructions') || '',
  };
}

// Render a draft lesson's text to audio and persist it as published. Mutates and
// returns `item`. Throws on network/API failure (caller shows the message).
export async function renderDraftAudio({ apiKey, item, settings }) {
  const text = item.text || '';
  const startT = performance.now();
  const blob = await ttsToBlob({ apiKey, text, settings });
  const totalSec = (performance.now() - startT) / 1000;
  const duration = await measureDuration(blob);
  item.audioBlob = blob;
  item.voice = settings.voice;
  item.model = settings.model;
  item.speed = settings.speed;
  item.instructions = settings.instructions || null;
  item.durationSeconds = duration;
  item.generationSeconds = totalSec;
  item.fileSizeBytes = blob.size;
  item.audioRenderedAt = new Date().toISOString();
  item.audioIsStale = false;
  item.status = 'published';
  await dbUpdateItem(item);
  logTtsCost({ model: settings.model, chars: text.length, lessonId: item.id, topicId: item.topicId, domainId: item.domainId });
  return item;
}

// Map a render/generation error to a friendly message (matches the TP-14 wording).
export function renderErrorMessage(e) {
  let msg = e?.message || 'Unknown error';
  const lower = msg.toLowerCase();
  if (lower.includes('failed to fetch') || lower.includes('load failed') || lower.includes('networkerror')) {
    msg = wasHiddenDuringGen()
      ? 'Render interrupted — your screen locked or you switched apps. Tap Render audio to retry.'
      : 'Network error reaching OpenAI. Check your connection and retry.';
  }
  return msg;
}
