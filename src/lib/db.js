// IndexedDB v3 data layer. DB name 'platen' is preserved (data-shape
// identity); v3 adds domains + domain/source-thread backfills.

//=============================================================
// IDs + RECORD FACTORIES
//=============================================================
// crypto.randomUUID needs a secure context (https/localhost). Fall back so
// the app still works if opened from a file:// URL during local testing.
export function uuid() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {}
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

// Build a fully-shaped lesson record (schema v3). Audio fields are null until
// the lesson is rendered/published.
export function makeLesson(fields = {}) {
  const now = new Date().toISOString();
  const previousLessonIds = Array.isArray(fields.previousLessonIds)
    ? fields.previousLessonIds.map(id => String(id))
    : [];
  const researchSources = Array.isArray(fields.researchSources)
    ? fields.researchSources.map(source => ({
      url: source?.url || '',
      title: source?.title || source?.url || 'Source',
    })).filter(source => source.url || source.title)
    : [];
  return {
    id: fields.id || uuid(),
    title: fields.title || 'Untitled',
    text: fields.text || '',
    status: fields.status || 'draft', // 'draft' | 'published'
    topicId: fields.topicId !== undefined ? fields.topicId : null,
    domainId: fields.domainId !== undefined ? fields.domainId : null,
    sourceThreadId: fields.sourceThreadId !== undefined ? fields.sourceThreadId : null,
    syllabusSlotId: fields.syllabusSlotId !== undefined ? fields.syllabusSlotId : null,
    draftModel: fields.draftModel || null,
    researchSources,
    position: fields.position !== undefined ? fields.position : null,
    previousLessonIds,
    // audio (null when draft)
    audioBlob: fields.audioBlob || null,
    voice: fields.voice || null,
    model: fields.model || null,
    speed: fields.speed != null ? fields.speed : null,
    instructions: fields.instructions || null,
    durationSeconds: fields.durationSeconds != null ? fields.durationSeconds : null,
    generationSeconds: fields.generationSeconds != null ? fields.generationSeconds : null,
    fileSizeBytes: fields.fileSizeBytes != null ? fields.fileSizeBytes : null,
    audioRenderedAt: fields.audioRenderedAt || null,
    audioIsStale: fields.audioIsStale || false,
    // engagement
    lastPlayedAt: fields.lastPlayedAt || null,
    // derived
    generatedSummary: fields.generatedSummary || null,
    // organization (kept from TP-11; schema lists as future, harmless to store)
    starred: fields.starred || false,
    // lifecycle
    archivedAt: fields.archivedAt || null,
    deletedAt: fields.deletedAt || null,
    createdAt: fields.createdAt || now,
    updatedAt: fields.updatedAt || now,
  };
}

export function makeTopic(fields = {}) {
  const now = new Date().toISOString();
  return {
    id: fields.id || uuid(),
    name: fields.name || 'Untitled topic',
    domainId: fields.domainId !== undefined ? fields.domainId : null,
    syllabus: fields.syllabus || null,
    summary: fields.summary || null,
    archivedAt: fields.archivedAt || null,
    deletedAt: fields.deletedAt || null,
    createdAt: fields.createdAt || now,
    updatedAt: fields.updatedAt || now,
  };
}

export const DEFAULT_DOMAIN_ID = 'default_domain_general';
export const DOMAIN_PLATES = ['cyan', 'magenta', 'yellow'];

export function normalizeDomainPlate(plate) {
  return DOMAIN_PLATES.includes(plate) ? plate : 'cyan';
}

export function nextDomainPlate(index = 0) {
  return DOMAIN_PLATES[Math.abs(index) % DOMAIN_PLATES.length];
}

export function makeDomain(fields = {}) {
  const now = new Date().toISOString();
  return {
    id: fields.id || uuid(),
    name: fields.name || 'Untitled domain',
    plate: normalizeDomainPlate(fields.plate),
    seedPrompt: fields.seedPrompt || '',
    purposeText: fields.purposeText || fields.seedPrompt || '',
    summary: fields.summary || null,
    memory: fields.memory || null,
    folder: fields.folder || null,
    archivedAt: fields.archivedAt || null,
    deletedAt: fields.deletedAt || null,
    createdAt: fields.createdAt || now,
    updatedAt: fields.updatedAt || now,
  };
}

export function makeDefaultDomain(fields = {}) {
  return makeDomain({
    id: DEFAULT_DOMAIN_ID,
    name: 'General',
    seedPrompt: 'Default home for existing topics.',
    purposeText: 'Default home for existing topics.',
    ...fields,
  });
}

