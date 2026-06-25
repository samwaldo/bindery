import { uuid, dbAddItem, dbGetAll, dbGetOne, dbPutInto, dbGetTopic, makeLesson } from './db.js';
import { callClaude, generateChatReply } from './engine.js';
import { logCost } from './cost.js';
import { CLAUDE_MODELS, claudeCost } from './constants.js';
import { extractTitle } from './format.js';

export const RECENT_CHAT_WINDOW = 10;

export function makeThread(fields = {}) {
  const now = new Date().toISOString();
  return {
    id: fields.id || uuid(),
    name: fields.name || 'New conversation',
    attachedTo: fields.attachedTo !== undefined ? fields.attachedTo : null,
    parentThreadId: fields.parentThreadId || null,
    contributesToParent: fields.contributesToParent !== undefined ? fields.contributesToParent : null,
    forkedFromMessageId: fields.forkedFromMessageId || null,
    summary: fields.summary || null,
    lastSummarizedAt: fields.lastSummarizedAt || null,
    lastMessageAt: fields.lastMessageAt || now,
    archivedAt: fields.archivedAt || null,
    deletedAt: fields.deletedAt || null,
    createdAt: fields.createdAt || now,
    updatedAt: fields.updatedAt || now,
  };
}

export function makeMessage(fields = {}) {
  const now = new Date().toISOString();
  return {
    id: fields.id || uuid(),
    threadId: fields.threadId,
    role: fields.role || 'user',
    content: fields.content || '',
    generatedLessonId: fields.generatedLessonId || null,
    forkedThreadId: fields.forkedThreadId || null,
    createdAt: fields.createdAt || now,
  };
}

function sameAttachment(a, b) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.type === b.type && a.id === b.id;
}

export function topicAttachment(topicId) {
  return topicId ? { type: 'topic', id: topicId } : null;
}

export async function listThreadsForAttachment(attachedTo) {
  return (await dbGetAll('threads'))
    .filter(t => !t.archivedAt && !t.deletedAt && sameAttachment(t.attachedTo || null, attachedTo || null))
    .sort((a, b) => (b.lastMessageAt || b.createdAt || '').localeCompare(a.lastMessageAt || a.createdAt || ''));
}

export async function getRecentThreadForAttachment(attachedTo) {
  const threads = await listThreadsForAttachment(attachedTo);
  return threads[0] || null;
}

export async function getMessagesForThread(threadId) {
  if (!threadId) return [];
  return (await dbGetAll('messages'))
    .filter(m => m.threadId === threadId)
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

function titleFromText(text) {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'New conversation';
  return clean.length > 54 ? clean.slice(0, 51).trimEnd() + '...' : clean;
}

export async function createThreadForContext({ topicId = null, firstMessage = '' } = {}) {
  const thread = makeThread({
    name: titleFromText(firstMessage),
    attachedTo: topicAttachment(topicId),
  });
  await dbPutInto('threads', thread);
  return thread;
}

function makeThreadForContext({ topicId = null, firstMessage = '' } = {}) {
  return makeThread({
    name: titleFromText(firstMessage),
    attachedTo: topicAttachment(topicId),
  });
}

async function resolveDomainId(topicId, domainId) {
  if (domainId) return domainId;
  if (!topicId) return null;
  const topic = await dbGetTopic(topicId);
  return topic?.domainId || null;
}

export function fallbackLessonTitle(text) {
  const title = extractTitle(text || '').replace(/^["'`]|["'`]$/g, '').trim();
  return title || 'Chat lesson';
}

async function suggestLessonTitle({ text, threadId, topicId, domainId }) {
  try {
    const model = CLAUDE_MODELS.haiku;
    const { text: raw, usage } = await callClaude({
      model,
      system: 'Generate a concise lesson title from a chat answer. Return only the title, no quotes, no punctuation flourish.',
      messages: [{ role: 'user', content: (text || '').slice(0, 2500) }],
      maxTokens: 40,
    });
    await logCost({
      operation: 'title',
      model,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      estimatedCost: claudeCost(model, usage.input_tokens, usage.output_tokens),
      threadId,
      topicId: topicId || null,
      domainId: domainId || null,
    });
    const title = (raw || '').trim().replace(/^["'`]|["'`]$/g, '').replace(/[.!?]+$/, '').trim();
    return title || null;
  } catch {
    return null;
  }
}

export async function promoteMessageToLesson({ messageId, title: titleOverride = null } = {}) {
  if (!messageId) throw new Error('PROMOTE_REQUIRES_MESSAGE_ID');
  const message = await dbGetOne('messages', messageId);
  if (!message) throw new Error('MESSAGE_NOT_FOUND');
  if (message.role !== 'assistant') throw new Error('ONLY_ASSISTANT_MESSAGES_PROMOTE');
  if (message.generatedLessonId) {
    const existing = await dbGetOne('lessons', message.generatedLessonId);
    if (existing) return { lesson: existing, message, alreadyPromoted: true };
  }
  const text = (message.content || '').trim();
  if (!text) throw new Error('EMPTY_ASSISTANT_MESSAGE');

  const thread = await dbGetOne('threads', message.threadId);
  if (!thread) throw new Error('THREAD_NOT_FOUND');
  const topicId = thread.attachedTo?.type === 'topic' ? thread.attachedTo.id : null;
  const topic = topicId ? await dbGetTopic(topicId) : null;
  const domainId = topic?.domainId || null;
  const topicLessons = topicId
    ? (await dbGetAll('lessons')).filter(l => l.topicId === topicId && !l.archivedAt && !l.deletedAt)
    : [];
  const maxPosition = topicLessons.reduce((max, l) => Math.max(max, Number(l.position) || 0), 0);
  const title = (titleOverride && titleOverride.trim())
    || (await suggestLessonTitle({ text, threadId: thread.id, topicId, domainId }))
    || fallbackLessonTitle(text);

  const lesson = makeLesson({
    title,
    text,
    status: 'draft',
    topicId,
    domainId,
    sourceThreadId: thread.id,
    position: topicId ? maxPosition + 1 : null,
  });
  await dbAddItem(lesson);
  message.generatedLessonId = lesson.id;
  await dbPutInto('messages', message);
  return { lesson, message, alreadyPromoted: false };
}

export async function sendChatMessage({ threadId = null, topicId = null, domainId = null, content }) {
  const trimmed = (content || '').trim();
  if (!trimmed) throw new Error('EMPTY_CHAT_MESSAGE');

  let thread = threadId ? await dbGetOne('threads', threadId) : null;
  if (!thread) thread = makeThreadForContext({ topicId, firstMessage: trimmed });

  const effectiveDomainId = await resolveDomainId(topicId, domainId);
  const reply = await generateChatReply({
    threadId: thread.id,
    topicId: topicId || null,
    domainId: effectiveDomainId,
    userPrompt: trimmed,
  });

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const userMessage = makeMessage({ threadId: thread.id, role: 'user', content: trimmed, createdAt: now });
  await dbPutInto('messages', userMessage);

  const replyTime = new Date(Math.max(Date.now(), nowMs + 1)).toISOString();
  const assistantMessage = makeMessage({
    threadId: thread.id,
    role: 'assistant',
    content: reply || 'I could not generate a response.',
    createdAt: replyTime,
  });
  await dbPutInto('messages', assistantMessage);

  if (!thread.name || thread.name === 'New conversation') thread.name = titleFromText(trimmed);
  thread.lastMessageAt = replyTime;
  thread.updatedAt = replyTime;
  await dbPutInto('threads', thread);

  return { thread, userMessage, assistantMessage };
}
