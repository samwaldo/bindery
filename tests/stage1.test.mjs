// Stage 1 module harness — runs the data/API/engine/cost/keys logic directly
// against the ported ES modules (no jsdom; these modules are DOM-free).
import 'fake-indexeddb/auto';

// --- shims (set before importing app modules) ---
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear(),
};
if (!globalThis.crypto || !globalThis.crypto.randomUUID) {
  globalThis.crypto = { randomUUID: () => 'uuid-' + Math.random().toString(16).slice(2) };
}
// controllable fetch
let anthCalls = [];
let anthReply = () => ({ content: [{ type: 'text', text: 'OUT' }], usage: { input_tokens: 10, output_tokens: 20 } });
let openaiTextCalls = [];
let openaiTextReply = () => ({
  status: 'completed',
  output: [{ type: 'message', content: [{ type: 'output_text', text: 'OPENAI OUT', annotations: [] }] }],
  usage: { input_tokens: 10, output_tokens: 20 },
});
let ttsCalls = [];
globalThis.fetch = (url, opts) => {
  const u = String(url);
  if (u.includes('api.anthropic.com')) {
    anthCalls.push({ url: u, headers: opts.headers, body: JSON.parse(opts.body) });
    const r = anthReply(anthCalls.length);
    if (r.__status && r.__status !== 200) return Promise.resolve({ ok: false, status: r.__status, json: () => Promise.resolve(r.__body || {}) });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(r) });
  }
  if (u.includes('audio/speech')) {
    ttsCalls.push({ body: JSON.parse(opts.body), headers: opts.headers });
    return Promise.resolve({ ok: true, status: 200, arrayBuffer: () => Promise.resolve(new Uint8Array([0xFF, 0xFB, 0x90, 0x44]).buffer) });
  }
  if (u.includes('/v1/responses')) {
    openaiTextCalls.push({ body: JSON.parse(opts.body), headers: opts.headers });
    const r = openaiTextReply(openaiTextCalls.length);
    if (r.__status && r.__status !== 200) return Promise.resolve({ ok: false, status: r.__status, json: () => Promise.resolve(r.__body || {}) });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(r) });
  }
  return Promise.reject(new Error('unexpected fetch ' + u));
};

// --- import modules after shims ---
const db = await import('../src/lib/db.js');
const keys = await import('../src/lib/keys.js');
const api = await import('../src/lib/api.js');
const cost = await import('../src/lib/cost.js');
const engine = await import('../src/lib/engine.js');
const chat = await import('../src/lib/chat.js');
const curriculum = await import('../src/lib/curriculum.js');
const C = await import('../src/lib/constants.js');
const stats = await import('../src/lib/stats.js');
const home = await import('../src/lib/home.js');

const results = []; const check = (n, c) => results.push([n, !!c]);
const TEST_DB_VERSION = 3;
const getAll = s => new Promise(res => {
  const t = indexedDB.open('platen', TEST_DB_VERSION);
  t.onsuccess = e => {
    const handle = e.target.result;
    const r = handle.transaction(s, 'readonly').objectStore(s).getAll();
    r.onsuccess = () => { const rows = r.result; handle.close(); res(rows); };
  };
});
const deletePlatenDb = () => new Promise((resolve, reject) => {
  const req = indexedDB.deleteDatabase('platen');
  req.onsuccess = () => resolve();
  req.onerror = e => reject(e.target.error);
  req.onblocked = () => reject(new Error('deleteDatabase blocked'));
});
const txDone = tx => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = e => reject(e.target.error);
  tx.onabort = e => reject(e.target.error || new Error('transaction aborted'));
});
async function createLegacyV2Db() {
  const legacy = await new Promise((resolve, reject) => {
    const req = indexedDB.open('platen', 2);
    req.onupgradeneeded = e => {
      const d = e.target.result;
      const domains = d.createObjectStore('domains', { keyPath: 'id' });
      domains.createIndex('name', 'name');
      domains.createIndex('folder', 'folder');
      domains.createIndex('updatedAt', 'updatedAt');
      domains.createIndex('archivedAt', 'archivedAt');
      domains.createIndex('deletedAt', 'deletedAt');
      const topics = d.createObjectStore('topics', { keyPath: 'id' });
      topics.createIndex('domainId', 'domainId');
      topics.createIndex('name', 'name');
      topics.createIndex('updatedAt', 'updatedAt');
      topics.createIndex('archivedAt', 'archivedAt');
      topics.createIndex('deletedAt', 'deletedAt');
      const lessons = d.createObjectStore('lessons', { keyPath: 'id' });
      lessons.createIndex('topicId', 'topicId');
      lessons.createIndex('position', 'position');
      lessons.createIndex('createdAt', 'createdAt');
      lessons.createIndex('lastPlayedAt', 'lastPlayedAt');
      lessons.createIndex('status', 'status');
      lessons.createIndex('archivedAt', 'archivedAt');
      lessons.createIndex('deletedAt', 'deletedAt');
      const threads = d.createObjectStore('threads', { keyPath: 'id' });
      threads.createIndex('parentThreadId', 'parentThreadId');
      threads.createIndex('lastMessageAt', 'lastMessageAt');
      threads.createIndex('archivedAt', 'archivedAt');
      threads.createIndex('deletedAt', 'deletedAt');
      d.createObjectStore('messages', { keyPath: 'id' }).createIndex('threadId', 'threadId');
      const costLog = d.createObjectStore('costLog', { keyPath: 'id' });
      costLog.createIndex('timestamp', 'timestamp');
      costLog.createIndex('operation', 'operation');
      costLog.createIndex('domainId', 'domainId');
      costLog.createIndex('topicId', 'topicId');
    };
    req.onsuccess = e => resolve(e.target.result);
    req.onerror = e => reject(e.target.error);
  });
  const now = new Date().toISOString();
  const tx = legacy.transaction(['topics', 'lessons'], 'readwrite');
  tx.objectStore('topics').put({ id: 'legacy_topic', name: 'Legacy Topic', domainId: null, createdAt: now, updatedAt: now });
  tx.objectStore('lessons').put({ id: 'legacy_lesson_topic', title: 'Legacy Topic Lesson', text: 'topic', status: 'draft', topicId: 'legacy_topic', position: 1, createdAt: now, updatedAt: now });
  tx.objectStore('lessons').put({ id: 'legacy_lesson_unfiled', title: 'Legacy Unfiled', text: 'loose', status: 'draft', topicId: null, position: null, createdAt: now, updatedAt: now });
  await txDone(tx);
  legacy.close();
}

