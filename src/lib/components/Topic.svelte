<script>
  import { route, go } from '../stores/app.svelte.js';
  import {
    dbGetTopic, dbGetDomain, dbGetAllItems, dbUpdateItem, dbDeleteTopic, normalizeDomainPlate,
  } from '../db.js';
  import { buildLessonFromSlot, normalizeSyllabus } from '../curriculum.js';
  import { player } from '../stores/player.svelte.js';
  import { openChat } from '../stores/chat.svelte.js';
  import { showToast, showModal } from '../stores/ui.svelte.js';
  import { orderLessons, lessonsInTopic, topicStats } from '../stats.js';
  import { formatTime } from '../format.js';
  import { claudeModelLabel } from '../constants.js';
  import { readPinnedTopicIds, removePinnedTopic, togglePinnedTopic } from '../home.js';
  import LessonRow from './LessonRow.svelte';
  import NewTopicModal from './NewTopicModal.svelte';

  let topic = $state(null);
  let domain = $state(null);
  let lessons = $state([]);
  let notFound = $state(false);
  let syllabusOpen = $state(false);
  let buildingSlotId = $state(null);
  let buildError = $state('');
  let pinnedToHome = $state(false);

  async function reload() {
    const id = route.topicId;
    if (!id) return;
    const loadedTopic = await dbGetTopic(id);
    if (!loadedTopic) { topic = null; notFound = true; return; }
    notFound = false;
    topic = loadedTopic;
    pinnedToHome = readPinnedTopicIds().includes(loadedTopic.id);
    domain = loadedTopic.domainId ? await dbGetDomain(loadedTopic.domainId) : null;
    lessons = await dbGetAllItems();
  }
  $effect(() => {
    route.topicId; route.view; player.lessonsBump;
    if (route.view === 'topic' && route.topicId) reload();
  });

  let orderedLessons = $derived(topic ? orderLessons(lessonsInTopic(lessons, topic.id)) : []);
  let stats = $derived(topic ? topicStats(lessons, topic.id) : { total: 0, played: 0, drafts: 0, listeningSeconds: 0 });
  let syllabus = $derived(topic ? normalizeSyllabus(topic.syllabus) : normalizeSyllabus(null));
  let linkedLessonIds = $derived(new Set(syllabus.slots.map(slot => slot.lessonId).filter(Boolean)));
  let otherLessons = $derived(orderedLessons.filter(lesson => !linkedLessonIds.has(lesson.id)));
  let nextPlannedSlot = $derived(syllabus.slots.find(slot => !slot.lessonId) || null);
  let completedSlots = $derived(syllabus.slots.filter(slot => {
    const lesson = slot.lessonId ? lessons.find(item => item.id === slot.lessonId) : null;
    return lesson?.status === 'published';
  }).length);
  let backHref = $derived(
    route.tab === 'library' ? '#library'
    : (topic?.domainId ? `#home/domain/${encodeURIComponent(topic.domainId)}` : '#home')
  );
  let backLabel = $derived(route.tab === 'library' ? 'Library' : (domain ? domain.name : 'Home'));
  let lessonHrefFor = $derived((id) => `#${route.tab}/lesson/${encodeURIComponent(id)}`);
  let zoneClass = $derived(domain ? `zone-${normalizeDomainPlate(domain.plate)}` : 'zone-cyan');

  function lessonForSlot(slot) {
    return slot.lessonId
      ? lessons.find(item => item.id === slot.lessonId && item.topicId === topic.id) || null
      : null;
  }

  function slotStatus(slot) {
    const lesson = lessonForSlot(slot);
    if (!lesson) return 'Planned';
    if (lesson.status !== 'published') return 'Script ready';
    if (lesson.lastPlayedAt) return 'Played';
    return 'Audio ready';
  }

  async function buildSlot(slot) {
    if (!topic || buildingSlotId) return;
    buildingSlotId = slot.id;
    buildError = '';
    try {
      const lesson = await buildLessonFromSlot({ topicId: topic.id, slotId: slot.id });
      player.lessonsBump++;
      showToast('Lesson script ready');
      go(lessonHrefFor(lesson.id));
    } catch (error) {
      buildError = error.message === 'NO_ANTHROPIC_KEY'
        ? 'Set your Anthropic API key in Settings to build lesson scripts.'
        : (error.message || 'Lesson generation failed.');
    } finally {
      buildingSlotId = null;
    }
  }

  function deleteTopic() {
    if (!topic) return;
    const topicId = topic.id;
    const name = topic.name || 'this topic';
    showModal({
      title: 'Delete this topic?',
      body: `"${name}" will be deleted. Its lessons move to Loose Leaf — no audio is lost.`,
      confirmText: 'Delete topic',
      onConfirm: async () => {
        const topicLessons = (await dbGetAllItems()).filter(lesson => lesson.topicId === topicId);
        for (const lesson of topicLessons) {
          lesson.topicId = null;
          lesson.domainId = null;
          lesson.position = null;
          lesson.syllabusSlotId = null;
          await dbUpdateItem(lesson);
        }
        await dbDeleteTopic(topicId);
        removePinnedTopic(topicId);
        player.lessonsBump++;
        showToast(`Topic deleted · ${topicLessons.length} lesson${topicLessons.length !== 1 ? 's' : ''} moved to Loose Leaf`);
        go(backHref);
      },
    });
  }

  function toggleHomePin() {
    if (!topic) return;
    const ids = togglePinnedTopic(topic.id);
    pinnedToHome = ids.includes(topic.id);
    showToast(pinnedToHome ? 'Pinned to Home' : 'Removed from Home');
  }
