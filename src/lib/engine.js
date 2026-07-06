// LLM engine. Ported verbatim from platen-tp13_1.html, per
// platen-context-engine-design.md. Prompts, context composition, lesson +
// summary generation, dormant thread/topic/domain summaries, dev hooks.
import {
  dbGetTopic, dbGetOne, dbGetAll, dbGetAllItems, dbGetAllTopics,
  dbUpdateItem, dbPutInto, dbPutTopic,
} from './db.js';
import { callClaude, callOpenAIText } from './api.js';
import { logCost } from './cost.js';
import {
  AUTHORING_MODELS, CLAUDE_MODELS, DEFAULT_AUTHORING_MODEL, authoringCost, claudeCost,
} from './constants.js';

export { callClaude }; // re-exported for the dev hook / convenience

// --- Prompts (verbatim; light-touch by design) ---
export const PROMPTS = {
  lessonAudioSteer:
    "You're writing a lesson meant to be listened to as audio, not read on a page. " +
    "Write natural spoken prose — no bullet points, headers, numbered lists, or other " +
    "visual formatting. Use smooth transitions and verbal signposting where it helps the " +
    "ear follow along. Spell out anything that would otherwise rely on being seen. Beyond " +
    "that, write as clearly and substantively as you naturally would. Before returning the " +
    "script, silently check that it has a purposeful opening, a cumulative explanation, useful " +
    "examples, and a satisfying close. Return only the finished spoken script.",
  lessonSummary:
    "Summarize this lesson in 1-2 sentences for use as context when generating later lessons. " +
    "Just the summary, no preamble.",
  threadSummary:
    "You keep a running summary of an ongoing tutoring conversation so a later session can pick " +
    "it up smoothly. Capture what's being discussed, anything concluded, and anything genuinely " +
    "left open — but only what's actually useful. Keep it concise. Don't pad it, and don't force " +
    "structure that isn't there. Return just the updated summary.",
  topicSummary:
    "You summarize a learning topic so it can serve as context for generating future lessons and " +
    "answering questions within it. Capture what's been covered and where the learner's attention " +
    "is. Keep it tight and useful — no filler. Return just the summary.",
  domainSummary:
    "You maintain a high-level memory of a learning domain that spans several topics. Capture what " +
    "the learner is working on, what they already know, recurring themes, and any useful connections " +
    "across topics — the things worth remembering when helping them anywhere in this domain. Keep it " +
    "concise and genuinely useful; don't manufacture structure or reach for content that isn't there. " +
    "Return just the updated memory.",
  chatTutor:
    "You're a helpful tutor in an ongoing conversation with a learner. Answer clearly and " +
    "substantively, building on what's already been discussed without over-repeating it. Write in " +
    "connected, natural spoken prose that can be developed into an audio lesson: avoid headings, " +
    "bullet points, numbered lists, tables, markdown formatting, and short list fragments. When " +
    "several ideas matter, explain each with context and use verbal transitions so the listener can " +
    "follow without seeing the page.",
};

export function makeResearchTools(enabled) {
  if (!enabled) return undefined;
  return [{
    type: 'web_search_20260318',
    name: 'web_search',
    max_uses: 3,
    allowed_callers: ['direct'],
  }];
}

export async function callAuthoringModel({ model, system, messages, maxTokens, research = false }) {
  if (String(model).startsWith('gpt-')) {
    return callOpenAIText({ model, system, messages, maxTokens, webSearch: research });
  }
  return callClaude({
    model,
    system,
    messages,
    maxTokens,
    tools: makeResearchTools(research),
  });
}

// --- contextMode resolution (engine design rules) ---
export async function resolveContextMode(mode, { topicId, domainId }) {
  if (mode && mode !== 'universal') return mode; // explicit clean/topic/domain wins
  if (topicId) {
    const topic = await dbGetTopic(topicId);
    if (topic && topic.domainId) return 'domain';
    return 'topic';
  }
  if (domainId) return 'domain';
  return 'clean';
}