// ============ DB ============
await createLegacyV2Db();
let migratedHandle = await db.openDB();
let migratedDomains = await getAll('domains');
let migratedTopics = await getAll('topics');
let migratedLessons = await getAll('lessons');
check('migration v2→v3 creates one General domain', migratedDomains.length === 1 && migratedDomains[0].id === db.DEFAULT_DOMAIN_ID);
check('migration v2→v3 backfills General plate', migratedDomains[0].plate === 'cyan');
check('migration v2→v3 assigns existing topics', migratedTopics.find(t => t.id === 'legacy_topic')?.domainId === db.DEFAULT_DOMAIN_ID);
check('migration v2→v3 assigns topic lessons', migratedLessons.find(l => l.id === 'legacy_lesson_topic')?.domainId === db.DEFAULT_DOMAIN_ID);
check('migration v2→v3 keeps unfiled lessons unfiled', migratedLessons.find(l => l.id === 'legacy_lesson_unfiled')?.domainId === null);
check('migration v2→v3 sourceThreadId null', migratedLessons.every(l => l.sourceThreadId === null));
migratedHandle.close();
await deletePlatenDb();

await db.openDB();
await db.seedExampleContentIfEmpty();
const idb = indexedDB.open('platen', TEST_DB_VERSION);
const dbh = await new Promise(r => { idb.onsuccess = e => r(e.target.result); });
const stores = [...dbh.objectStoreNames].sort();
check('DB version is 3', db.DB_VERSION === 3);
check('6 stores', stores.length === 6 && ['costLog','domains','lessons','messages','threads','topics'].every(s => stores.includes(s)));
const li = [...dbh.transaction('lessons','readonly').objectStore('lessons').indexNames].sort();
check('lessons indexes', ['archivedAt','createdAt','deletedAt','domainId','lastPlayedAt','position','sourceThreadId','status','topicId'].every(x => li.includes(x)));
let lessons = await getAll('lessons'); let topics = await getAll('topics'); let domains = await getAll('domains');
check('seed: default General domain', domains.length === 1 && domains[0].id === db.DEFAULT_DOMAIN_ID && domains[0].name === 'General');
check('seed: default General plate', domains[0].plate === 'cyan');
check('seed: 1 topic', topics.length === 1 && topics[0].id === db.EXAMPLE_TOPIC_ID);
check('seed: topic assigned to General', topics[0].domainId === db.DEFAULT_DOMAIN_ID);
check('seed: 5 lessons', lessons.length === 5);
check('seed: lesson sourceThreadId null', lessons.every(l => l.sourceThreadId === null));
check('seed: topic lessons assigned to General', lessons.filter(l=>l.topicId===db.EXAMPLE_TOPIC_ID).every(l=>l.domainId===db.DEFAULT_DOMAIN_ID));
check('seed: 2 unfiled with null domainId', lessons.filter(l=>l.topicId==null).every(l=>l.domainId===null));
check('seed: all draft', lessons.every(l => l.status === 'draft'));
check('seed: 3 topic positions 1,2,3', JSON.stringify(lessons.filter(l=>l.topicId===db.EXAMPLE_TOPIC_ID).map(l=>l.position).sort())==='[1,2,3]');
check('seed: 2 inbox (topicId null)', lessons.filter(l=>l.topicId==null).length===2);
check('seed: text field, no sourceText', lessons.every(l=>typeof l.text==='string'&&l.sourceText===undefined));
// factories
const L = db.makeLesson({ title:'T', text:'x' });
check('makeLesson defaults', L.status==='draft'&&L.audioBlob===null&&L.voice===null&&L.starred===false&&L.topicId===null&&L.domainId===null&&L.sourceThreadId===null&&L.syllabusSlotId===null&&L.draftModel===null&&Array.isArray(L.researchSources)&&typeof L.id==='string');
const T = db.makeTopic({ name:'N' });
check('makeTopic defaults', T.domainId===null&&T.summary===null&&typeof T.id==='string');
const D = db.makeDomain({ name:'D' });
check('makeDomain defaults', D.name==='D'&&D.summary===null&&D.plate==='cyan'&&typeof D.id==='string');
// CRUD round-trips
const lid = await db.dbAddItem(db.makeLesson({ title:'RT', text:'round' }));
const got = await db.dbGetItem(lid);
check('lesson add+get', got && got.title==='RT');
got.title='RT2'; await db.dbUpdateItem(got);
check('lesson update', (await db.dbGetItem(lid)).title==='RT2');
const proxyLesson = new Proxy(await db.dbGetItem(lid), {});
proxyLesson.title = 'RT3';
proxyLesson.researchSources = [{ url:'https://example.com/source', title:'Source' }];
await db.dbUpdateItem(proxyLesson);
const proxySaved = await db.dbGetItem(lid);
check('lesson update stores plain records from proxies',
  proxySaved.title==='RT3' && proxySaved.researchSources[0].url==='https://example.com/source');
await db.dbDeleteItem(lid);
check('lesson delete', (await db.dbGetItem(lid))===null);
const tid = await db.dbPutTopic(db.makeTopic({ name:'TopicRT' }));
check('topic put+get', (await db.dbGetTopic(tid)).name==='TopicRT');
await db.dbDeleteTopic(tid);
check('topic delete', (await db.dbGetTopic(tid))===null);
const didRt = await db.dbPutDomain(db.makeDomain({ name:'DomainRT' }));
check('domain put+get', (await db.dbGetDomain(didRt)).name==='DomainRT');
await db.dbDeleteDomain(didRt);
check('domain delete', (await db.dbGetDomain(didRt))===null);
await db.dbPutInto('domains', { id:'domain_no_plate', name:'No Plate', createdAt:new Date().toISOString(), updatedAt:new Date().toISOString() });
await db.ensureDomainPlates();
check('ensureDomainPlates backfills missing plate', db.DOMAIN_PLATES.includes((await db.dbGetDomain('domain_no_plate')).plate));
// example helpers
check('hasExampleContent true', await db.hasExampleContent());
await db.clearExampleContent();
check('clearExampleContent removes example_*', (await getAll('lessons')).every(l=>!l.id.startsWith('example_')) && (await getAll('topics')).every(t=>!t.id.startsWith('example_')));
// re-seed for engine tests
await db.seedExampleContentIfEmpty();

