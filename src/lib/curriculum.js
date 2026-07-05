import {
  dbAddItem, dbGetAllItems, dbGetDomain, dbGetTopic, dbPutTopic, makeLesson, uuid,
} from './db.js';
import { callClaude } from './api.js';
import { generateLessonText, makeResearchTools } from './engine.js';
import { getAnthropicKey } from './keys.js';
import { logCost } from './cost.js';
import {
  CLAUDE_AUTHORING_MODELS, CLAUDE_MODELS, DEFAULT_AUTHORING_MODEL, claudeCost,
} from './constants.js';

export const SYLLABUS_DEPTHS = [
  { id: 'overview', label: 'Overview' },
  { id: 'standard', label: 'Standard' },
  { id: 'deep', label: 'Deep' },
];

export function makeSyllabusSlot(fields = {}, index = 0) {
  return {
    id: fields.id || uuid(),
    title: String(fields.title || `Lesson ${index + 1}`).trim(),
    brief: String(fields.brief || '').trim(),
    position: fields.position != null ? fields.position : index + 1,
    lessonId: fields.lessonId || null,
  };
}

export function normalizeSyllabus(raw) {
  const syllabus = raw && typeof raw === 'object' ? raw : {};
  const depth = SYLLABUS_DEPTHS.some(d => d.id === syllabus.depth) ? syllabus.depth : 'standard';
  const validModel = model => CLAUDE_AUTHORING_MODELS.some(option => option.id === model);
  const targetMinutes = Math.min(30, Math.max(3, Number(syllabus.targetMinutes) || 8));
  const slots = Array.isArray(syllabus.slots)
    ? syllabus.slots.filter(slot => slot && typeof slot === 'object')
      .map((slot, index) => makeSyllabusSlot(slot, index))
      .sort((a, b) => a.position - b.position)
      .map((slot, index) => ({ ...slot, position: index + 1 }))
    : [];
  return {
    description: String(syllabus.description || '').trim(),
    depth,
    targetMinutes,
    syllabusModel: validModel(syllabus.syllabusModel) ? syllabus.syllabusModel : CLAUDE_MODELS.sonnet,
    lessonModel: validModel(syllabus.lessonModel) ? syllabus.lessonModel : CLAUDE_MODELS.sonnet,
    researchEnabled: syllabus.researchEnabled === true,
    sources: normalizeSources(syllabus.sources),
    slots,
  };
}

export function makeSyllabus(fields = {}) {
  return normalizeSyllabus(fields);
}

