// Voice profiles + pinned built-in voices. Verbatim storage shape from
// platen-tp13_1.html (PROFILES_KEY / PINNED_VOICES_KEY preserved).

const PROFILES_KEY = 'platen_voice_profiles';
const PINNED_VOICES_KEY = 'platen_pinned_voices';

function loadProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    arr.forEach(p => { if (p.pinned === undefined) p.pinned = !!p.isDefault; }); // migration
    return arr;
  } catch { return []; }
}
function loadPinned() {
  try {
    const raw = localStorage.getItem(PINNED_VOICES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export const voiceProfiles = $state(loadProfiles());
export const pinnedVoices = $state(loadPinned());

export function saveProfiles() { localStorage.setItem(PROFILES_KEY, JSON.stringify(voiceProfiles)); }
export function savePinnedVoices() { localStorage.setItem(PINNED_VOICES_KEY, JSON.stringify(pinnedVoices)); }