// ============ KEYS ============
keys.setStoredOpenAIKey('sk-abc'); check('openai set+get', keys.getStoredOpenAIKey()==='sk-abc');
keys.clearStoredOpenAIKey(); check('openai clear', keys.getStoredOpenAIKey()==='');
keys.setStoredAnthropicKey('sk-ant-xyz'); check('anth set+get', keys.getStoredAnthropicKey()==='sk-ant-xyz');
check('getAnthropicKey defaults to storage', keys.getAnthropicKey()==='sk-ant-xyz');
keys.clearStoredAnthropicKey(); check('anth clear', keys.getAnthropicKey()==='');
// provider override (live field || storage)
let liveField = '';
keys.setKeyProviders({ anthropic: () => liveField || keys.getStoredAnthropicKey() });
liveField = 'sk-ant-typed';
check('provider: live field wins', keys.getAnthropicKey()==='sk-ant-typed');
liveField = '';
keys.setStoredAnthropicKey('sk-ant-stored');
check('provider: falls back to storage', keys.getAnthropicKey()==='sk-ant-stored');

// ============ API ============
check('splitIntoChunks short', JSON.stringify(api.splitIntoChunks('hello',100))==='["hello"]');
const big = 'a. '.repeat(3000); // ~9000 chars
const ch = api.splitIntoChunks(big, 4000);
// verbatim splitter can emit up to maxLen+1 when a sentence break lands exactly at the limit
check('splitIntoChunks long: multiple + bounded', ch.length>1 && ch.every(c=>c.length<=4001));
check('splitForStreaming short', api.splitForStreaming('short text').length===1);
const longText = 'Sentence number '+'x'.repeat(50)+'. '; const longDoc = longText.repeat(60);
const sc = api.splitForStreaming(longDoc);
check('splitForStreaming: small first chunk (<=700)', sc.length>1 && sc[0].length<=700);
// callClaude
anthCalls=[]; anthReply=()=>({content:[{type:'text',text:'Hello '},{type:'text',text:'world'},{type:'thinking',text:'IGN'}],usage:{input_tokens:11,output_tokens:22}});
const r1 = await api.callClaude({ model:'claude-sonnet-4-6', system:'sys', messages:[{role:'user',content:'hi'}], maxTokens:123 });
check('callClaude text concat (text blocks only)', r1.text==='Hello world');
check('callClaude usage', r1.usage.input_tokens===11 && r1.usage.output_tokens===22);
const h = anthCalls[0].headers;
check('callClaude headers', h['x-api-key']==='sk-ant-stored' && h['anthropic-version']==='2023-06-01' && h['anthropic-dangerous-direct-browser-access']==='true' && h['content-type']==='application/json');
check('callClaude max_tokens map', anthCalls[0].body.max_tokens===123);
anthCalls=[];
anthReply=()=>({
  content:[
    {type:'text',text:'I will check current sources.'},
    {type:'web_search_tool_result',content:[{type:'web_search_result',url:'https://example.com/source',title:'Example source'}]},
    {type:'text',text:'Researched answer',citations:[{type:'web_search_result_location',url:'https://example.com/source',title:'Example source'}]},
  ],
  usage:{input_tokens:30,output_tokens:40,server_tool_use:{web_search_requests:2}},
});
const researchTool = { type:'web_search_20260318', name:'web_search', max_uses:3, allowed_callers:['direct'] };
const rResearch = await api.callClaude({
  model:C.CLAUDE_MODELS.sonnet5,
  messages:[{role:'user',content:'research this'}],
  tools:[researchTool],
});
check('callClaude forwards research tools', anthCalls[0].body.tools[0].type==='web_search_20260318' && anthCalls[0].body.tools[0].max_uses===3);
check('callClaude returns only final researched text', rResearch.text==='Researched answer');
check('callClaude returns deduped sources + search usage', rResearch.sources.length===1 && rResearch.sources[0].url==='https://example.com/source' && rResearch.usage.web_search_requests===2);
// no-key throw
keys.clearStoredAnthropicKey(); keys.setKeyProviders({ anthropic: () => '' });
let threw=false; try { await api.callClaude({model:'claude-sonnet-4-6',messages:[]}); } catch(e){ threw = (e.message==='NO_ANTHROPIC_KEY'); }
check('callClaude throws NO_ANTHROPIC_KEY', threw);
keys.setKeyProviders({ anthropic: () => keys.getStoredAnthropicKey() }); keys.setStoredAnthropicKey('sk-ant-stored');
// retry on 429
anthCalls=[]; let n=0; anthReply=()=>{ n++; return n===1 ? {__status:429,__body:{error:{message:'rate'}}} : {content:[{type:'text',text:'ok'}],usage:{input_tokens:1,output_tokens:1}}; };
const r429 = await api.callClaude({ model:'claude-sonnet-4-6', messages:[{role:'user',content:'x'}] });
check('callClaude retries on 429 then succeeds', r429.text==='ok' && anthCalls.length===2);
// callOpenAIText
keys.setStoredOpenAIKey('sk-openai-stored');
keys.setKeyProviders({ openai: () => keys.getStoredOpenAIKey() });
openaiTextCalls=[];
openaiTextReply=()=>({
  status:'completed',
  output:[
    {type:'web_search_call',action:{sources:[{type:'url',url:'https://example.com/openai',title:'OpenAI source'}]}},
    {type:'message',content:[{type:'output_text',text:'OpenAI researched answer',annotations:[
      {type:'url_citation',url:'https://example.com/openai',title:'OpenAI source'},
    ]}]},
  ],
  usage:{input_tokens:13,output_tokens:21},
});
const openaiResearch = await api.callOpenAIText({
  model:C.OPENAI_MODELS.flagship,
  system:'Write clearly',
  messages:[{role:'user',content:'research this'}],
  maxTokens:321,
  webSearch:true,
});
check('callOpenAIText Responses payload',
  openaiTextCalls[0].body.model===C.OPENAI_MODELS.flagship &&
  openaiTextCalls[0].body.instructions==='Write clearly' &&
  openaiTextCalls[0].body.max_output_tokens===321 &&
  openaiTextCalls[0].body.tools[0].type==='web_search' &&
  openaiTextCalls[0].body.include[0]==='web_search_call.action.sources');