// Gather prior-lesson summaries for the topic branch. For an appended lesson
// (beforePosition null) that's all existing lessons. Capped at the ~10 most
// recent by position. Lazily generates + stores any missing summary.
export async function gatherPriorLessonSummaries(topicId, beforePosition) {
  const lessons = (await dbGetAllItems())
    .filter(l => l.topicId === topicId && !l.archivedAt && !l.deletedAt);
  const pos = l => (l.position == null ? Infinity : l.position);
  let prior = (beforePosition != null) ? lessons.filter(l => pos(l) < beforePosition) : lessons;
  prior.sort((a, b) => pos(a) - pos(b));
  const capped = prior.slice(-10); // ~10 most recent by position
  const summaries = [];
  for (const l of capped) {
    let sum = l.generatedSummary;
    if (!sum) sum = await generateLessonSummary(l); // lazy, stores back
    if (sum) summaries.push(sum);
  }
  return summaries;
}

// --- composeContext — assembles { system, messages, model } ---
export async function composeContext({ operation, topicId, domainId, threadId, userPrompt, contextMode }) {
  const mode = await resolveContextMode(contextMode, { topicId, domainId });
  let topicForContext = null;
  let effectiveDomainId = domainId || null;
  if (topicId) {
    topicForContext = await dbGetTopic(topicId);
    if (!effectiveDomainId && topicForContext && topicForContext.domainId) effectiveDomainId = topicForContext.domainId;
  }

  if (operation === 'lesson') {
    let system = PROMPTS.lessonAudioSteer;
    const includeTopic = (mode === 'topic' || mode === 'domain');
    const includeDomain = (mode === 'domain');
    if (includeTopic && topicId) {
      const topic = topicForContext || await dbGetTopic(topicId);
      if (topic) {
        const descPart = topic.syllabus && topic.syllabus.description
          ? ` (${topic.syllabus.description})` : '';
        let line = `\n\nThis lesson is part of the topic "${topic.name}"${descPart}.`;
        const priorSummaries = await gatherPriorLessonSummaries(topicId, null);
        if (priorSummaries.length) {
          line += ` The learner has already heard these earlier lessons:\n`
            + priorSummaries.map(s => `- ${s}`).join('\n')
            + `\nBuild on that without over-repeating it.`;
        }
        system += line;
      }
    }
    if (includeDomain && effectiveDomainId) {
      const domain = await dbGetOne('domains', effectiveDomainId);
      if (domain && domain.summary) {
        system += `\n\nBackground on this learner and what they're working on: ${domain.summary}.`;
      }
    }
    return { system, messages: [{ role: 'user', content: userPrompt || '' }], model: CLAUDE_MODELS.sonnet };
  }

  if (operation === 'summary_thread') {
    const thread = threadId ? await dbGetOne('threads', threadId) : null;
    const existing = (thread && thread.summary) ? thread.summary : '(none yet)';
    const allMsgs = (await dbGetAll('messages'))
      .filter(m => m.threadId === threadId)
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    const since = thread && thread.lastSummarizedAt;
    const newMsgs = since ? allMsgs.filter(m => (m.createdAt || '') > since) : allMsgs;
    const transcript = newMsgs.map(m => `${m.role}: ${m.content}`).join('\n') || '(none)';
    const user = `Summary so far:\n${existing}\n\nNew messages since:\n${transcript}\n\nProduce the updated summary.`;
    return { system: PROMPTS.threadSummary, messages: [{ role: 'user', content: user }], model: CLAUDE_MODELS.haiku };
  }

  if (operation === 'summary_topic') {
    const topic = topicId ? await dbGetTopic(topicId) : null;
    const lessons = (await dbGetAllItems())
      .filter(l => l.topicId === topicId && !l.archivedAt && !l.deletedAt)
      .sort((a, b) => (a.position == null ? Infinity : a.position) - (b.position == null ? Infinity : b.position));
    const perLesson = lessons.map(l => `- ${l.title}: ${l.generatedSummary || '(no summary yet)'}`).join('\n') || '(none)';
    const syllabus = (topic && topic.syllabus && topic.syllabus.description) ? topic.syllabus.description : '(none)';
    const user = `Topic: ${topic ? topic.name : ''}\nSyllabus: ${syllabus}\nLessons so far:\n${perLesson}\n\nProduce the topic summary.`;
    return { system: PROMPTS.topicSummary, messages: [{ role: 'user', content: user }], model: CLAUDE_MODELS.haiku };
  }

  if (operation === 'summary_domain') {
    const domain = domainId ? await dbGetOne('domains', domainId) : null;
    const topics = (await dbGetAllTopics()).filter(t => t.domainId === domainId && !t.archivedAt && !t.deletedAt);
    const topicLines = topics.map(t => `- ${t.name}: ${t.summary || '(no summary yet)'}`).join('\n') || '(none)';
    const threads = (await dbGetAll('threads')).filter(t =>
      t.attachedTo && !t.archivedAt && !t.deletedAt && (
        (t.attachedTo.type === 'domain' && t.attachedTo.id === domainId) ||
        (t.attachedTo.type === 'topic' && topics.some(tp => tp.id === t.attachedTo.id))
      ));
    const recentThreads = threads
      .sort((a, b) => (b.lastMessageAt || '').localeCompare(a.lastMessageAt || ''))
      .slice(0, 5)
      .map(t => `- ${t.name || 'thread'}: ${t.summary || '(no summary)'}`).join('\n') || '(none)';
    const existing = (domain && domain.summary) ? domain.summary : '(none yet)';
    const user = `Domain: ${domain ? domain.name : ''}\nPurpose: ${(domain && domain.purposeText) || ''}\n`
      + `Memory so far:\n${existing}\nTopics and where they stand:\n${topicLines}\n`
      + `Recent activity:\n${recentThreads}\n\nProduce the updated domain memory.`;
    return { system: PROMPTS.domainSummary, messages: [{ role: 'user', content: user }], model: CLAUDE_MODELS.sonnet };
  }

  if (operation === 'chat') {
    let system = PROMPTS.chatTutor;
    if (mode === 'domain' && effectiveDomainId) {
      const domain = await dbGetOne('domains', effectiveDomainId);
      if (domain && domain.summary) system += `\n\nBackground on this learner: ${domain.summary}.`;
    }
    if ((mode === 'topic' || mode === 'domain') && topicId) {
      const topic = topicForContext || await dbGetTopic(topicId);
      if (topic && topic.summary) system += `\n\nCurrent topic "${topic.name}": ${topic.summary}.`;
    }
    let recentMsgs = [];
    if (threadId) {
      const thread = await dbGetOne('threads', threadId);
      if (thread && thread.summary) system += `\n\nEarlier in this conversation: ${thread.summary}.`;
      recentMsgs = (await dbGetAll('messages'))
        .filter(m => m.threadId === threadId)
        .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
        .slice(-10)
        .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
    }
    const messages = [...recentMsgs];
    if (userPrompt) messages.push({ role: 'user', content: userPrompt });
    return { system, messages, model: CLAUDE_MODELS.sonnet };
  }

  throw new Error(`composeContext: unknown operation "${operation}"`);
}

