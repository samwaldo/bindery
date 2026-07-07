// Pure aggregation helpers for the Domain / Topic / Lesson surfaces. DOM-free and
// rune-free so they can be unit-tested and shared across Home, Domain, Topic, and
// Library without duplicating the filter/sort logic.

export function isLive(rec) { return !!rec && !rec.archivedAt && !rec.deletedAt; }

export function topicsInDomain(topics, domainId) {
  return topics.filter(t => isLive(t) && t.domainId === domainId);
}

export function lessonsInTopic(lessons, topicId) {
  return lessons.filter(l => isLive(l) && l.topicId === topicId);
}

export function looseLessonsInDomain(lessons, domainId) {
  return lessons.filter(l => isLive(l) && l.topicId == null && l.domainId === domainId);
}

// Lessons ordered by position (nulls last), then createdAt — the canonical
// topic/lesson order used everywhere lessons are listed in sequence.
export function orderLessons(lessons) {
  return [...lessons].sort((a, b) => {
    const pa = a.position == null ? Infinity : a.position;
    const pb = b.position == null ? Infinity : b.position;
    if (pa !== pb) return pa - pb;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

export function topicStats(lessons, topicId) {
  const inTopic = lessonsInTopic(lessons, topicId);
  return {
    total: inTopic.length,
    played: inTopic.filter(l => l.lastPlayedAt).length,
    published: inTopic.filter(l => l.status === 'published').length,
    drafts: inTopic.filter(l => l.status !== 'published').length,
    listeningSeconds: inTopic.reduce((s, l) => s + (l.durationSeconds || 0), 0),
  };
}

export function domainStats(topics, lessons, domainId) {
  const dTopics = topicsInDomain(topics, domainId);
  const ids = new Set(dTopics.map(t => t.id));
  const dLessons = lessons.filter(l => isLive(l) && (ids.has(l.topicId) || (l.topicId == null && l.domainId === domainId)));
  return {
    topics: dTopics.length,
    lessons: dLessons.length,
    played: dLessons.filter(l => l.lastPlayedAt).length,
    published: dLessons.filter(l => l.status === 'published').length,
    listeningSeconds: dLessons.reduce((s, l) => s + (l.durationSeconds || 0), 0),
  };
}

// Unfiled = no topic. These are the loose, one-off lessons (the old "Inbox").
export function unfiledLessons(lessons) {
  return lessons.filter(l => isLive(l) && l.topicId == null);
}