check('callOpenAIText auth header', openaiTextCalls[0].headers.Authorization==='Bearer sk-openai-stored');
check('callOpenAIText text, sources, usage',
  openaiResearch.text==='OpenAI researched answer' &&
  openaiResearch.sources.length===1 &&
  openaiResearch.sources[0].url==='https://example.com/openai' &&
  openaiResearch.usage.input_tokens===13 &&
  openaiResearch.usage.output_tokens===21 &&
  openaiResearch.usage.web_search_requests===1);
keys.clearStoredOpenAIKey();
let openaiThrew=false; try { await api.callOpenAIText({model:C.OPENAI_MODELS.mini,messages:[]}); } catch(e){ openaiThrew = (e.message==='NO_OPENAI_KEY'); }
check('callOpenAIText throws NO_OPENAI_KEY', openaiThrew);
keys.setStoredOpenAIKey('sk-openai-stored');
// ttsGenerate
ttsCalls=[]; const buf = await api.ttsGenerate({ apiKey:'sk-k', model:'gpt-4o-mini-tts', voice:'nova', input:'hi', speed:1.0, instructions:'calm' });
check('ttsGenerate returns ArrayBuffer', buf instanceof ArrayBuffer);
check('ttsGenerate body shape + instructions', ttsCalls[0].body.model==='gpt-4o-mini-tts'&&ttsCalls[0].body.voice==='nova'&&ttsCalls[0].body.response_format==='mp3'&&ttsCalls[0].body.instructions==='calm');
check('ttsGenerate auth header', ttsCalls[0].headers['Authorization']==='Bearer sk-k');
ttsCalls=[]; await api.ttsGenerate({ apiKey:'sk-k', model:'tts-1', voice:'nova', input:'hi', speed:1.0, instructions:'calm' });
check('ttsGenerate omits instructions for non-mini models', ttsCalls[0].body.instructions === undefined);

// ============ COST ============
await cost.logCost({ operation:'lesson_text', model:'claude-sonnet-4-6', inputTokens:5, outputTokens:7, estimatedCost:0.001, topicId:'t1' });
let cl = await getAll('costLog');
const last = cl.find(e => e.topicId==='t1' && e.operation==='lesson_text' && e.inputTokens===5);
check('logCost writes full rec', last && last.model==='claude-sonnet-4-6'&&last.outputTokens===7&&!!last.id&&!!last.timestamp);
await cost.logCost({ operation:'syllabus', model:C.CLAUDE_MODELS.sonnet5, inputTokens:10, outputTokens:20, webSearchRequests:2, estimatedCost:0.02 });
cl = await getAll('costLog');
const researchCost = cl.find(e => e.operation==='syllabus' && e.model===C.CLAUDE_MODELS.sonnet5 && e.webSearchRequests===2);
check('logCost records provider + web searches', researchCost?.provider==='anthropic' && researchCost.webSearchRequests===2);
check('Sonnet 5 promotional pricing changes on Sep 1', C.claudePricing(C.CLAUDE_MODELS.sonnet5, new Date('2026-08-01T00:00:00Z')).in===2 && C.claudePricing(C.CLAUDE_MODELS.sonnet5, new Date('2026-09-01T00:00:00Z')).in===3);
check('authoring registry omits Sonnet 4.6 and includes OpenAI',
  !C.AUTHORING_MODELS.some(model=>model.id===C.CLAUDE_MODELS.sonnet) &&
  C.AUTHORING_MODELS.some(model=>model.id===C.OPENAI_MODELS.flagship) &&
  C.AUTHORING_MODELS.some(model=>model.id===C.OPENAI_MODELS.mini));
check('OpenAI authoring cost includes searches',
  Math.abs(C.authoringCost(C.OPENAI_MODELS.flagship, 2000, 1000, {webSearchRequests:2}) - 0.06)<1e-9);
await cost.logTtsCost({ model:'tts-1-hd', chars:2000, lessonId:'l1' });
cl = await getAll('costLog');
const tcost = cl.find(e => e.operation==='lesson_audio' && e.charsGenerated===2000 && e.lessonId==='l1');
check('logTtsCost: lesson_audio + correct cost', tcost && Math.abs(tcost.estimatedCost - (2000/1000*0.030))<1e-9);

// ============ ENGINE ============
// clean lesson
anthReply=()=>({content:[{type:'text',text:'S'}],usage:{input_tokens:1,output_tokens:1}});
const cClean = await engine.composeContext({ operation:'lesson', topicId:null, userPrompt:'epiphytes', contextMode:'universal' });
check('engine clean: audio steer', /listened to as audio/.test(cClean.system));
check('engine clean: no topic line', !/part of the topic/.test(cClean.system));
check('engine clean: model sonnet', cClean.model==='claude-sonnet-4-6');
// topic lesson w/ lazy summaries
anthCalls=[]; anthReply=(k)=>({content:[{type:'text',text:'Summary '+k}],usage:{input_tokens:50,output_tokens:30}});
lessons = await getAll('lessons');
const exBefore = lessons.filter(l=>l.topicId===db.EXAMPLE_TOPIC_ID);
check('engine setup: 3 example lessons unsummarized', exBefore.length===3 && exBefore.every(l=>!l.generatedSummary));
const cTopic = await engine.composeContext({ operation:'lesson', topicId:db.EXAMPLE_TOPIC_ID, userPrompt:'next', contextMode:'universal' });
check('engine topic: topic line', /part of the topic "Getting Started with Bindery"/.test(cTopic.system));
check('engine topic: prior summaries included', /already heard these earlier lessons/.test(cTopic.system));
check('engine topic: 3 Haiku summary calls', anthCalls.filter(c=>c.body.model===C.CLAUDE_MODELS.haiku).length===3);
const exAfter = (await getAll('lessons')).filter(l=>l.topicId===db.EXAMPLE_TOPIC_ID && l.generatedSummary);
check('engine: prior summaries persisted', exAfter.length===3);
// lesson_summary cost entries
cl = await getAll('costLog');
check('costLog lesson_summary x3 w/ haiku', cl.filter(e=>e.operation==='lesson_summary'&&e.model===C.CLAUDE_MODELS.haiku).length>=3);
// generateLessonText sonnet vs opus
anthReply=()=>({content:[{type:'text',text:'  a drafted lesson  '}],usage:{input_tokens:80,output_tokens:300}});
const txt = await engine.generateLessonText({ prompt:'VC', topicId:null, useOpus:false });
check('generateLessonText trims output', txt==='a drafted lesson');
await engine.generateLessonText({ prompt:'VC', topicId:null, useOpus:true });
openaiTextCalls=[];
openaiTextReply=()=>({
  status:'completed',
  output:[
    {type:'web_search_call',action:{sources:[{url:'https://example.com/gpt-lesson',title:'GPT lesson source'}]}},
    {type:'message',content:[{type:'output_text',text:'  an OpenAI lesson  ',annotations:[]}]},
  ],
  usage:{input_tokens:20,output_tokens:40},
});
const openaiLesson = await engine.generateLessonText({
  prompt:'Current lesson',
  topicId:null,
  model:C.OPENAI_MODELS.mini,
  research:true,
  includeMetadata:true,
});
cl = await getAll('costLog');
const lt = cl.filter(e=>e.operation==='lesson_text');
check('lesson_text Sonnet 5 + Opus recorded', lt.some(e=>e.model===C.CLAUDE_MODELS.sonnet5) && lt.some(e=>e.model===C.CLAUDE_MODELS.opus));
check('generateLessonText routes OpenAI + research',
  openaiLesson.text==='an OpenAI lesson' &&
  openaiLesson.model===C.OPENAI_MODELS.mini &&
  openaiLesson.sources[0]?.url==='https://example.com/gpt-lesson' &&
  openaiTextCalls[0].body.tools[0].type==='web_search' &&
  lt.some(e=>e.model===C.OPENAI_MODELS.mini&&e.provider==='openai'&&e.webSearchRequests===1));
