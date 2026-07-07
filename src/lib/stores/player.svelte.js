// Universal + fullscreen player controller. The audio engine is inherently
// imperative (it drives a media element + object URLs), so it's ported as a
// controller operating on a real <audio>, with Player.svelte as a thin view.
// Behavior matches platen-tp13_1.html; row "playing"/"played" UI that the
// single file pushed imperatively becomes reactive in Library.svelte.
import { dbUpdateItem } from '../db.js';

export const JUMP_SECONDS_KEY = 'platen_player_jump_seconds';
export const DEFAULT_JUMP_SECONDS = 15;

export function normalizeJumpSeconds(value) {
  if (value == null || value === '') return DEFAULT_JUMP_SECONDS;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_JUMP_SECONDS;
  return Math.min(60, Math.max(5, Math.round(parsed)));
}

export const player = $state({
  current: null,        // loaded lesson (or null)
  shown: false,         // universal player bar visible
  playing: false,
  curTime: 0,           // logical-aware current time (seconds)
  duration: 0,          // logical-aware duration (seconds)
  rate: parseFloat(localStorage.getItem('platen_playback_rate')) || 1.0,
  jumpSeconds: normalizeJumpSeconds(localStorage.getItem(JUMP_SECONDS_KEY)),
  fsShown: false,       // fullscreen "now playing" open
  fsExpanded: true,     // fullscreen source-text section expanded
  fsClosing: false,     // fullscreen close animation in progress
  openSpeedMenu: null,  // 'up' | 'fs' | null
  audioEl: null,        // registered by Player.svelte
  lessonsBump: 0,       // increments when a lesson record is mutated (e.g. lastPlayedAt)
  streamTitle: null,    // title shown while streaming (no lib item yet)
  streamMeta: null,     // meta shown while streaming
});

// --- streaming state (inactive here; populated by Studio's Stream+Generate) ---
export const streamingState = {
  active: false,
  totalChunks: 0,
  currentChunkIdx: 0,
  chunkBuffers: [],
  chunkUrls: [],
  chunkDurations: [],
  waitingForNext: false,
  finalUrl: null,
  finalItem: null,
};
export function revokeStreamingChunkUrls() {
  for (let i = 0; i < streamingState.chunkUrls.length; i++) {
    if (streamingState.chunkUrls[i]) {
      try { URL.revokeObjectURL(streamingState.chunkUrls[i]); } catch {}
      streamingState.chunkUrls[i] = null;
    }
  }
}
export function getLogicalTime() {
  if (!streamingState.active) return player.audioEl?.currentTime || 0;
  let logical = 0;
  for (let i = 0; i < streamingState.currentChunkIdx; i++) logical += streamingState.chunkDurations[i] || 0;
  return logical + (player.audioEl?.currentTime || 0);
}
export function getLogicalDuration() {
  if (!streamingState.active) return player.audioEl?.duration || 0;
  let total = 0, knownCount = 0;
  for (let i = 0; i < streamingState.totalChunks; i++) {
    if (streamingState.chunkDurations[i]) { total += streamingState.chunkDurations[i]; knownCount++; }
  }
  const unknownCount = streamingState.totalChunks - knownCount;
  const avg = knownCount ? total / knownCount : 0;
  return total + unknownCount * avg;
}

let _audioUrl = null;      // current object URL for the loaded item
let lastPlayedAtMarked = null;

export function registerAudio(el) {
  player.audioEl = el;
  el.onplay = () => { player.playing = true; };
  el.onpause = () => { player.playing = false; };
  el.onended = () => {
    if (streamingState.active) advanceStreamingChunk();
    else player.playing = false;
  };
  // TP-13.1 Fix 2: load() resets playbackRate to 1.0; re-apply on every (re)load.
  el.addEventListener('loadedmetadata', () => { el.playbackRate = player.rate; });
  // duration/scrubber max (logical-aware)
  el.addEventListener('loadedmetadata', () => {
    if (streamingState.active) {
      streamingState.chunkDurations[streamingState.currentChunkIdx] = el.duration;
      player.duration = getLogicalDuration();
    } else {
      player.duration = el.duration || 0;
    }
  });
  // time display
  el.addEventListener('timeupdate', () => {
    player.curTime = streamingState.active ? getLogicalTime() : (el.currentTime || 0);
  });
  // mark library item as played once playback crosses 5s (one IDB write per item)
  el.addEventListener('timeupdate', async () => {
    if (player.current && el.currentTime > 5 && lastPlayedAtMarked !== player.current.id) {
      const item = player.current;
      const markedId = item.id;
      lastPlayedAtMarked = markedId;
      item.lastPlayedAt = new Date().toISOString();
      try {
        await dbUpdateItem(item);
      } catch (e) {
        if (lastPlayedAtMarked === markedId) lastPlayedAtMarked = null;
        return;
      }
      player.lessonsBump++; // let Library reflect the played mark
    }
  });
}

