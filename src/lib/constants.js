// Shared configuration constants. Ported verbatim from platen-tp13_1.html.
// Pure data + the Claude cost helper; no DOM, no side effects.

export const VOICES = [
  { id: 'alloy',   label: 'Alloy',   desc: 'Neutral, balanced',     compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'ash',     label: 'Ash',     desc: 'Direct, confident',     compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'coral',   label: 'Coral',   desc: 'Warm, friendly',        compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'echo',    label: 'Echo',    desc: 'Mature, resonant',      compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'fable',   label: 'Fable',   desc: 'British, expressive',   compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'nova',    label: 'Nova',    desc: 'Energetic, clear',      compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'onyx',    label: 'Onyx',    desc: 'Deep, authoritative',   compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'sage',    label: 'Sage',    desc: 'Thoughtful, even',      compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'shimmer', label: 'Shimmer', desc: 'Soft, conversational',  compat: ['tts-1','tts-1-hd','gpt-4o-mini-tts'] },
  { id: 'ballad',  label: 'Ballad',  desc: '4o-mini · Gentle',      compat: ['gpt-4o-mini-tts'] },
  { id: 'cedar',   label: 'Cedar',   desc: '4o-mini · Newer',       compat: ['gpt-4o-mini-tts'] },
  { id: 'marin',   label: 'Marin',   desc: '4o-mini · Newer',       compat: ['gpt-4o-mini-tts'] },
  { id: 'verse',   label: 'Verse',   desc: '4o-mini · Lyrical',     compat: ['gpt-4o-mini-tts'] },
];

export const MODELS = [
  { id: 'gpt-4o-mini-tts', label: 'GPT-4o mini', desc: 'Steerable · ~$0.015/min',     pricePerKChar: 0.015, maxChars: 6000 },
  { id: 'tts-1',           label: 'Standard',    desc: 'Fastest · ~$0.015/min',       pricePerKChar: 0.015, maxChars: 4000 },
  { id: 'tts-1-hd',        label: 'HD',          desc: 'Higher quality · ~$0.030/min', pricePerKChar: 0.030, maxChars: 4000 },
];

export const DEFAULT_PREVIEW_TEXT = "The platen turns, and language meets the air. Listen for the texture of this voice — its pacing, its warmth, the way it carries weight and intention.";
export const PREVIEW_TEXT_KEY = 'platen_preview_text';
export function getPreviewText() {
  const stored = localStorage.getItem(PREVIEW_TEXT_KEY);
  return (stored && stored.trim()) ? stored : DEFAULT_PREVIEW_TEXT;
}

export const CHARS_PER_MINUTE = 1000;
export const PLAYBACK_RATES = [1.0, 1.25, 1.5, 1.75, 2.0, 0.75];

//=============================================================
// CLAUDE (ANTHROPIC) — MODELS + PRICING  [TP-13]
// ⚠️ VOLATILE: model identifiers and pricing change. Verified against
// Anthropic's pricing/model pages, June 2026. Re-confirm at build time.
//=============================================================
export const CLAUDE_MODELS = {
  haiku:  'claude-haiku-4-5-20251001',
  sonnet: 'claude-sonnet-4-6',
  opus:   'claude-opus-4-8',
};
// USD per 1,000,000 tokens, { in, out }. (Haiku 1/5, Sonnet 3/15, Opus 5/25.)
export const CLAUDE_PRICING = {
  [CLAUDE_MODELS.haiku]:  { in: 1.00,  out: 5.00 },
  [CLAUDE_MODELS.sonnet]: { in: 3.00,  out: 15.00 },
  [CLAUDE_MODELS.opus]:   { in: 5.00,  out: 25.00 },
};
export function claudeCost(model, inputTokens, outputTokens) {
  const p = CLAUDE_PRICING[model] || CLAUDE_PRICING[CLAUDE_MODELS.sonnet];
  return ((inputTokens || 0) * p.in + (outputTokens || 0) * p.out) / 1_000_000;
}