// dormant summaries: seed domain/topic/thread/messages
const did='d1';
await db.dbPutInto('domains', { id:did, name:'Dom', purposeText:'p', summary:null, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString() });
await db.dbPutTopic(db.makeTopic({ id:'td', name:'TopicInDom', domainId:did }));
await db.dbPutInto('threads', { id:'th1', name:'Th', attachedTo:{type:'topic',id:'td'}, summary:null, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString() });
await db.dbPutInto('messages', { id:'m1', threadId:'th1', role:'user', content:'hello', createdAt:new Date().toISOString() });
await db.dbPutInto('messages', { id:'m2', threadId:'th1', role:'assistant', content:'hi', createdAt:new Date(Date.now()+1000).toISOString() });
anthReply=()=>({content:[{type:'text',text:'a summary'}],usage:{input_tokens:40,output_tokens:20}});
const ts = await engine.generateThreadSummary('th1');
const tps = await engine.generateTopicSummary('td');
const ds = await engine.generateDomainSummary(did);
check('dormant: thread/topic/domain return summary', ts==='a summary'&&tps==='a summary'&&ds==='a summary');
check('dormant: thread summary stored', (await db.dbGetOne('threads','th1')).summary==='a summary');
check('dormant: topic summary stored', (await db.dbGetTopic('td')).summary==='a summary');
check('dormant: domain summary stored', (await db.dbGetOne('domains',did)).summary==='a summary');
cl = await getAll('costLog');
check('dormant model routing: thread/topic=Haiku, domain=Sonnet',
  cl.some(e=>e.operation==='summary_thread'&&e.model===C.CLAUDE_MODELS.haiku) &&
  cl.some(e=>e.operation==='summary_topic'&&e.model===C.CLAUDE_MODELS.haiku) &&
  cl.some(e=>e.operation==='summary_domain'&&e.model===C.CLAUDE_MODELS.sonnet));

// chat context: domain memory + topic summary + thread summary + capped recent messages
await db.dbPutInto('domains', { id:'dc', name:'Chat Domain', purposeText:'chat p', summary:'domain memory marker', createdAt:new Date().toISOString(), updatedAt:new Date().toISOString() });
await db.dbPutTopic(db.makeTopic({ id:'tc', name:'Chat Topic', domainId:'dc', summary:'topic summary marker' }));
await db.dbPutInto('threads', chat.makeThread({ id:'th_chat', name:'Context Chat', attachedTo:{type:'topic',id:'tc'}, summary:'thread memory marker', createdAt:'2026-01-01T00:00:00.000Z', updatedAt:'2026-01-01T00:00:00.000Z' }));
for (let i=0; i<12; i++) {
  await db.dbPutInto('messages', chat.makeMessage({
    id:`chat_msg_${i}`,
    threadId:'th_chat',
    role:i % 2 ? 'assistant' : 'user',
    content:`chat message ${i}`,
    createdAt:`2026-01-01T00:00:${String(i).padStart(2,'0')}.000Z`,
  }));
}
const cChat = await engine.composeContext({ operation:'chat', topicId:'tc', domainId:null, threadId:'th_chat', contextMode:'universal' });
check('chat context injects domain memory', /domain memory marker/.test(cChat.system));
check('chat context injects topic summary', /Current topic "Chat Topic": topic summary marker/.test(cChat.system));
check('chat context injects thread summary', /Earlier in this conversation: thread memory marker/.test(cChat.system));
check('chat prompt steers audio-ready spoken prose',
  engine.PROMPTS.chatTutor.includes('connected, natural spoken prose') &&
  engine.PROMPTS.chatTutor.includes('avoid headings') &&
  engine.PROMPTS.chatTutor.includes('bullet points'));
check('chat context caps recent messages at 10', cChat.messages.length===10 && cChat.messages[0].content==='chat message 2' && cChat.messages[9].content==='chat message 11');
check('chat context routes to Sonnet', cChat.model===C.CLAUDE_MODELS.sonnet);
const cOneoff = await engine.composeContext({ operation:'chat', topicId:null, domainId:null, threadId:null, userPrompt:'clean ask', contextMode:'universal' });
check('one-off chat context stays clean', !/domain memory marker|topic summary marker|thread memory marker/.test(cOneoff.system) && cOneoff.messages.length===1 && cOneoff.messages[0].content==='clean ask');