function parseSyllabusJson(text) {
  const trimmed = (text || '').trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  let parsed;
  try {
    parsed = JSON.parse(unfenced);
  } catch {
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('Syllabus response was not valid JSON');
    parsed = JSON.parse(unfenced.slice(start, end + 1));
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('Syllabus response was not an object');
  return parsed;
}

function normalizeSources(sources) {
  if (!Array.isArray(sources)) return [];
  const seen = new Set();
  return sources
    .filter(source => source && typeof source.url === 'string' && source.url.startsWith('http'))
    .filter(source => {
      if (seen.has(source.url)) return false;
      seen.add(source.url);
      return true;
    })
    .map(source => ({ url: source.url, title: String(source.title || source.url) }));
}

export async function generateSyllabusDraft({
  prompt,
  domainId = null,
  lessonCount = 6,
  depth = 'standard',
  targetMinutes = 8,
  syllabusModel = DEFAULT_AUTHORING_MODEL,
  lessonModel = DEFAULT_AUTHORING_MODEL,
  researchEnabled = false,
}) {
  if (!getAnthropicKey()) throw new Error('NO_ANTHROPIC_KEY');
  const domain = domainId ? await dbGetDomain(domainId) : null;
  const count = Math.min(12, Math.max(2, Number(lessonCount) || 6));
  const minutes = Math.min(30, Math.max(3, Number(targetMinutes) || 8));
  const system =
    'You design coherent listening-first curricula. Return only valid JSON with this exact shape: ' +
    '{"name":"short topic name","description":"two or three sentence course purpose",' +
    '"slots":[{"title":"lesson title","brief":"two or three sentences describing what this lesson teaches and how it advances the sequence"}]}. ' +
    'Make the lessons cumulative, distinct, and substantive. Avoid filler, recap-only lessons, and vague titles. ' +
    'Silently check the sequence for missing foundations, repetition, and an appropriate progression before returning the JSON.';
  const domainContext = domain
    ? `\nDomain: ${domain.name}\nDomain purpose: ${domain.purposeText || domain.seedPrompt || '(none)'}`
    : '';
  const user =
    `What the learner wants: ${prompt.trim()}${domainContext}\n` +
    `Create exactly ${count} lessons. Depth: ${depth}. Target listening time per lesson: about ${minutes} minutes.` +
    (researchEnabled ? '\nUse current web research where it materially improves accuracy, coverage, or sequencing.' : '');
  const validModel = CLAUDE_AUTHORING_MODELS.some(option => option.id === syllabusModel)
    ? syllabusModel
    : DEFAULT_AUTHORING_MODEL;
  const { text, usage, sources } = await callClaude({
    model: validModel,
    system,
    messages: [{ role: 'user', content: user }],
    maxTokens: 3000,
    tools: makeResearchTools(researchEnabled),
  });
  await logCost({
    operation: 'syllabus',
    model: validModel,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    webSearchRequests: usage.web_search_requests,
    estimatedCost: claudeCost(validModel, usage.input_tokens, usage.output_tokens, {
      webSearchRequests: usage.web_search_requests,
    }),
    domainId,
  });
  const parsed = parseSyllabusJson(text);
  const slots = Array.isArray(parsed.slots) ? parsed.slots.slice(0, count) : [];
  if (!slots.length) throw new Error('The syllabus did not include any lessons');
  return {
    name: (parsed.name || '').trim() || 'New topic',
    syllabus: makeSyllabus({
      description: parsed.description || prompt,
      depth,
      targetMinutes: minutes,
      syllabusModel: validModel,
      lessonModel: CLAUDE_AUTHORING_MODELS.some(option => option.id === lessonModel)
        ? lessonModel
        : DEFAULT_AUTHORING_MODEL,
      researchEnabled,
      sources,
      slots,
    }),
  };
}

function lessonPrompt({ topic, syllabus, slot }) {
  const targetWords = Math.round(syllabus.targetMinutes * 140);
  const lowerWords = Math.round(targetWords * 0.85);
  const upperWords = Math.round(targetWords * 1.15);
  return [
    `Write lesson ${slot.position} of ${syllabus.slots.length}: "${slot.title}".`,
    `Lesson brief: ${slot.brief || 'Develop this lesson as the next useful step in the syllabus.'}`,
    `Course purpose: ${syllabus.description || topic.name}.`,
    `Depth: ${syllabus.depth}. Target listening time: about ${syllabus.targetMinutes} minutes.`,
    `Aim for roughly ${lowerWords}-${upperWords} words of connected spoken prose.`,
    'Produce the complete lesson script. It must stand on its own while advancing the sequence.',
  ].join('\n');
}

export async function buildLessonFromSlot({ topicId, slotId }) {
  const topic = await dbGetTopic(topicId);
  if (!topic) throw new Error('Topic not found');
  const syllabus = normalizeSyllabus(topic.syllabus);
  const slot = syllabus.slots.find(s => s.id === slotId);
  if (!slot) throw new Error('Syllabus lesson not found');
  if (slot.lessonId) {
    const existing = (await dbGetAllItems()).find(l => l.id === slot.lessonId);
    if (existing && existing.topicId === topic.id) return existing;
    slot.lessonId = null;
  }

  const lessons = await dbGetAllItems();
  const previousLessonIds = syllabus.slots
    .filter(s => s.position < slot.position && s.lessonId)
    .map(s => s.lessonId)
    .filter(id => lessons.some(l => l.id === id));
  const generated = await generateLessonText({
    prompt: lessonPrompt({ topic, syllabus, slot }),
    topicId: topic.id,
    model: syllabus.lessonModel,
    research: syllabus.researchEnabled,
    includeMetadata: true,
  });
  const lesson = makeLesson({
    title: slot.title,
    text: generated.text,
    status: 'draft',
    topicId: topic.id,
    domainId: topic.domainId || null,
    sourceThreadId: null,
    syllabusSlotId: slot.id,
    draftModel: generated.model,
    researchSources: generated.sources,
    position: slot.position,
    previousLessonIds,
  });
  await dbAddItem(lesson);
  slot.lessonId = lesson.id;
  topic.syllabus = syllabus;
  await dbPutTopic(topic);
  return lesson;
}