export function loadItemIntoPlayer(item) {
  // Switching to a library item ends streaming-mode playback (background
  // generation may still finish + save; it just won't drive this element).
  if (streamingState.active) {
    streamingState.active = false;
    streamingState.waitingForNext = false;
    revokeStreamingChunkUrls();
  }
  if (_audioUrl) URL.revokeObjectURL(_audioUrl);
  _audioUrl = URL.createObjectURL(item.audioBlob);
  player.current = item;
  const el = player.audioEl;
  el.src = _audioUrl;
  el.playbackRate = player.rate;
  el.load();
  player.shown = true;
  player.curTime = 0;
  lastPlayedAtMarked = null;
}

export function togglePlay() {
  const el = player.audioEl;
  if (!el || !el.src) return;
  if (player.playing) el.pause();
  else el.play();
}
export function skip(delta) {
  const el = player.audioEl;
  if (!el || !el.src) return;
  if (delta < 0) el.currentTime = Math.max(0, el.currentTime + delta);
  else el.currentTime = Math.min(el.duration || 0, el.currentTime + delta);
}
export function setJumpSeconds(value) {
  const seconds = normalizeJumpSeconds(value);
  player.jumpSeconds = seconds;
  localStorage.setItem(JUMP_SECONDS_KEY, String(seconds));
  return seconds;
}
export function seek(val) {
  const el = player.audioEl;
  if (!el) return;
  if (streamingState.active) {
    let chunkStart = 0;
    for (let i = 0; i < streamingState.currentChunkIdx; i++) chunkStart += streamingState.chunkDurations[i] || 0;
    const chunkDur = streamingState.chunkDurations[streamingState.currentChunkIdx] || el.duration || 0;
    const clamped = Math.max(chunkStart, Math.min(chunkStart + chunkDur, val));
    el.currentTime = clamped - chunkStart;
  } else {
    el.currentTime = val;
  }
}
export function setRate(rate) {
  player.rate = rate;
  if (player.audioEl) player.audioEl.playbackRate = rate;
  localStorage.setItem('platen_playback_rate', String(rate));
  player.openSpeedMenu = null;
}

// Streaming chunk advance (used only when streaming is active; wired by Studio).
export function advanceStreamingChunk() {
  const el = player.audioEl;
  const nextIdx = streamingState.currentChunkIdx + 1;
  if (nextIdx >= streamingState.totalChunks) {
    streamingState.waitingForNext = false;
    if (streamingState.finalUrl) {
      revokeStreamingChunkUrls();
      streamingState.active = false;
      el.src = streamingState.finalUrl;
      el.playbackRate = player.rate;
      player.playing = false; // user heard the whole thing; don't autoplay
    } else {
      streamingState.waitingForNext = true; // last chunk played, generation not finalized
      player.playing = false;
    }
    return;
  }
  if (streamingState.chunkUrls[nextIdx]) {
    streamingState.currentChunkIdx = nextIdx;
    el.src = streamingState.chunkUrls[nextIdx];
    el.playbackRate = player.rate;
    el.load();
    el.play().catch(() => {});
  } else {
    streamingState.waitingForNext = true;
    player.playing = false;
  }
}

// Called by Studio after a chunk's buffer/URL is stored; resume if we were
// paused waiting for it.
export function onChunkArrivedDuringStream(idx) {
  const el = player.audioEl;
  if (!streamingState.active) return;
  if (streamingState.waitingForNext && idx === streamingState.currentChunkIdx + 1) {
    streamingState.waitingForNext = false;
    streamingState.currentChunkIdx = idx;
    el.src = streamingState.chunkUrls[idx];
    el.playbackRate = player.rate;
    el.load();
    el.play().catch(() => {});
  }
}

export function resetStreamingState() {
  for (const u of streamingState.chunkUrls) { if (u) { try { URL.revokeObjectURL(u); } catch {} } }
  if (streamingState.finalUrl) { try { URL.revokeObjectURL(streamingState.finalUrl); } catch {} }
  streamingState.active = false;
  streamingState.totalChunks = 0;
  streamingState.currentChunkIdx = 0;
  streamingState.chunkBuffers = [];
  streamingState.chunkUrls = [];
  streamingState.chunkDurations = [];
  streamingState.waitingForNext = false;
  streamingState.finalUrl = null;
  streamingState.finalItem = null;
}

// --- fullscreen ---
function applyFsSourceDefault() {
  const setting = localStorage.getItem('platen_fs_source_default') || 'expanded';
  let shouldExpand = true;
  if (setting === 'expanded') shouldExpand = true;
  else if (setting === 'collapsed') shouldExpand = false;
  else shouldExpand = localStorage.getItem('platen_fs_source_last') !== 'collapsed';
  player.fsExpanded = shouldExpand;
}
export function openFullscreen() {
  if (!player.current) return;
  applyFsSourceDefault();
  player.fsClosing = false;
  player.fsShown = true;
}
export function closeFullscreen() {
  localStorage.setItem('platen_fs_source_last', player.fsExpanded ? 'expanded' : 'collapsed');
  player.fsClosing = true;
}
export function onFsAnimationEnd() {
  if (player.fsClosing) {
    player.fsShown = false;
    player.fsClosing = false;
  }
}
export function toggleFsSource() { player.fsExpanded = !player.fsExpanded; }

// --- speed menus ---
export function toggleSpeedMenu(which) {
  player.openSpeedMenu = player.openSpeedMenu === which ? null : which;
}
export function closeSpeedMenus() { player.openSpeedMenu = null; }