//=============================================================
// EXAMPLE CONTENT (seeded on first install)
//=============================================================
export const EXAMPLE_TOPIC_ID = 'example_topic_getting_started';
const EXAMPLE_TOPIC_DATA = {
  id: EXAMPLE_TOPIC_ID,
  name: 'Getting Started with Bindery',
  domainId: DEFAULT_DOMAIN_ID,
};
const EXAMPLE_TOPIC_LESSONS = [
  {
    id: 'example_lesson_welcome',
    position: 1,
    title: 'Welcome to Bindery',
    text: `Welcome to Bindery — a quiet little workshop for turning text into things you can listen to. The idea is simple: there's a lot you'd like to absorb, but reading takes your eyes and your attention. Audio doesn't. So Bindery lets you stockpile spoken versions of whatever you're curious about, then listen on a walk, a commute, or while the dishes pile up.\n\nThere are two ways to work here. The Studio is for one-off generations — paste some text, pick a voice, and out comes an MP3. Topics are for something more structured: a set of lessons, kept in order, that build into a little course. You're reading the first lesson of an example Topic right now. Tap around, and when you're ready, generate the audio to hear how a voice brings it to life.`,
  },
  {
    id: 'example_lesson_topics',
    position: 2,
    title: 'Topics and Lessons',
    text: `A Topic is a place to gather related material into a sequence. Think of it like a mixtape with a theme: "Couch to 5K," "The Korean VC scene," or "Things I keep meaning to understand about coffee." Inside a Topic, each piece of content is a Lesson, and Lessons have positions — lesson one, lesson two, and so on — so they play in a sensible order.\n\nYou can add a Lesson straight from a Topic, and it lands at the end of the list. You can also move a Lesson between Loose Leaf, a Domain, and any Topic whenever you like; positions are gentle hints, not rigid rules, so moving things around never breaks anything. Anything that isn't filed under a Topic is loose: it can stay in Loose Leaf, or sit under a Domain until you know the Topic it belongs to. Topics bring order when you want it; Loose Leaf is always there when you don't.`,
  },
  {
    id: 'example_lesson_voices',
    position: 3,
    title: 'Voices and audio',
    text: `Bindery can speak in a range of voices, and the Voices tab is where you get to know them. Each one has its own character — some warm and conversational, some crisp and direct. Have a listen to a few previews and find the ones you like.\n\nFor anything you reach for often, you can save a voice profile: a named combination of voice, model, speed, and optional instructions, like "calm podcast narrator at a slightly slower pace." Pin your favorites and they'll be one tap away in the Studio. When you're ready to actually hear a lesson, tap Generate audio — that's the moment Bindery calls the OpenAI text-to-speech service using your own API key, which you set up in Settings. Until then, a lesson is just text, waiting for a voice.`,
  },
];
const EXAMPLE_INBOX_DATA = [
  {
    id: 'example_lesson_streaming',
    title: 'About Stream + Generate',
    text: `When you generate audio, you'll notice two buttons, and they suit different moments. Plain Generate does the whole thing first and hands you a finished file. For shorter pieces that's quick and tidy, and you get a complete MP3 the moment it's done.\n\nStream + Generate is for longer text and impatient ears. Instead of waiting for the entire file, Bindery renders a small first piece and starts playing it within roughly twelve seconds, then quietly builds the rest in the background while you're already listening. The trade-off is small: scrubbing far ahead while it's still working is limited, since the later parts don't exist yet. But for a long article you want to start now, it turns a three-minute wait into a few seconds. When the whole thing finishes, it's saved to your library like any other generation.`,
  },
  {
    id: 'example_lesson_prompts',
    title: 'Tips for good prompts',
    text: `A little care with your text goes a long way toward good audio. First, give it clean structure: short paragraphs and clear sentences read more naturally than dense walls of text, and a stray bit of formatting or a long URL can trip up the rhythm, so tidy those out before you generate. Spelling out the occasional abbreviation helps too.\n\nLength matters less than you'd think — Bindery handles long pieces by splitting them automatically — but it's worth trimming anything you don't actually want narrated. Finally, lean on voice instructions when the mood calls for it. A note like "read slowly and warmly, as if explaining to a friend" or "brisk and matter-of-fact" steers the delivery more than picking a different voice does. Experiment a little; you'll quickly find combinations that feel right for the kind of thing you're making.`,
  },
];

export async function seedExampleContentIfEmpty() {
  // Only seed when BOTH topics and lessons are empty (true first install).
  const [topics, lessons] = await Promise.all([dbGetAllTopics(), dbGetAllItems()]);
  if (topics.length > 0 || lessons.length > 0) return;
  await ensureDefaultDomain();
  await dbPutTopic(makeTopic(EXAMPLE_TOPIC_DATA));
  for (const l of EXAMPLE_TOPIC_LESSONS) {
    await dbPutInto('lessons', makeLesson({ ...l, status: 'draft', topicId: EXAMPLE_TOPIC_ID, domainId: DEFAULT_DOMAIN_ID }));
  }
  for (const l of EXAMPLE_INBOX_DATA) {
    await dbPutInto('lessons', makeLesson({ ...l, status: 'draft', topicId: null, position: null }));
  }
}

