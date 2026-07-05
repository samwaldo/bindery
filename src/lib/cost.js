// Cost logging to the `costLog` store. Ported verbatim from platen-tp13_1.html.
import { uuid, dbPutInto } from './db.js';
import { MODELS } from './constants.js';

// Records every billable API call. Fields follow platen-data-schema.md's
// costLog spec. operation uses the schema enum:
//   lesson_text | lesson_audio | summary_thread | summary_topic |
//   summary_domain | chat | title  (+ lesson_summary for lazy per-lesson
//   summaries, which the schema enum doesn't yet name).
// Fire-and-forget: a logging failure must never break a generation.
export async function logCost(entry) {
  try {
    const rec = {
      id: uuid(),
      timestamp: new Date().toISOString(),
      operation: entry.operation,
      provider: entry.provider || (String(entry.model || '').startsWith('claude-') ? 'anthropic' : 'openai'),
      model: entry.model,
      inputTokens: entry.inputTokens != null ? entry.inputTokens : null,
      outputTokens: entry.outputTokens != null ? entry.outputTokens : null,
      charsGenerated: entry.charsGenerated != null ? entry.charsGenerated : null,
      webSearchRequests: entry.webSearchRequests != null ? entry.webSearchRequests : 0,
      estimatedCost: entry.estimatedCost != null ? entry.estimatedCost : 0,
      lessonId: entry.lessonId || null,
      threadId: entry.threadId || null,
      topicId: entry.topicId || null,
      domainId: entry.domainId || null,
    };
    await dbPutInto('costLog', rec);
    return rec;
  } catch (e) {
    console.warn('costLog write failed (non-fatal):', e);
    return null;
  }
}

// Convenience for the three TTS paths. Uses the app's existing per-char formula.
export function logTtsCost({ model, chars, lessonId, topicId, domainId }) {
  const m = MODELS.find(x => x.id === model) || MODELS[0];
  const estimatedCost = (chars / 1000) * m.pricePerKChar;
  return logCost({
    operation: 'lesson_audio',
    model,
    charsGenerated: chars,
    estimatedCost,
    lessonId: lessonId || null,
    topicId: topicId || null,
    domainId: domainId || null,
  });
}