anthCalls=[];
anthReply=()=>({content:[{type:'text',text:'one-off answer'}],usage:{input_tokens:12,output_tokens:18}});
const sentChat = await chat.sendChatMessage({ content:'one off please' });
const sentMsgs = await chat.getMessagesForThread(sentChat.thread.id);
check('chat service creates one-off attachedTo null', sentChat.thread.attachedTo===null);
check('chat service persists user+assistant messages', sentMsgs.length===2 && sentMsgs[0].role==='user' && sentMsgs[1].content==='one-off answer');
check('chat service calls Sonnet through engine context', anthCalls[0].body.model===C.CLAUDE_MODELS.sonnet && anthCalls[0].body.messages.at(-1).content==='one off please');
cl = await getAll('costLog');
check('costLog chat w/ sonnet', cl.some(e=>e.operation==='chat'&&e.model===C.CLAUDE_MODELS.sonnet&&e.threadId===sentChat.thread.id));

// promote-to-lesson: topic threads become positioned drafts and link both ways
keys.clearStoredAnthropicKey();
keys.setKeyProviders({ anthropic: () => '' });
anthCalls=[];
await db.dbPutInto('domains', { id:'prom_dom', name:'Promotion Domain', purposeText:'', summary:null, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString() });
await db.dbPutTopic(db.makeTopic({ id:'prom_topic', name:'Promotion Topic', domainId:'prom_dom' }));
await db.dbAddItem(db.makeLesson({ id:'prom_existing', title:'Existing', text:'x', topicId:'prom_topic', domainId:'prom_dom', position:3 }));
await db.dbPutInto('threads', chat.makeThread({ id:'prom_thread_topic', name:'Promotion chat', attachedTo:{ type:'topic', id:'prom_topic' } }));
await db.dbPutInto('messages', chat.makeMessage({
  id:'prom_msg_topic',
  threadId:'prom_thread_topic',
  role:'assistant',
  content:'Topic promotion answer explains queues and deadlines. It should become a draft lesson.',
}));
const promotedTopic = await chat.promoteMessageToLesson({ messageId:'prom_msg_topic' });
const storedTopicMessage = await db.dbGetOne('messages', 'prom_msg_topic');
check('promote topic: fallback path avoids title API without key', anthCalls.length===0);
check('promote topic: creates linked draft lesson shape',
  promotedTopic.lesson.status==='draft' &&
  promotedTopic.lesson.text==='Topic promotion answer explains queues and deadlines. It should become a draft lesson.' &&
  promotedTopic.lesson.topicId==='prom_topic' &&
  promotedTopic.lesson.domainId==='prom_dom' &&
  promotedTopic.lesson.position===4 &&
  promotedTopic.lesson.sourceThreadId==='prom_thread_topic' &&
  promotedTopic.lesson.audioBlob===null &&
  promotedTopic.lesson.voice===null);
check('promote topic: message stores generatedLessonId', storedTopicMessage.generatedLessonId===promotedTopic.lesson.id);
const promotedAgain = await chat.promoteMessageToLesson({ messageId:'prom_msg_topic' });
check('promote topic: duplicate promote returns existing lesson', promotedAgain.alreadyPromoted===true && promotedAgain.lesson.id===promotedTopic.lesson.id);

// promote-to-lesson: one-off threads land Unfiled and still link back
await db.dbPutInto('threads', chat.makeThread({ id:'prom_thread_oneoff', name:'Clean chat', attachedTo:null }));
await db.dbPutInto('messages', chat.makeMessage({
  id:'prom_msg_oneoff',
  threadId:'prom_thread_oneoff',
  role:'assistant',
  content:'One-off answer becomes unfiled capture.',
}));
const promotedOneoff = await chat.promoteMessageToLesson({ messageId:'prom_msg_oneoff' });
check('promote one-off: creates unfiled draft with source link',
  promotedOneoff.lesson.status==='draft' &&
  promotedOneoff.lesson.topicId===null &&
  promotedOneoff.lesson.domainId===null &&
  promotedOneoff.lesson.position===null &&
  promotedOneoff.lesson.sourceThreadId==='prom_thread_oneoff');

// promote-to-lesson: cheap Haiku title call when available, with cost logging
keys.setStoredAnthropicKey('sk-ant-stored');
keys.setKeyProviders({ anthropic: () => keys.getStoredAnthropicKey() });
anthCalls=[];
anthReply=()=>({content:[{type:'text',text:'  Better Captured Lesson. '}],usage:{input_tokens:7,output_tokens:3}});
await db.dbPutInto('threads', chat.makeThread({ id:'prom_thread_titled', name:'Title chat', attachedTo:null }));
await db.dbPutInto('messages', chat.makeMessage({
  id:'prom_msg_titled',
  threadId:'prom_thread_titled',
  role:'assistant',
  content:'A title-worthy answer.',
}));
const promotedTitled = await chat.promoteMessageToLesson({ messageId:'prom_msg_titled' });
cl = await getAll('costLog');
check('promote title: uses Haiku title call when key exists', promotedTitled.lesson.title==='Better Captured Lesson' && anthCalls[0].body.model===C.CLAUDE_MODELS.haiku);
check('promote title: logs title cost', cl.some(e=>e.operation==='title'&&e.model===C.CLAUDE_MODELS.haiku&&e.threadId==='prom_thread_titled'));

// ============ CURRICULUM CORE ============
const legacySyllabus = curriculum.normalizeSyllabus({ description:'Legacy description' });
check('curriculum: legacy syllabus normalizes without data loss',
  legacySyllabus.description==='Legacy description' &&
  legacySyllabus.depth==='standard' &&
  legacySyllabus.targetMinutes===8 &&
  legacySyllabus.syllabusModel===C.DEFAULT_AUTHORING_MODEL &&
  legacySyllabus.lessonModel===C.DEFAULT_AUTHORING_MODEL &&
  legacySyllabus.researchEnabled===false &&
  legacySyllabus.slots.length===0);
const normalizedSyllabus = curriculum.makeSyllabus({
  description:'A sequenced course',
  depth:'deep',
  targetMinutes:12,
  slots:[
    { id:'slot_b', title:'Second', brief:'Build on the opening.', position:2 },
    { id:'slot_a', title:'First', brief:'Establish the foundation.', position:1 },
  ],
});
check('curriculum: ordered stable slots',
  normalizedSyllabus.slots[0].id==='slot_a' &&
  normalizedSyllabus.slots[0].position===1 &&
  normalizedSyllabus.slots[1].id==='slot_b' &&
  normalizedSyllabus.slots[1].position===2);

