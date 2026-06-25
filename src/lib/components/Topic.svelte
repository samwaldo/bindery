<script>
  import { route, go } from '../stores/app.svelte.js';
  import {
    dbGetTopic, dbGetDomain, dbGetAllItems, dbUpdateItem, dbDeleteTopic, normalizeDomainPlate,
  } from '../db.js';
  import { player } from '../stores/player.svelte.js';
  import { studio } from '../stores/studio.svelte.js';
  import { openChat } from '../stores/chat.svelte.js';
  import { showToast, showModal } from '../stores/ui.svelte.js';
  import { orderLessons, lessonsInTopic, topicStats } from '../stats.js';
  import { formatTime } from '../format.js';
  import LessonRow from './LessonRow.svelte';

  let topic = $state(null);
  let domain = $state(null);
  let lessons = $state([]);
  let notFound = $state(false);

  async function reload() {
    const id = route.topicId;
    if (!id) return;
    const t = await dbGetTopic(id);
    if (!t) { topic = null; notFound = true; return; }
    notFound = false;
    topic = t;
    domain = t.domainId ? await dbGetDomain(t.domainId) : null;
    lessons = await dbGetAllItems();
  }
  $effect(() => {
    route.topicId; route.view; player.lessonsBump;
    if (route.view === 'topic' && route.topicId) reload();
  });

  let orderedLessons = $derived(topic ? orderLessons(lessonsInTopic(lessons, topic.id)) : []);
  let stats = $derived(topic ? topicStats(lessons, topic.id) : { total: 0, played: 0, drafts: 0, listeningSeconds: 0 });
  let backHref = $derived(
    route.tab === 'library' ? '#library'
    : (topic && topic.domainId ? `#home/domain/${encodeURIComponent(topic.domainId)}` : '#home')
  );
  let backLabel = $derived(route.tab === 'library' ? 'Library' : (domain ? domain.name : 'Home'));
  let lessonHrefFor = $derived((id) => `#${route.tab}/lesson/${encodeURIComponent(id)}`);
  let zoneClass = $derived(domain ? `zone-${normalizeDomainPlate(domain.plate)}` : 'zone-cyan');

  function addLesson() {
    if (!topic) return;
    studio.pendingSaveToTopic = topic.id;
    go('#studio');
  }
  function deleteTopic() {
    if (!topic) return;
    const tid = topic.id;
    const name = topic.name || 'this topic';
    showModal({
      title: 'Delete this topic?',
      body: `"${name}" will be deleted. Its lessons move to Unfiled — no audio is lost.`,
      confirmText: 'Delete topic',
      onConfirm: async () => {
        const ls = (await dbGetAllItems()).filter(l => l.topicId === tid);
        for (const l of ls) { l.topicId = null; l.domainId = null; l.position = null; await dbUpdateItem(l); }
        await dbDeleteTopic(tid);
        player.lessonsBump++;
        showToast(`Topic deleted · ${ls.length} lesson${ls.length !== 1 ? 's' : ''} moved to Unfiled`);
        go(backHref);
      },
    });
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
    <button class="surface-icon-btn danger" aria-label="Delete topic" title="Delete topic" onclick={deleteTopic}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
    </button>
  </div>

  {#if topic.syllabus && topic.syllabus.description}
    <div class="surface-blurb">{topic.syllabus.description}</div>
  {/if}

  <div class="surface-stats">
    <div class="stat"><span class="stat-num">{stats.total}</span><span class="stat-label">lesson{stats.total !== 1 ? 's' : ''}</span></div>
    <div class="stat"><span class="stat-num">{stats.played}</span><span class="stat-label">played</span></div>
    {#if stats.drafts > 0}<div class="stat"><span class="stat-num">{stats.drafts}</span><span class="stat-label">draft{stats.drafts !== 1 ? 's' : ''}</span></div>{/if}
    {#if stats.listeningSeconds > 0}<div class="stat"><span class="stat-num">{formatTime(stats.listeningSeconds)}</span><span class="stat-label">audio</span></div>{/if}
  </div>

  <div class="topic-chat-callout">
    <div>
      <div class="cap">Conversation</div>
      <p>Ask questions inside this topic. Replies use the topic, domain memory, this thread, and recent messages.</p>
    </div>
    <button type="button" class="surface-add-btn" onclick={() => openChat('contextual')}>Open chat</button>
  </div>

  <div class="lesson-list">
    {#if orderedLessons.length === 0}
      <div class="topics-empty">
        <div class="big">No lessons in this topic yet</div>
        <button type="button" class="cta" onclick={addLesson}>+ Add lesson</button>
      </div>
    {:else}
      {#each orderedLessons as l (l.id)}
        <LessonRow item={l} lessonHref={lessonHrefFor(l.id)} showPosition={true} />
      {/each}
      <button type="button" class="lesson-add-card" onclick={addLesson}>+ Add lesson</button>
    {/if}
  </div>
</div>
{/if}
