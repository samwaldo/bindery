<script>
  import { route, go } from '../stores/app.svelte.js';
  import { dbGetDomain, dbGetAllTopics, dbGetAllItems, ensureDefaultDomain, DEFAULT_DOMAIN_ID, normalizeDomainPlate } from '../db.js';
  import { player } from '../stores/player.svelte.js';
  import { domainStats, looseLessonsInDomain, topicStats, topicsInDomain } from '../stats.js';
  import { normalizeSyllabus } from '../curriculum.js';
  import { formatTime } from '../format.js';
  import LessonRow from './LessonRow.svelte';
  import NewTopicModal from './NewTopicModal.svelte';
  import NewDomainModal from './NewDomainModal.svelte';

  let domain = $state(null);
  let topics = $state([]);
  let lessons = $state([]);
  let notFound = $state(false);

  async function reload() {
    const id = route.domainId;
    if (!id) return;
    let d = await dbGetDomain(id);
    if (!d && id === DEFAULT_DOMAIN_ID) d = await ensureDefaultDomain();
    if (!d) { domain = null; notFound = true; return; }
    notFound = false;
    domain = d;
    [topics, lessons] = await Promise.all([dbGetAllTopics(), dbGetAllItems()]);
  }
  $effect(() => {
    route.domainId; route.view; player.lessonsBump;
    if (route.view === 'domain' && route.domainId) reload();
  });

  let domainTopics = $derived(domain ? topicsInDomain(topics, domain.id) : []);
  let sortedTopics = $derived([...domainTopics].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')));
  let looseLessons = $derived(domain ? looseLessonsInDomain(lessons, domain.id).sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')) : []);
  let stats = $derived(domain ? domainStats(topics, lessons, domain.id) : { topics: 0, lessons: 0, played: 0, listeningSeconds: 0 });
  let zoneClass = $derived(domain ? `zone-${normalizeDomainPlate(domain.plate)}` : 'zone-cyan');
  let backHref = $derived(route.tab === 'library' ? '#library' : '#home');
  let topicHrefFor = $derived((id) => `#${route.tab}/topic/${encodeURIComponent(id)}`);
  let lessonHrefFor = $derived((id) => `#${route.tab}/lesson/${encodeURIComponent(id)}`);

  let newTopicOpen = $state(false);
  let editOpen = $state(false);
</script>

{#if notFound}
  <div class="lib-empty">
    <div class="big">Domain not found</div>
    <div>It may have been removed. <button type="button" class="text-link" onclick={() => go(backHref)}>Back →</button></div>
  </div>
{:else if domain}
<div class={`content-surface entered-surface domain-view ${zoneClass}`}>
  <div class="surface-header press-sheet">
    <button class="surface-back" aria-label="Back" onclick={() => go(backHref)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
    </button>
    <div class="surface-head-text">
      <div class="cap">Domain</div>
      <h2 class="surface-title bleed-title" data-title={domain.name}>{domain.name}</h2>
    </div>
    <span class="spot-stamp domain-stamp">D</span>
    <button class="surface-icon-btn" aria-label="Edit domain" title="Edit domain" onclick={() => editOpen = true}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
    </button>
  </div>

  {#if domain.seedPrompt}
    <div class="surface-blurb">{domain.seedPrompt}</div>
  {/if}

  <div class="surface-stats">
    <div class="stat"><span class="stat-num">{stats.topics}</span><span class="stat-label">topic{stats.topics !== 1 ? 's' : ''}</span></div>
    <div class="stat"><span class="stat-num">{stats.lessons}</span><span class="stat-label">lesson{stats.lessons !== 1 ? 's' : ''}</span></div>
    <div class="stat"><span class="stat-num">{stats.played}/{stats.lessons}</span><span class="stat-label">played</span></div>
    {#if stats.listeningSeconds > 0}<div class="stat"><span class="stat-num">{formatTime(stats.listeningSeconds)}</span><span class="stat-label">audio</span></div>{/if}
  </div>

  <div class="surface-section-head">
    <div class="cap">Topics</div>
    <button type="button" class="surface-add-btn" onclick={() => newTopicOpen = true}>+ New topic</button>
  </div>

  <div class="topic-grid">
    {#if sortedTopics.length === 0}
      <div class="topics-empty">
        <div class="big">No topics in this domain yet</div>
        <button type="button" class="cta" onclick={() => newTopicOpen = true}>+ New topic</button>
      </div>
    {:else}
      {#each sortedTopics as t (t.id)}
        {@const st = topicStats(lessons, t.id)}
        {@const plannedCount = normalizeSyllabus(t.syllabus).slots.length}
        {@const lessonCount = plannedCount || st.total}
        <button type="button" class="topic-card" onclick={() => go(topicHrefFor(t.id))}>
          <span class="spot-stamp topic-stamp">T</span>
          <span class="topic-card-body">
            <span class="topic-card-name">{t.name}</span>
            <span class="topic-card-meta">
              <span>{lessonCount} lesson{lessonCount !== 1 ? 's' : ''}</span>
              <span class="sep">·</span>
              <span>{st.published}/{lessonCount} audio ready</span>
              {#if st.drafts > 0}<span class="sep">·</span><span>{st.drafts} draft{st.drafts !== 1 ? 's' : ''}</span>{/if}
            </span>
          </span>
        </button>
      {/each}
    {/if}
  </div>

  {#if looseLessons.length}
    <div class="surface-section-head domain-loose-head">
      <div>
        <div class="cap">Loose in this domain</div>
        <div class="hint">Lessons filed to {domain.name}, not yet placed in a topic.</div>
      </div>
    </div>
    <div class="lesson-list">
      {#each looseLessons as lesson (lesson.id)}
        <LessonRow item={lesson} lessonHref={lessonHrefFor(lesson.id)} />
      {/each}
    </div>
  {/if}
</div>

<NewTopicModal open={newTopicOpen} domainId={domain.id} onClose={() => newTopicOpen = false} />
<NewDomainModal open={editOpen} domain={domain} onClose={() => editOpen = false} onSaved={() => reload()} />
{/if}
