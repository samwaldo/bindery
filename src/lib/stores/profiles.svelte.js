// Voice profiles + pinned built-in voices. Verbatim storage shape from
// platen-tp13_1.html (PROFILES_KEY / PINNED_VOICES_KEY preserved).

const PROFILES_KEY = 'platen_voice_profiles';
const PINNED_VOICES_KEY = 'platen_pinned_voices';
const DEFAULT_PROFILES_SEEDED_KEY = 'platen_default_voice_profiles_seeded';

export const DEFAULT_VOICE_PROFILES = [
  {
    id: 'default_profile_sloane',
    name: 'Sloane',
    voice: 'marin',
    model: 'gpt-4o-mini-tts',
    speed: 1.0,
    instructions: 'Speak with the warm, sharp precision of a veteran editor pulling a writer aside to explain the deeper truth of their own story.',
    gender: 'female',
    age: '',
    accent: '',
    vibe: 'Warm · sharp · editorial',
    useCase: 'Structured lessons and narrative explanations',
    notes: '',
    pinned: true,
    isDefault: false,
    createdAt: '2026-07-07T00:00:00.000Z',
  },
  {
    id: 'default_profile_sterling',
    name: 'Sterling',
    voice: 'onyx',
    model: 'gpt-4o-mini-tts',
    speed: 1.0,
    instructions: 'Deliver this with the warm, measured gravitas of a veteran mentor leaning in to quietly explain how the system actually works.',
    gender: 'male',
    age: '',
    accent: '',
    vibe: 'Warm · measured · mentor',
    useCase: 'Systems, strategy, and explanatory lessons',
    notes: '',
    pinned: true,
    isDefault: false,
    createdAt: '2026-07-07T00:00:00.000Z',
  },
];

function seedDefaultProfiles(arr) {
  if (localStorage.getItem(DEFAULT_PROFILES_SEEDED_KEY) === 'true') return arr;
  const next = Array.isArray(arr) ? [...arr] : [];
  const hadDefault = next.some(p => p.isDefault);
  for (const profile of DEFAULT_VOICE_PROFILES) {
    if (!next.some(p => p.id === profile.id || p.name === profile.name)) {
      next.push({ ...profile, isDefault: !hadDefault && profile.id === 'default_profile_sloane' });
    }
  }
  localStorage.setItem(DEFAULT_PROFILES_SEEDED_KEY, 'true');
  localStorage.setItem(PROFILES_KEY, JSON.stringify(next));
  return next;
}

function loadProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    arr.forEach(p => { if (p.pinned === undefined) p.pinned = !!p.isDefault; }); // migration
    return seedDefaultProfiles(arr);
  } catch { return seedDefaultProfiles([]); }
}
function loadPinned() {
  try {
    const raw = localStorage.getItem(PINNED_VOICES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export const voiceProfiles = $state(loadProfiles());
export const pinnedVoices = $state(loadPinned());

export function saveProfiles() {
  localStorage.setItem(DEFAULT_PROFILES_SEEDED_KEY, 'true');
  localStorage.setItem(PROFILES_KEY, JSON.stringify(voiceProfiles));
}
export function savePinnedVoices() { localStorage.setItem(PINNED_VOICES_KEY, JSON.stringify(pinnedVoices)); }
