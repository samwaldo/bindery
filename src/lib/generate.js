// Shared audio-generation core used by Library's draft render AND Studio's
// Generate / Stream+Generate. Ported from platen-tp13_1.html.
import { ttsGenerate, splitIntoChunks } from './api.js';
import { MODELS } from './constants.js';
import { dbGetAllItems } from './db.js';
import { gen } from './stores/app.svelte.js';
import { formatElapsed } from './format.js';

// --- generation progress timer (drives the gen store; Studio paths use it) ---
let genStartTime = 0;
let genTimerInterval = null;
let genChunkInfo = { current: 0, total: 1 };
function updateGenLabel() {
  const elapsed = (performance.now() - genStartTime) / 1000;
  let label = 'Generating';
  if (genChunkInfo.total > 1) label += ` · ${genChunkInfo.current}/${genChunkInfo.total}`;
  label += ` · ${formatElapsed(elapsed)}`;
  gen.label = label;
}
export function startGenTimer(totalChunks) {
  genStartTime = performance.now();
  genChunkInfo = { current: 0, total: totalChunks };
  if (genTimerInterval) clearInterval(genTimerInterval);
  genTimerInterval = setInterval(updateGenLabel, 250);
  gen.progressShown = true;
  if (totalChunks > 1) { gen.progressIndeterminate = false; gen.progressPct = 0; }
  else { gen.progressIndeterminate = true; }
  gen.label = 'Generating · 0:00';
  gen.headerShown = true;
}
export function setGenChunkCurrent(i) { genChunkInfo.current = i; updateGenLabel(); }
export function setGenChunkProgress(current, total) {
  genChunkInfo = { current, total };
  if (total > 1) { gen.progressIndeterminate = false; gen.progressPct = (current / total) * 100; }
  updateGenLabel();
}
export function stopGenTimer() {
  if (genTimerInterval) clearInterval(genTimerInterval);
  genTimerInterval = null;
  const totalSec = (performance.now() - genStartTime) / 1000;
  gen.progressShown = false; gen.progressIndeterminate = false; gen.progressPct = 0;
  gen.headerShown = false;
  return totalSec;
}

let wakeLock = null;
let documentWasHiddenDuringGen = false;
let _visInstalled = false;

export function installGenVisibility() {
  if (_visInstalled || typeof document === 'undefined') return;
  _visInstalled = true;
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden && gen.active) documentWasHiddenDuringGen = true;
    // wake lock auto-releases on hide; re-acquire when visible again mid-gen
    if (!document.hidden && gen.active && !wakeLock) await requestWakeLock();
  });
}

export async function requestWakeLock() {
  if (!('wakeLock' in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch (e) {
    console.warn('Wake lock unavailable:', e.message);
  }
}
export async function releaseWakeLock() {
  if (wakeLock) {
    try { await wakeLock.release(); } catch {}
    wakeLock = null;
  }
}

export function wasHiddenDuringGen() { return documentWasHiddenDuringGen; }
export function isGenerating() { return gen.active; }

export async function beginGeneration() {
  gen.active = true;
  documentWasHiddenDuringGen = false;
  await requestWakeLock();
}
export async function endGeneration() {
  gen.active = false;
  await releaseWakeLock();
}

// Measure an mp3 blob's duration via a throwaway <audio>.
export function measureDuration(blob) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    a.addEventListener('loadedmetadata', () => { const d = a.duration; URL.revokeObjectURL(url); resolve(d); });
    a.addEventListener('error', () => { URL.revokeObjectURL(url); resolve(0); });
  });
}

// Generate a single mp3 blob for `text` using `settings`
// ({voice, model, speed, instructions}). Splits into model-sized chunks and
// concatenates. `errorPrefix` matches the source's per-call fallback wording.
export async function ttsToBlob({ apiKey, text, settings, errorPrefix = 'API error ' }) {
  const model = MODELS.find(m => m.id === settings.model) || MODELS[0];
  const chunks = splitIntoChunks(text, model.maxChars);
  const buffers = [];
  for (let i = 0; i < chunks.length; i++) {
    const buf = await ttsGenerate({
      apiKey, model: settings.model, voice: settings.voice,
      input: chunks[i], speed: settings.speed, instructions: settings.instructions,
      errorPrefix,
    });
    buffers.push(buf);
  }
  return new Blob(buffers, { type: 'audio/mpeg' });
}

// Next available position within a topic (1-indexed). Inbox/null → null.
export async function computeNextPosition(topicId) {
  if (!topicId) return null;
  const lessons = await dbGetAllItems();
  const inTopic = lessons.filter(l => l.topicId === topicId && !l.archivedAt && !l.deletedAt);
  if (inTopic.length === 0) return 1;
  return Math.max(...inTopic.map(l => l.position || 0)) + 1;
}
