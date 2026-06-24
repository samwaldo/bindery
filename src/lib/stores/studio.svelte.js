export const AUTO_TITLE_KEY = 'platen_auto_title_default';

export function readAutoTitleDefault() {
  return localStorage.getItem(AUTO_TITLE_KEY) === 'true';
}

export const autoTitleSetting = $state({
  defaultOn: readAutoTitleDefault(),
});

export function setAutoTitleDefault(value) {
  autoTitleSetting.defaultOn = !!value;
  localStorage.setItem(AUTO_TITLE_KEY, String(autoTitleSetting.defaultOn));
}

export function refreshAutoTitleDefault() {
  autoTitleSetting.defaultOn = readAutoTitleDefault();
  return autoTitleSetting.defaultOn;
}

// Studio screen state, shared so Library ("Send to Studio", "+ Add lesson")
// can populate it before navigating. Studio.svelte binds to this.
// Verbatim localStorage keys. instructions seeds from last-used then default.
export const studio = $state({
  title: '',
  text: '',
  voice: localStorage.getItem('platen_last_voice') || 'nova',
  model: localStorage.getItem('platen_last_model') || 'gpt-4o-mini-tts',
  speed: parseFloat(localStorage.getItem('platen_last_speed')) || 1.0,
  instructions: localStorage.getItem('platen_last_instructions') || localStorage.getItem('platen_default_instructions') || '',
  activeProfileId: localStorage.getItem('platen_last_profile_id') || null,
  pendingSaveToTopic: null, // set by "+ Add lesson" from a Topic view
});