// --- generation functions (thin wrappers over compose + call) ---

// LIVE: what "Draft with AI" calls.
export async function generateLessonText({
  prompt, topicId, useOpus = false, model = null, research = false, includeMetadata = false,
}) {
  const topic = topicId ? await dbGetTopic(topicId) : null;
  const domainId = topic?.domainId || null;
  const composed = await composeContext({ operation: 'lesson', topicId, domainId, userPrompt: prompt, contextMode: 'universal' });
  const requestedModel = model || (useOpus ? CLAUDE_MODELS.opus : DEFAULT_AUTHORING_MODEL);
  const selectedModel = AUTHORING_MODELS.some(option => option.id === requestedModel)
    ? requestedModel
    : DEFAULT_AUTHORING_MODEL;
  const system = research
    ? `${composed.system}\n\nUse web research when it improves factual accuracy or currency. Keep citations out of the spoken script; source links are displayed separately.`
    : composed.system;
  const { text, usage, sources } = await callAuthoringModel({
    model: selectedModel,
    system,
    messages: composed.messages,
    maxTokens: 4096,
    research,
  });
  await logCost({
    operation: 'lesson_text', model: selectedModel,
    inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
    webSearchRequests: usage.web_search_requests,
    estimatedCost: authoringCost(selectedModel, usage.input_tokens, usage.output_tokens, {
      webSearchRequests: usage.web_search_requests,
    }),
    topicId: topicId || null,
    domainId,
  });
  const trimmed = (text || '').trim();
  return includeMetadata ? { text: trimmed, sources, model: selectedModel } : trimmed;
}

