import {
  dbAddItem, dbGetAllItems, dbGetDomain, dbGetTopic, dbPutTopic, makeLesson, uuid,
} from './db.js';
import { callClaude } from './api.js';
import { generateLessonText } from './engine.js';
import { getAnthropicKey } from './keys.js';
import { logCost } from './cost.js';
import { CLAUDE_MODELS, claudeCost } from './constants.js';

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
  const parsed = JSON.parse(unfenced);
  if (!parsed || typeof parsed !== 'object') throw new Error('Syllabus response was not an object');
  return parsed;
}

export async function generateSyllabusDraft({
  prompt, domainId = null, lessonCount = 6, depth = 'standard', targetMinutes = 8,
}) {
  if (!getAnthropicKey()) throw new Error('NO_ANTHROPIC_KEY');
  const domain = domainId ? await dbGetDomain(domainId) : null;
  const count = Math.min(12, Math.max(2, Number(lessonCount) || 6));
  const minutes = Math.min(30, Math.max(3, Number(targetMinutes) || 8));
  const system =
    'You design coherent listening-first curricula. Return only valid JSON with this exact shape: ' +
    '{"name":"short topic name","description":"two or three sentence course purpose",' +
    '"slots":[{"title":"lesson title","brief":"two or three sentences describing what this lesson teaches and how it advances the sequence"}]}. ' +
    'Make the lessons cumulative, distinct, and substantive. Avoid filler, recap-only lessons, and vague titles.';
  const domainContext = domain
    ? `\nDomain: ${domain.name}\nDomain purpose: ${domain.purposeText || domain.seedPrompt || '(none)'}`
    : '';
  const user =
    `What the learner wants: ${prompt.trim()}${domainContext}\n` +
    `Create exactly ${count} lessons. Depth: ${depth}. Target listening time per lesson: about ${minutes} minutes.`;
  const model = CLAUDE_MODELS.sonnet;
  const { text, usage } = await callClaude({
    model,
    system,
    messages: [{ role: 'user', content: user }],
    maxTokens: 3000,
  });
  await logCost({
    operation: 'syllabus',
    model,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    estimatedCost: claudeCost(model, usage.input_tokens, usage.output_tokens),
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
      slots,
    }),
  };
}

function lessonPrompt({ topic, syllabus, slot }) {
  return [
    `Write lesson ${slot.position} of ${syllabus.slots.length}: "${slot.title}".`,
    `Lesson brief: ${slot.brief || 'Develop this lesson as the next useful step in the syllabus.'}`,
    `Course purpose: ${syllabus.description || topic.name}.`,
    `Depth: ${syllabus.depth}. Target listening time: about ${syllabus.targetMinutes} minutes.`,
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
  const text = await generateLessonText({
    prompt: lessonPrompt({ topic, syllabus, slot }),
    topicId: topic.id,
    useOpus: false,
  });
  const lesson = makeLesson({
    title: slot.title,
    text,
    status: 'draft',
    topicId: topic.id,
    domainId: topic.domainId || null,
    sourceThreadId: null,
    syllabusSlotId: slot.id,
    position: slot.position,
    previousLessonIds,
  });
  await dbAddItem(lesson);
  slot.lessonId = lesson.id;
  topic.syllabus = syllabus;
  await dbPutTopic(topic);
  return lesson;
}