export async function hasExampleContent() {
  const [topics, lessons] = await Promise.all([dbGetAllTopics(), dbGetAllItems()]);
  return topics.some(t => t.id.startsWith('example_')) || lessons.some(l => l.id.startsWith('example_'));
}
export async function clearExampleContent() {
  const [topics, lessons] = await Promise.all([dbGetAllTopics(), dbGetAllItems()]);
  for (const l of lessons) if (l.id.startsWith('example_')) await dbDeleteItem(l.id);
  for (const t of topics) if (t.id.startsWith('example_')) await dbDeleteTopic(t.id);
}

//=============================================================
// INDEXEDDB (schema v3 — additive migration from TP-14/v2)
//=============================================================
let db = null;
export const DB_NAME = 'platen';
export const DB_VERSION = 3; // v3: domains are active; topics/lessons are back-filled

export function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const d = e.target.result;
      const tx = e.target.transaction;
      // Fresh start: drop the TP-11 `library` store outright.
      if (d.objectStoreNames.contains('library')) d.deleteObjectStore('library');

      // --- domains ---
      if (!d.objectStoreNames.contains('domains')) {
        const s = d.createObjectStore('domains', { keyPath: 'id' });
        s.createIndex('name', 'name');
        s.createIndex('folder', 'folder');
        s.createIndex('updatedAt', 'updatedAt');
        s.createIndex('archivedAt', 'archivedAt');
        s.createIndex('deletedAt', 'deletedAt');
      }
      // --- topics ---
      if (!d.objectStoreNames.contains('topics')) {
        const s = d.createObjectStore('topics', { keyPath: 'id' });
        s.createIndex('domainId', 'domainId');
        s.createIndex('name', 'name');
        s.createIndex('updatedAt', 'updatedAt');
        s.createIndex('archivedAt', 'archivedAt');
        s.createIndex('deletedAt', 'deletedAt');
      }
      // --- lessons (replaces the old `library`) ---
      if (!d.objectStoreNames.contains('lessons')) {
        const s = d.createObjectStore('lessons', { keyPath: 'id' });
        s.createIndex('domainId', 'domainId');
        s.createIndex('topicId', 'topicId');
        s.createIndex('sourceThreadId', 'sourceThreadId');
        s.createIndex('position', 'position');
        s.createIndex('createdAt', 'createdAt');
        s.createIndex('lastPlayedAt', 'lastPlayedAt');
        s.createIndex('status', 'status');
        s.createIndex('archivedAt', 'archivedAt');
        s.createIndex('deletedAt', 'deletedAt');
      }
      // --- threads ---
      if (!d.objectStoreNames.contains('threads')) {
        const s = d.createObjectStore('threads', { keyPath: 'id' });
        // attachedTo is an object {type,id}; compound index deferred
        s.createIndex('parentThreadId', 'parentThreadId');
        s.createIndex('lastMessageAt', 'lastMessageAt');
        s.createIndex('archivedAt', 'archivedAt');
        s.createIndex('deletedAt', 'deletedAt');
      }
      // --- messages ---
      if (!d.objectStoreNames.contains('messages')) {
        const s = d.createObjectStore('messages', { keyPath: 'id' });
        s.createIndex('threadId', 'threadId');
      }
      // --- costLog ---
      if (!d.objectStoreNames.contains('costLog')) {
        const s = d.createObjectStore('costLog', { keyPath: 'id' });
        s.createIndex('timestamp', 'timestamp');
        s.createIndex('operation', 'operation');
        s.createIndex('domainId', 'domainId');
        s.createIndex('topicId', 'topicId');
      }
      ensureStoreIndex(tx.objectStore('lessons'), 'domainId', 'domainId');
      ensureStoreIndex(tx.objectStore('lessons'), 'sourceThreadId', 'sourceThreadId');
      ensureStoreIndex(tx.objectStore('topics'), 'domainId', 'domainId');
      migrateToV3(tx);
    };
    req.onsuccess = e => {
      db = e.target.result;
      ensureDomainPlates().then(() => resolve(db)).catch(reject);
    };
    req.onerror = e => reject(e.target.error);
  });
}

function ensureStoreIndex(store, name, keyPath) {
  if (!store.indexNames.contains(name)) store.createIndex(name, keyPath);
}