</script>

{#if notFound}
  <div class="lib-empty">
    <div class="big">Topic not found</div>
    <div>It may have been deleted. <button type="button" class="text-link" onclick={() => go(backHref)}>Back →</button></div>
  </div>
{:else if topic}
<div class={`content-surface entered-surface topic-view ${zoneClass}`}>
  <div class="surface-header press-sheet">
    <button class="surface-back" aria-label="Back to {backLabel}" onclick={() => go(backHref)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
    </button>
    <div class="surface-head-text">
      <div class="cap">Topic{domain ? ` · ${domain.name}` : ''}</div>
      <h2 class="surface-title bleed-title" data-title={topic.name}>{topic.name}</h2>
    </div>
    <span class="spot-stamp topic-stamp">T</span>
    <button
      class="surface-icon-btn"
      class:active={pinnedToHome}
      aria-label={pinnedToHome ? 'Unpin topic from Home' : 'Pin topic to Home'}
      title={pinnedToHome ? 'Unpin from Home' : 'Pin to Home'}
      onclick={toggleHomePin}
    >★</button>
    <button class="surface-icon-btn danger" aria-label="Delete topic" title="Delete topic" onclick={deleteTopic}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
    </button>
  </div>

  <div class="surface-stats">
    <div class="stat"><span class="stat-num">{syllabus.slots.length || stats.total}</span><span class="stat-label">lesson{(syllabus.slots.length || stats.total) !== 1 ? 's' : ''}</span></div>
    <div class="stat"><span class="stat-num">{completedSlots}/{syllabus.slots.length || stats.total}</span><span class="stat-label">audio ready</span></div>
    <div class="stat"><span class="stat-num">{stats.played}</span><span class="stat-label">played</span></div>
    {#if stats.listeningSeconds > 0}<div class="stat"><span class="stat-num">{formatTime(stats.listeningSeconds)}</span><span class="stat-label">audio</span></div>{/if}
  </div>

  <section class="syllabus-section">
    <div class="surface-section-head syllabus-head">
      <div>
        <div class="cap">Syllabus</div>
        {#if syllabus.slots.length}
          <div class="syllabus-meta">
            {syllabus.depth} · about {syllabus.targetMinutes} min · {claudeModelLabel(syllabus.lessonModel)}
            {syllabus.researchEnabled ? ' · cited research' : ''}
          </div>
        {/if}
      </div>
      <div class="syllabus-head-actions">
        <button type="button" class="surface-add-btn secondary" onclick={() => syllabusOpen = true}>
          {syllabus.slots.length ? 'Edit syllabus' : 'Create syllabus'}
        </button>
        {#if nextPlannedSlot}
          <button type="button" class="surface-add-btn" disabled={!!buildingSlotId} onclick={() => buildSlot(nextPlannedSlot)}>
            {buildingSlotId === nextPlannedSlot.id ? 'Building script...' : 'Build next lesson'}
          </button>
        {/if}
      </div>
    </div>

    {#if syllabus.description}
      <div class="syllabus-purpose">{syllabus.description}</div>
    {/if}

    {#if syllabus.sources.length}
      <div class="research-source-strip">
        <span class="cap">Syllabus sources</span>
        <div>
          {#each syllabus.sources as source (source.url)}
            <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
          {/each}
        </div>
      </div>
    {/if}

    {#if buildError}
      <div class="curriculum-error">
        {buildError}
        {#if buildError.includes('Settings')}<button type="button" class="text-link" onclick={() => go('#more/settings')}>Open Settings</button>{/if}
      </div>
    {/if}

    {#if syllabus.slots.length}
      <div class="syllabus-sequence">
        {#each syllabus.slots as slot (slot.id)}
          {@const lesson = lessonForSlot(slot)}
          <div class="syllabus-slot-row" class:linked={!!lesson}>
            <div class="syllabus-slot-index">{String(slot.position).padStart(2, '0')}</div>
            <div class="syllabus-slot-copy">
              <div class="syllabus-slot-title">{slot.title}</div>
              {#if slot.brief}<div class="syllabus-slot-brief">{slot.brief}</div>{/if}
              <div class="syllabus-slot-state">{slotStatus(slot)}</div>
            </div>
            {#if lesson}
              <button type="button" class="syllabus-slot-action" onclick={() => go(lessonHrefFor(lesson.id))}>
                {lesson.status === 'published' ? 'Open lesson' : 'Review script'} →
              </button>
            {:else}
              <button type="button" class="syllabus-slot-action build" disabled={!!buildingSlotId} onclick={() => buildSlot(slot)}>
                {buildingSlotId === slot.id ? 'Building...' : 'Build script'}
              </button>
            {/if}
          </div>
        {/each}
      </div>
    {:else}
      <div class="topics-empty syllabus-empty">
        <div class="big">This topic does not have a syllabus yet</div>
        <div>Plan the sequence first, then build each script directly here.</div>
        <button type="button" class="cta" onclick={() => syllabusOpen = true}>Create syllabus</button>
      </div>
    {/if}
  </section>

  {#if otherLessons.length}
    <section class="topic-other-lessons">
      <div class="surface-section-head">
        <div>
          <div class="cap">{syllabus.slots.length ? 'Other lessons' : 'Existing lessons'}</div>
          {#if syllabus.slots.length}<div class="hint">Lessons already in this topic but not linked to a syllabus slot.</div>{/if}
        </div>
      </div>
      <div class="lesson-list">
        {#each otherLessons as lesson (lesson.id)}
          <LessonRow item={lesson} lessonHref={lessonHrefFor(lesson.id)} showPosition={true} />
        {/each}
      </div>
    </section>
  {/if}

  <div class="topic-chat-callout">
    <div>
      <div class="cap">Topic assistant</div>
      <p>Ask for help diagnosing a lesson or thinking through changes. Syllabus and script actions stay in the curriculum above.</p>
    </div>
    <button type="button" class="surface-add-btn secondary" onclick={() => openChat('contextual')}>Open assistant</button>
  </div>
</div>

<NewTopicModal
  open={syllabusOpen}
  {topic}
  domainId={topic.domainId}
  onClose={() => syllabusOpen = false}
  onSaved={() => { syllabusOpen = false; reload(); }}
/>
{/if}