await db.dbPutDomain(db.makeDomain({ id:'curr_domain', name:'Curriculum Domain', purposeText:'Learn carefully.' }));
keys.setStoredAnthropicKey('sk-ant-curriculum');
keys.setKeyProviders({ anthropic: () => keys.getStoredAnthropicKey() });
anthCalls=[];
anthReply=()=>({
  content:[{type:'text',text:JSON.stringify({
      name:'A Designed Topic',
      description:'A clear progression through the subject.',
      slots:[
        {title:'Foundations',brief:'Establish the essential concepts.'},
        {title:'Applications',brief:'Apply the concepts to realistic cases.'},
        {title:'Synthesis',brief:'Connect the ideas into a durable mental model.'},
      ],
    }),citations:[{type:'web_search_result_location',url:'https://example.com/curriculum',title:'Curriculum source'}]}],
  usage:{input_tokens:40,output_tokens:80,server_tool_use:{web_search_requests:1}},
});
const syllabusDraft = await curriculum.generateSyllabusDraft({
  prompt:'Teach me the subject',
  domainId:'curr_domain',
  lessonCount:3,
  depth:'deep',
  targetMinutes:12,
  syllabusModel:C.CLAUDE_MODELS.sonnet5,
  lessonModel:C.CLAUDE_MODELS.opus,
  researchEnabled:true,
});
cl = await getAll('costLog');
check('curriculum: AI syllabus shape',
  syllabusDraft.name==='A Designed Topic' &&
  syllabusDraft.syllabus.depth==='deep' &&
  syllabusDraft.syllabus.targetMinutes===12 &&
  syllabusDraft.syllabus.syllabusModel===C.CLAUDE_MODELS.sonnet5 &&
  syllabusDraft.syllabus.lessonModel===C.CLAUDE_MODELS.opus &&
  syllabusDraft.syllabus.researchEnabled===true &&
  syllabusDraft.syllabus.sources[0]?.url==='https://example.com/curriculum' &&
  syllabusDraft.syllabus.slots.length===3);
check('curriculum: syllabus model + capped research tools + cost',
  anthCalls[0].body.model===C.CLAUDE_MODELS.sonnet5 &&
  anthCalls[0].body.tools[0].max_uses===3 &&
  cl.some(e=>e.operation==='syllabus'&&e.domainId==='curr_domain'&&e.webSearchRequests===1));

const curriculumTopic = db.makeTopic({
  id:'curr_topic',
  name:syllabusDraft.name,
  domainId:'curr_domain',
  syllabus:syllabusDraft.syllabus,
});
await db.dbPutTopic(curriculumTopic);
anthCalls=[];
anthReply=()=>({
  content:[{type:'text',text:'This is a connected, audio-ready lesson script.',citations:[
    {type:'web_search_result_location',url:'https://example.com/lesson',title:'Lesson source'},
  ]}],
  usage:{input_tokens:30,output_tokens:60,server_tool_use:{web_search_requests:1}},
});
const builtLesson = await curriculum.buildLessonFromSlot({
  topicId:'curr_topic',
  slotId:syllabusDraft.syllabus.slots[0].id,
});
const storedCurriculumTopic = await db.dbGetTopic('curr_topic');
check('curriculum: slot builds reviewable draft lesson',
  builtLesson.status==='draft' &&
  builtLesson.audioBlob===null &&
  builtLesson.topicId==='curr_topic' &&
  builtLesson.domainId==='curr_domain' &&
  builtLesson.syllabusSlotId===syllabusDraft.syllabus.slots[0].id &&
  builtLesson.draftModel===C.CLAUDE_MODELS.opus &&
  builtLesson.researchSources[0]?.url==='https://example.com/lesson' &&
  builtLesson.position===1 &&
  builtLesson.text.includes('audio-ready lesson script'));
check('curriculum: lesson uses configured model + research tools',
  anthCalls.at(-1).body.model===C.CLAUDE_MODELS.opus &&
  anthCalls.at(-1).body.tools[0].type==='web_search_20260318');
check('curriculum: built lesson links back to syllabus slot',
  storedCurriculumTopic.syllabus.slots[0].lessonId===builtLesson.id);
const builtAgain = await curriculum.buildLessonFromSlot({
  topicId:'curr_topic',
  slotId:syllabusDraft.syllabus.slots[0].id,
});
check('curriculum: repeated build returns linked lesson', builtAgain.id===builtLesson.id);

// ============ STATS (pure helpers for Domain/Topic/Lesson surfaces) ============
const Sdomain = 'dom_s';
const Stopics = [
  { id:'t1', domainId:Sdomain },
  { id:'t2', domainId:Sdomain, archivedAt:'x' }, // archived → not live
  { id:'t3', domainId:'other' },
];
const Slessons = [
  { id:'l1', topicId:'t1', status:'published', lastPlayedAt:'2026-01-01', durationSeconds:60 },
  { id:'l2', topicId:'t1', status:'draft', position:2 },
  { id:'l3', topicId:'t1', status:'published', position:1, durationSeconds:30 },
  { id:'l4', topicId:'t3', status:'published', durationSeconds:120 },
  { id:'l5', topicId:null, status:'draft' }, // unfiled
  { id:'l6', topicId:'t1', status:'published', deletedAt:'x', durationSeconds:99 }, // deleted → not live
  { id:'l7', topicId:null, domainId:Sdomain, status:'published', lastPlayedAt:'2026-01-02', durationSeconds:45 }, // loose inside domain
];
check('stats.isLive', stats.isLive({})===true && stats.isLive({archivedAt:'x'})===false && stats.isLive(null)===false);
check('stats.topicsInDomain excludes archived + other-domain', JSON.stringify(stats.topicsInDomain(Stopics,Sdomain).map(t=>t.id))==='["t1"]');
check('stats.lessonsInTopic excludes deleted', JSON.stringify(stats.lessonsInTopic(Slessons,'t1').map(l=>l.id).sort())==='["l1","l2","l3"]');
check('stats.orderLessons position-then-nulls-last', JSON.stringify(stats.orderLessons(stats.lessonsInTopic(Slessons,'t1')).map(l=>l.id))==='["l3","l2","l1"]');
const tst = stats.topicStats(Slessons,'t1');
check('stats.topicStats counts', tst.total===3 && tst.published===2 && tst.drafts===1 && tst.played===1 && tst.listeningSeconds===90);
const dst = stats.domainStats(Stopics,Slessons,Sdomain);
check('stats.domainStats counts domain loose lessons', dst.topics===1 && dst.lessons===4 && dst.played===2 && dst.published===3 && dst.listeningSeconds===135);
check('stats.looseLessonsInDomain = topicId null + domainId', JSON.stringify(stats.looseLessonsInDomain(Slessons,Sdomain).map(l=>l.id))==='["l7"]');
check('stats.unfiledLessons = topicId null + live', JSON.stringify(stats.unfiledLessons(Slessons).map(l=>l.id))==='["l5","l7"]');

