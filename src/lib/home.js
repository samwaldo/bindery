import { normalizeSyllabus } from './curriculum.js';
import { isLive } from './stats.js';

export const HOME_PINNED_TOPICS_KEY = 'platen_home_pinned_topics';
export const HOME_TOPIC_LIMIT = 4;
export const HOME_LESSON_LIMIT = 4;
export const STARTER_LESSON_ID = 'example_lesson_prompts';

export function readPinnedTopicIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HOME_PINNED_TOPICS_KEY) || '[]');
    return Array.isArray(parsed)
      ? [...new Set(parsed.filter(id => typeof id === 'string' && id))]
      : [];
  } catch {
    return [];
  }
}

export function writePinnedTopicIds(ids) {
  const clean = [...new Set(ids.filter(id => typeof id === 'string' && id))]
    .slice(0, HOME_TOPIC_LIMIT);
  localStorage.setItem(HOME_PINNED_TOPICS_KEY, JSON.stringify(clean));
  return clean;
}

export function togglePinnedTopic(topicId, ids = readPinnedTopicIds()) {
  if (ids.includes(topicId)) return writePinnedTopicIds(ids.filter(id => id !== topicId));
  return writePinnedTopicIds([topicId, ...ids.filter(id => id !== topicId)]);
}

export function removePinnedTopic(topicId, ids = readPinnedTopicIds()) {
  return writePinnedTopicIds(ids.filter(id => id !== topicId));
}

export function homeListeningTopics(topics, lessons, pinnedIds = [], limit = HOME_TOPIC_LIMIT) {
  const liveTopics = topics.filter(isLive);
  const liveLessons = lessons.filter(isLive);
  const pinOrder = new Map(pinnedIds.map((id, index) => [id, index]));
  const records = liveTopics.map(topic => {
    const played = liveLessons
      .filter(lesson => lesson.topicId === topic.id && lesson.lastPlayedAt)
      .sort((a, b) => String(b.lastPlayedAt).localeCompare(String(a.lastPlayedAt)));
    return {
      topic,
      pinned: pinOrder.has(topic.id),
      lastPlayedAt: played[0]?.lastPlayedAt || null,
      lastPlayedLesson: played[0] || null,
    };
  });
  const pinned = records
    .filter(record => record.pinned)
    .sort((a, b) => pinOrder.get(a.topic.id) - pinOrder.get(b.topic.id));
  const recent = records
    .filter(record => !record.pinned && record.lastPlayedAt)
    .sort((a, b) => String(b.lastPlayedAt).localeCompare(String(a.lastPlayedAt)));
  return [...pinned, ...recent].slice(0, limit);
}

export function homeListeningLessons(lessons, limit = HOME_LESSON_LIMIT) {
  return lessons
    .filter(lesson => isLive(lesson) && lesson.status === 'published' && lesson.audioBlob)
    .sort((a, b) => {
      const aPlayed = a.lastPlayedAt || '';
      const bPlayed = b.lastPlayedAt || '';
      if (aPlayed || bPlayed) return String(bPlayed).localeCompare(String(aPlayed));
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    })
    .slice(0, limit);
}

export function starterLesson(lessons) {
  return lessons.find(lesson => lesson.id === STARTER_LESSON_ID && isLive(lesson))
    || lessons.find(lesson => isLive(lesson) && String(lesson.title || '').toLowerCase().includes('prompt'))
    || null;
}

function stampValue(value) {
  return value ? new Date(value).getTime() || 0 : 0;
}

function lessonActionStamp(lesson) {
  return Math.max(
    stampValue(lesson.lastPlayedAt),
    stampValue(lesson.updatedAt),
    stampValue(lesson.createdAt),
  );
}

export function recentDomains(domains, topics, lessons, limit = 3) {
  const liveTopics = topics.filter(isLive);
  const liveLessons = lessons.filter(isLive);
  return domains
    .filter(isLive)
    .map(domain => {
      const topicIds = new Set(liveTopics.filter(topic => topic.domainId === domain.id).map(topic => topic.id));
      const activity = Math.max(
        stampValue(domain.updatedAt || domain.createdAt),
        ...liveTopics.filter(topic => topic.domainId === domain.id).map(topic => stampValue(topic.updatedAt || topic.createdAt)),
        ...liveLessons
          .filter(lesson => lesson.domainId === domain.id || topicIds.has(lesson.topicId))
          .map(lessonActionStamp),
      );
      return { domain, activity };
    })
    .sort((a, b) => b.activity - a.activity || (a.domain.name || '').localeCompare(b.domain.name || ''))
    .slice(0, limit)
    .map(entry => entry.domain);
}

export function recentTopics(topics, lessons, limit = 3) {
  const liveLessons = lessons.filter(isLive);
  return topics
    .filter(isLive)
    .map(topic => {
      const activity = Math.max(
        stampValue(topic.updatedAt || topic.createdAt),
        ...liveLessons.filter(lesson => lesson.topicId === topic.id).map(lessonActionStamp),
      );
      return { topic, activity };
    })
    .sort((a, b) => b.activity - a.activity || (a.topic.name || '').localeCompare(b.topic.name || ''))
    .slice(0, limit)
    .map(entry => entry.topic);
}

export function homeBuildQueue(topics, lessons, limit = HOME_TOPIC_LIMIT) {
  const liveLessons = lessons.filter(isLive);
  return topics
    .filter(isLive)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .map(topic => {
      const syllabus = normalizeSyllabus(topic.syllabus);
      const topicLessons = liveLessons.filter(lesson => lesson.topicId === topic.id);
      const reviewLesson = topicLessons
        .filter(lesson => lesson.status !== 'published')
        .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity))[0];
      if (reviewLesson) {
        return {
          topic,
          lesson: reviewLesson,
          kind: 'review',
          label: 'Review draft',
          detail: reviewLesson.title,
        };
      }
      const nextSlot = syllabus.slots.find(slot => !slot.lessonId);
      if (nextSlot) {
        return {
          topic,
          lesson: null,
          kind: 'build',
          label: 'Build next lesson',
          detail: nextSlot.title,
        };
      }
      if (!syllabus.slots.length) {
        return {
          topic,
          lesson: null,
          kind: 'syllabus',
          label: 'Create syllabus',
          detail: 'Plan the lesson sequence',
        };
      }
      return null;
    })
    .filter(Boolean)
    .slice(0, limit);
}
