// Shared configuration constants. Ported verbatim from platen-tp13_1.html.
// Pure data + provider cost helpers; no DOM, no side effects.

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
// Anthropic's pricing/model pages, July 2026. Re-confirm at build time.
//=============================================================
export const CLAUDE_MODELS = {
  haiku:  'claude-haiku-4-5-20251001',
  sonnet: 'claude-sonnet-4-6',
  sonnet5: 'claude-sonnet-5',
  opus:   'claude-opus-4-8',
};
export const OPENAI_MODELS = {
  flagship: 'gpt-5.5',
  mini: 'gpt-5.4-mini',
};
export const AUTHORING_MODELS = [
  {
    id: CLAUDE_MODELS.sonnet5,
    provider: 'anthropic',
    label: 'Sonnet 5',
    shortLabel: 'Sonnet 5',
    desc: 'Balanced · recommended',
    costRange: '~$0.01–0.03',
    syllabusCostRange: '~$0.01–0.02',
  },
  {
    id: CLAUDE_MODELS.opus,
    provider: 'anthropic',
    label: 'Opus 4.8',
    shortLabel: 'Opus 4.8',
    desc: 'Deepest reasoning · slower',
    costRange: '~$0.03–0.06',
    syllabusCostRange: '~$0.02–0.04',
  },
  {
    id: OPENAI_MODELS.flagship,
    provider: 'openai',
    label: 'GPT-5.5',
    shortLabel: 'GPT-5.5',
    desc: 'OpenAI flagship',
    costRange: '~$0.04–0.07',
    syllabusCostRange: '~$0.02–0.05',
  },
  {
    id: OPENAI_MODELS.mini,
    provider: 'openai',
    label: 'GPT-5.4 mini',
    shortLabel: 'GPT-5.4 mini',
    desc: 'Fastest · economical',
    costRange: '~$0.01',
    syllabusCostRange: '<$0.01',
  },
];
export const DEFAULT_AUTHORING_MODEL = CLAUDE_MODELS.sonnet5;
export const WEB_SEARCH_COST_PER_USE = 0.01;

// USD per 1,000,000 tokens, { in, out }.
export const CLAUDE_PRICING = {
  [CLAUDE_MODELS.haiku]:  { in: 1.00,  out: 5.00 },
  [CLAUDE_MODELS.sonnet]: { in: 3.00,  out: 15.00 },
  [CLAUDE_MODELS.sonnet5]: { in: 3.00, out: 15.00 },
  [CLAUDE_MODELS.opus]:   { in: 5.00,  out: 25.00 },
};
export const OPENAI_PRICING = {
  [OPENAI_MODELS.flagship]: { in: 5.00, out: 30.00 },
  [OPENAI_MODELS.mini]: { in: 0.75, out: 4.50 },
};

export function claudePricing(model, at = new Date()) {
  if (model === CLAUDE_MODELS.sonnet5 && at < new Date('2026-09-01T00:00:00Z')) {
    return { in: 2.00, out: 10.00 };
  }
  return CLAUDE_PRICING[model] || CLAUDE_PRICING[CLAUDE_MODELS.sonnet];
}

export function claudeCost(model, inputTokens, outputTokens, options = {}) {
  const p = claudePricing(model, options.at);
  const tokenCost = ((inputTokens || 0) * p.in + (outputTokens || 0) * p.out) / 1_000_000;
  return tokenCost + ((options.webSearchRequests || 0) * WEB_SEARCH_COST_PER_USE);
}

export function authoringCost(model, inputTokens, outputTokens, options = {}) {
  if (OPENAI_PRICING[model]) {
    const p = OPENAI_PRICING[model];
    const tokenCost = ((inputTokens || 0) * p.in + (outputTokens || 0) * p.out) / 1_000_000;
    return tokenCost + ((options.webSearchRequests || 0) * WEB_SEARCH_COST_PER_USE);
  }
  return claudeCost(model, inputTokens, outputTokens, options);
}

export function authoringModelLabel(model) {
  return AUTHORING_MODELS.find(option => option.id === model)?.shortLabel
    || (model === CLAUDE_MODELS.haiku ? 'Haiku 4.5' : model || 'Claude');
}

export const claudeModelLabel = authoringModelLabel;