// LIVE (lazy): short summary of a lesson, stored back for prior-lesson context.
export async function generateLessonSummary(lesson) {
  const model = CLAUDE_MODELS.haiku;
  const { text, usage } = await callClaude({
    model, system: PROMPTS.lessonSummary,
    messages: [{ role: 'user', content: lesson.text || '' }],
    maxTokens: 256,
  });
  await logCost({
    operation: 'lesson_summary', model,
    inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
    estimatedCost: claudeCost(model, usage.input_tokens, usage.output_tokens),
    lessonId: lesson.id || null, topicId: lesson.topicId || null,
  });
  const summary = (text || '').trim();
  if (summary) {
    lesson.generatedSummary = summary;
    await dbUpdateItem(lesson); // persist back onto the lesson record
  }
  return summary;
}

// DORMANT (built + testable; no auto-trigger until TP-16).
export async function generateThreadSummary(threadId) {
  const composed = await composeContext({ operation: 'summary_thread', threadId, contextMode: 'clean' });
  const { text, usage } = await callClaude({ model: composed.model, system: composed.system, messages: composed.messages, maxTokens: 1024 });
  await logCost({
    operation: 'summary_thread', model: composed.model,
    inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
    estimatedCost: claudeCost(composed.model, usage.input_tokens, usage.output_tokens),
    threadId,
  });
  const summary = (text || '').trim();
  if (summary) {
    const thread = await dbGetOne('threads', threadId);
    if (thread) {
      thread.summary = summary;
      const msgs = (await dbGetAll('messages'))
        .filter(m => m.threadId === threadId)
        .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
      if (msgs.length) thread.lastSummarizedAt = msgs[msgs.length - 1].createdAt; // advance watermark
      thread.updatedAt = new Date().toISOString();
      await dbPutInto('threads', thread);
    }
  }
  return summary;
}

export async function generateTopicSummary(topicId) {
  const composed = await composeContext({ operation: 'summary_topic', topicId, contextMode: 'clean' });
  const { text, usage } = await callClaude({ model: composed.model, system: composed.system, messages: composed.messages, maxTokens: 1024 });
  await logCost({
    operation: 'summary_topic', model: composed.model,
    inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
    estimatedCost: claudeCost(composed.model, usage.input_tokens, usage.output_tokens),
    topicId,
  });
  const summary = (text || '').trim();
  if (summary) {
    const t = await dbGetTopic(topicId);
    if (t) { t.summary = summary; await dbPutTopic(t); }
  }
  return summary;
}

export async function generateDomainSummary(domainId) {
  const composed = await composeContext({ operation: 'summary_domain', domainId, contextMode: 'domain' });
  const { text, usage } = await callClaude({ model: composed.model, system: composed.system, messages: composed.messages, maxTokens: 1500 });
  await logCost({
    operation: 'summary_domain', model: composed.model,
    inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
    estimatedCost: claudeCost(composed.model, usage.input_tokens, usage.output_tokens),
    domainId,
  });
  const summary = (text || '').trim();
  if (summary) {
    const d = await dbGetOne('domains', domainId);
    if (d) { d.summary = summary; d.updatedAt = new Date().toISOString(); await dbPutInto('domains', d); }
  }
  return summary;
}

export async function generateChatReply({ threadId, topicId = null, domainId = null, userPrompt = null }) {
  const composed = await composeContext({
    operation: 'chat',
    topicId,
    domainId,
    threadId,
    userPrompt,
    contextMode: topicId || domainId ? 'universal' : 'clean',
  });
  const { text, usage } = await callClaude({
    model: composed.model,
    system: composed.system,
    messages: composed.messages,
    maxTokens: 2048,
  });
  await logCost({
    operation: 'chat',
    model: composed.model,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    estimatedCost: claudeCost(composed.model, usage.input_tokens, usage.output_tokens),
    threadId,
    topicId: topicId || null,
    domainId: domainId || null,
  });
  return (text || '').trim();
}

// --- Dev hook: console-testable handles for the dormant pieces.
//     Guarded so the module imports cleanly under Node (no window). ---
export function installDevHooks() {
  if (typeof window === 'undefined') return;
  window.platenDev = {
    callClaude, composeContext,
    generateLessonText, generateLessonSummary,
    generateThreadSummary, generateTopicSummary, generateDomainSummary, generateChatReply,
    logCost,
    dumpCostLog: async () => { const rows = await dbGetAll('costLog'); console.table(rows); return rows; },
  };
}
// Attach immediately on import in a browser (preserves TP-13.1 behavior where
// window.platenDev exists as soon as the script runs).
installDevHooks();