function migrateToV3(tx) {
  const domains = tx.objectStore('domains');
  const topics = tx.objectStore('topics');
  const lessons = tx.objectStore('lessons');
  const domainReq = domains.getAll();
  domainReq.onsuccess = () => {
    const existingDomains = domainReq.result || [];
    if (!existingDomains.some(d => d.id === DEFAULT_DOMAIN_ID)) {
      domains.put(makeDefaultDomain({ createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));
    }
    const topicReq = topics.getAll();
    topicReq.onsuccess = () => {
      const topicRows = topicReq.result || [];
      const topicDomain = new Map();
      for (const topic of topicRows) {
        if (!topic.domainId) topic.domainId = DEFAULT_DOMAIN_ID;
        topic.updatedAt = topic.updatedAt || new Date().toISOString();
        topicDomain.set(topic.id, topic.domainId);
        topics.put(topic);
      }
      const lessonReq = lessons.getAll();
      lessonReq.onsuccess = () => {
        for (const lesson of lessonReq.result || []) {
          if (lesson.sourceThreadId === undefined) lesson.sourceThreadId = null;
          if (lesson.domainId === undefined) lesson.domainId = lesson.topicId ? (topicDomain.get(lesson.topicId) || DEFAULT_DOMAIN_ID) : null;
          lessons.put(lesson);
        }
      };
    };
  };
}

// Generic store helpers
export function dbGetAll(store) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = e => reject(e.target.error);
  });
}
export function dbGetOne(store, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = e => reject(e.target.error);
  });
}
export function dbPutInto(store, rec) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).put(rec);
    req.onsuccess = () => resolve(rec.id);
    req.onerror = e => reject(e.target.error);
  });
}
export function dbDeleteFrom(store, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = e => reject(e.target.error);
  });
}
export function dbClearStore(store) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).clear();
    req.onsuccess = () => resolve();
    req.onerror = e => reject(e.target.error);
  });
}

// Lesson helpers (the old `dbAddItem`/etc. names, repointed to `lessons`).
// Lessons carry their own UUID, so we always `put` (upsert) rather than `add`.
export function dbAddItem(item) {
  const rec = makeLesson(item);
  if (!rec.id) rec.id = uuid();
  if (!rec.createdAt) rec.createdAt = new Date().toISOString();
  rec.updatedAt = new Date().toISOString();
  Object.assign(item, rec);
  return dbPutInto('lessons', rec);
}
export function dbGetAllItems() { return dbGetAll('lessons'); }
export function dbGetItem(id) { return dbGetOne('lessons', id); }
export function dbUpdateItem(item) {
  const rec = makeLesson(item);
  rec.updatedAt = new Date().toISOString();
  Object.assign(item, rec);
  return dbPutInto('lessons', rec);
}
export function dbDeleteItem(id) { return dbDeleteFrom('lessons', id); }
export function dbClearAll() { return dbClearStore('lessons'); }

// Domain helpers
export function dbGetAllDomains() { return dbGetAll('domains'); }
export function dbGetDomain(id) { return dbGetOne('domains', id); }
export function dbPutDomain(d) {
  const rec = makeDomain(d);
  if (!rec.id) rec.id = uuid();
  if (!rec.createdAt) rec.createdAt = new Date().toISOString();
  rec.updatedAt = new Date().toISOString();
  return dbPutInto('domains', rec);
}
export function dbDeleteDomain(id) { return dbDeleteFrom('domains', id); }
export async function ensureDomainPlates() {
  const domains = await dbGetAllDomains();
  let changed = false;
  for (let i = 0; i < domains.length; i++) {
    const d = domains[i];
    if (!DOMAIN_PLATES.includes(d.plate)) {
      d.plate = d.id === DEFAULT_DOMAIN_ID ? 'cyan' : nextDomainPlate(i);
      d.updatedAt = d.updatedAt || new Date().toISOString();
      await dbPutInto('domains', d);
      changed = true;
    }
  }
  return changed;
}
export async function ensureDefaultDomain() {
  const domains = await dbGetAllDomains();
  let general = domains.find(d => d.id === DEFAULT_DOMAIN_ID) || domains.find(d => d.name === 'General');
  if (!general) {
    general = makeDefaultDomain();
    await dbPutInto('domains', general);
  } else if (!DOMAIN_PLATES.includes(general.plate)) {
    general.plate = 'cyan';
    await dbPutInto('domains', general);
  }
  return general;
}

// Topic helpers
export function dbGetAllTopics() { return dbGetAll('topics'); }
export function dbGetTopic(id) { return dbGetOne('topics', id); }
export function dbPutTopic(t) {
  if (!t.id) t.id = uuid();
  if (!t.createdAt) t.createdAt = new Date().toISOString();
  t.updatedAt = new Date().toISOString();
  return dbPutInto('topics', t);
}
export function dbDeleteTopic(id) { return dbDeleteFrom('topics', id); }