// ============ HOME DASHBOARD ============
localStorage.removeItem(home.HOME_PINNED_TOPICS_KEY);
let homePins = home.togglePinnedTopic('topic_old');
homePins = home.togglePinnedTopic('topic_pinned', homePins);
check('home pins: latest first + persisted',
  JSON.stringify(homePins)==='["topic_pinned","topic_old"]' &&
  JSON.stringify(home.readPinnedTopicIds())===JSON.stringify(homePins));
homePins = home.togglePinnedTopic('topic_old', homePins);
check('home pins: toggle removes topic', JSON.stringify(homePins)==='["topic_pinned"]');
homePins = home.writePinnedTopicIds(['a','b','c','d','e']);
check('home pins: capped at four', JSON.stringify(homePins)==='["a","b","c","d"]');

const homeTopics = [
  { id:'topic_recent', name:'Recent', domainId:'home_dom_recent', updatedAt:'2026-07-04', archivedAt:null, deletedAt:null },
  { id:'topic_older', name:'Older', domainId:'home_dom_old', updatedAt:'2026-07-03', archivedAt:null, deletedAt:null },
  { id:'topic_pinned', name:'Pinned', domainId:'home_dom_old', updatedAt:'2026-07-01', archivedAt:null, deletedAt:null },
  { id:'topic_archived', name:'Archived', domainId:'home_dom_recent', updatedAt:'2026-07-05', archivedAt:'x', deletedAt:null },
];
const homeLessons = [
  { id:'hr1', topicId:'topic_recent', domainId:'home_dom_recent', status:'published', audioBlob:{}, createdAt:'2026-07-02T10:00:00Z', lastPlayedAt:'2026-07-06T10:00:00Z', archivedAt:null, deletedAt:null },
  { id:'hr2', topicId:'topic_recent', status:'published', audioBlob:{}, createdAt:'2026-07-03T10:00:00Z', lastPlayedAt:'2026-07-05T10:00:00Z', archivedAt:null, deletedAt:null },
  { id:'ho1', topicId:'topic_older', status:'published', audioBlob:{}, createdAt:'2026-07-04T10:00:00Z', lastPlayedAt:'2026-07-04T10:00:00Z', archivedAt:null, deletedAt:null },
  { id:'ha1', topicId:'topic_archived', status:'published', audioBlob:{}, createdAt:'2026-07-05T10:00:00Z', lastPlayedAt:'2026-07-06T11:00:00Z', archivedAt:null, deletedAt:null },
  { id:'draft_no_audio', topicId:'topic_recent', status:'draft', createdAt:'2026-07-07T10:00:00Z', archivedAt:null, deletedAt:null },
];
const homeDomains = [
  { id:'home_dom_old', name:'Old', updatedAt:'2026-07-01', archivedAt:null, deletedAt:null },
  { id:'home_dom_recent', name:'Recent', updatedAt:'2026-07-02', archivedAt:null, deletedAt:null },
];
const listeningTopics = home.homeListeningTopics(homeTopics, homeLessons, ['topic_pinned']);
check('home listening: pinned first then unique recent topics',
  JSON.stringify(listeningTopics.map(entry=>entry.topic.id))==='["topic_pinned","topic_recent","topic_older"]');
check('home listening: latest played lesson attached',
  listeningTopics.find(entry=>entry.topic.id==='topic_recent')?.lastPlayedLesson.id==='hr1');
const listeningLessons = home.homeListeningLessons(homeLessons);
check('home listening lessons: playable audio only, recent first',
  JSON.stringify(listeningLessons.map(lesson=>lesson.id))==='["ha1","hr1","hr2","ho1"]');
check('home starter lesson: prompt seed fallback',
  home.starterLesson([{ id:'example_lesson_prompts', title:'Tips for good prompts', deletedAt:null }]).id==='example_lesson_prompts');
check('home recent domains: actioned by lesson playback',
  JSON.stringify(home.recentDomains(homeDomains, homeTopics, homeLessons).map(domain=>domain.id))==='["home_dom_recent","home_dom_old"]');
check('home recent topics: actioned by lesson playback',
  JSON.stringify(home.recentTopics(homeTopics, homeLessons).map(topic=>topic.id))==='["topic_recent","topic_older","topic_pinned"]');

const queueTopics = [
  { id:'queue_review', name:'Review', updatedAt:'2026-07-06', syllabus:{ slots:[{id:'slot_review',title:'Review slot',position:1,lessonId:'draft_review'}] } },
  { id:'queue_build', name:'Build', updatedAt:'2026-07-05', syllabus:{ slots:[{id:'slot_build',title:'Next slot',position:1,lessonId:null}] } },
  { id:'queue_plan', name:'Plan', updatedAt:'2026-07-04', syllabus:null },
  { id:'queue_done', name:'Done', updatedAt:'2026-07-03', syllabus:{ slots:[{id:'slot_done',title:'Done',position:1,lessonId:'published_done'}] } },
];
const queueLessons = [
  { id:'draft_review', topicId:'queue_review', status:'draft', position:1 },
  { id:'published_done', topicId:'queue_done', status:'published', position:1 },
];
const homeQueue = home.homeBuildQueue(queueTopics, queueLessons);
check('home build queue: review, build, and syllabus work only',
  JSON.stringify(homeQueue.map(item=>item.kind))==='["review","build","syllabus"]');
check('home build queue: links review item to its lesson',
  homeQueue[0].lesson.id==='draft_review' && homeQueue[1].detail==='Next slot');

let pass=0; for(const [n,c] of results){ console.log((c?'PASS':'FAIL')+' — '+n); if(c)pass++; }
console.log(`\n${pass}/${results.length} checks passed`);
if(pass!==results.length) process.exit(1);
