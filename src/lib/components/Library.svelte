<script>
  import { route, go } from '../stores/app.svelte.js';
  import { dbGetAllItems, dbGetAllTopics, dbGetAllDomains, ensureDefaultDomain, normalizeDomainPlate } from '../db.js';
  import { player } from '../stores/player.svelte.js';
  import { domainStats, isLive, unfiledLessons, topicStats } from '../stats.js';
  import { normalizeSyllabus } from '../curriculum.js';
  import LessonRow from './LessonRow.svelte';
  import Domain from './Domain.svelte';
  import Topic from './Topic.svelte';
  import Lesson from './Lesson.svelte';
  import NewTopicModal from './NewTopicModal.svelte';

  // --- data ---
  let lessons = $state([]);
  let topics = $state([]);
  let domains = $state([]);

  let isBrowse = $derived(route.tab === 'library' && route.view === 'library');

  async function reload() {
    await ensureDefaultDomain();
    [lessons, topics, domains] = await Promise.all([dbGetAllItems(), dbGetAllTopics(), dbGetAllDomains()]);
  }
  $effect(() => {
    route.tab; route.view; player.lessonsBump;
    if (isBrowse) reload();
  });

  // --- browse controls ---
  let segment = $state(localStorage.getItem('platen_library_segment') || 'all');
  let searchQuery = $state('');
  let sortOpen = $state(false);
  let starFilter = $state(false);
  function setSegment(s) { segment = s; localStorage.setItem('platen_library_segment', s); }
  const sortOptions = [
    { id: 'newest', label: 'Newest first' },
    { id: 'oldest', label: 'Oldest first' },
    { id: 'recently-played', label: 'Recently played' },
    { id: 'unplayed-first', label: 'Unplayed first' },
    { id: 'title', label: 'Title (A-Z)' },
    { id: 'duration-desc', label: 'Duration (long-short)' },
    { id: 'duration-asc', label: 'Duration (short-long)' },
  ];
  const storedSort = localStorage.getItem('platen_library_sort') || 'newest';
  let sortKey = $state(sortOptions.some(option => option.id === storedSort) ? storedSort : 'newest');
  let sortLabel = $derived(sortOptions.find(o => o.id === sortKey)?.label || 'Newest first');
  function selectSort(id) {
    sortKey = id;
    localStorage.setItem('platen_library_sort', id);
    sortOpen = false;
  }

  let visibleLessons = $derived(lessons.filter(isLive));
  let visibleTopics = $derived(topics.filter(isLive));
  let visibleDomains = $derived(domains.filter(isLive));

  function applyFilterSort(items) {
    let out = [...items];
    if (starFilter) out = out.filter(i => i.starred);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      out = out.filter(i => (i.title || '').toLowerCase().includes(q) || (i.text || '').toLowerCase().includes(q));
    }
    switch (sortKey) {
      case 'newest': out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); break;
      case 'oldest': out.sort((a, b) => a.createdAt.localeCompare(b.createdAt)); break;
      case 'recently-played':
        out.sort((a, b) => {
          if (!a.lastPlayedAt && !b.lastPlayedAt) return b.createdAt.localeCompare(a.createdAt);
          if (!a.lastPlayedAt) return 1;
          if (!b.lastPlayedAt) return -1;
          return b.lastPlayedAt.localeCompare(a.lastPlayedAt);
        });
        break;
      case 'unplayed-first':
        out.sort((a, b) => {
          if (!a.lastPlayedAt && b.lastPlayedAt) return -1;
          if (a.lastPlayedAt && !b.lastPlayedAt) return 1;
          if (!a.lastPlayedAt && !b.lastPlayedAt) return b.createdAt.localeCompare(a.createdAt);
          return b.lastPlayedAt.localeCompare(a.lastPlayedAt);
        });
        break;
      case 'title': out.sort((a, b) => (a.title || '').localeCompare(b.title || '')); break;
      case 'duration-desc': out.sort((a, b) => (b.durationSeconds || 0) - (a.durationSeconds || 0)); break;
      case 'duration-asc': out.sort((a, b) => (a.durationSeconds || 0) - (b.durationSeconds || 0)); break;
    }
    return out;
  }

  let baseLessons = $derived(segment === 'inbox' ? unfiledLessons(visibleLessons) : visibleLessons);
  let lessonList = $derived(applyFilterSort(baseLessons));
  let baseCount = $derived(baseLessons.length);

  let topicCards = $derived.by(() => {
    let t = visibleTopics;
    if (searchQuery) { const q = searchQuery.toLowerCase(); t = t.filter(x => (x.name || '').toLowerCase().includes(q)); }
    return [...t].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  });
  let domainCards = $derived.by(() => {
    let d = visibleDomains;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      d = d.filter(domain => (domain.name || '').toLowerCase().includes(q) || (domain.seedPrompt || '').toLowerCase().includes(q));
    }
    return [...d].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  });
  function domainForId(id) { return domains.find(d => d.id === id) || null; }
  function domainName(id) { return domainForId(id)?.name || 'Domain'; }
  function domainPlate(id) { return normalizeDomainPlate(domainForId(id)?.plate); }
  function topicForLesson(item) { return item.topicId ? topics.find(topic => topic.id === item.topicId) || null : null; }
  function domainForLesson(item) {
    const topic = topicForLesson(item);
    return topic ? domainForId(topic.domainId) : (item.domainId ? domainForId(item.domainId) : null);
  }
  function filingLabel(item) {
    const topic = topicForLesson(item);
    const lessonDomain = domainForLesson(item);
    if (topic) return `${lessonDomain?.name || 'Domain'} / ${topic.name}`;
    return lessonDomain ? `${lessonDomain.name} / Loose` : 'Loose Leaf';
  }
  function filingPlate(item) {
    const lessonDomain = domainForLesson(item);
    return lessonDomain ? normalizeDomainPlate(lessonDomain.plate) : 'yellow';
  }

  // Library owns the yellow plate; individual topic/domain rows keep their own plates.
  let zoneClass = $derived('zone-yellow');
  let heroTitle = $derived(segment === 'inbox' ? 'Loose Leaf' : segment === 'domains' ? 'Domains' : segment === 'topics' ? 'Topics' : 'All audio');

  let newTopicOpen = $state(false);
</script>

{#if route.tab === 'library' && route.view === 'domain'}
  <Domain />
{:else if route.tab === 'library' && route.view === 'topic'}
  <Topic />
{:else if route.tab === 'library' && route.view === 'lesson'}
  <Lesson />
{:else if route.tab === 'library'}
<div class={`library-browse ${zoneClass}`}>
  <section class="home-hero library-hero press-sheet">
    <h2 class="bleed-title" data-title={heroTitle}>{heroTitle}</h2>
  </section>

  <div class="library-controls">
    <div class="library-search">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
      <input type="search" placeholder="Search by title or content..." bind:value={searchQuery} />
    </div>
    {#if segment !== 'topics' && segment !== 'domains'}
      <div class="bespoke-picker library-sort-picker">
        <button type="button" class="bespoke-picker-trigger" aria-expanded={sortOpen} onclick={() => sortOpen = !sortOpen}>
          <span>{sortLabel}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5H7z"/></svg>
        </button>
        {#if sortOpen}
          <div class="bespoke-picker-menu" role="menu">
            {#each sortOptions as opt (opt.id)}
              <button type="button" class:current={sortKey === opt.id} onclick={() => selectSort(opt.id)}>
                <span>{opt.label}</span>
                {#if sortKey === opt.id}<span class="picker-check">✓</span>{/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <button class="star-filter-btn" class:active={starFilter} title="Show favorites only" onclick={() => starFilter = !starFilter}>★</button>
    {/if}
  </div>

  <div class="library-segments">
    <button class="lib-seg" class:active={segment === 'all'} onclick={() => setSegment('all')}>All</button>
    <button class="lib-seg unfiled-seg" class:active={segment === 'inbox'} onclick={() => setSegment('inbox')}>Loose Leaf</button>
    <button class="lib-seg" class:active={segment === 'domains'} onclick={() => setSegment('domains')}>Domains</button>
    <button class="lib-seg" class:active={segment === 'topics'} onclick={() => setSegment('topics')}>Topics</button>
  </div>

  <div class="library-list">
    {#if segment === 'domains'}
      {#if visibleDomains.length === 0}
        <div class="topics-empty"><div class="big">No domains yet</div></div>
      {:else}
        <div class="domain-launcher library-domain-list" aria-label="Domains">
          {#each domainCards as domain (domain.id)}
            {@const st = domainStats(topics, lessons, domain.id)}
            <button type="button" class={`domain-card zone-${normalizeDomainPlate(domain.plate)}`} onclick={() => go(`#library/domain/${encodeURIComponent(domain.id)}`)}>
              <span class="spot-stamp domain-stamp">D</span>
              <span class="domain-card-body">
                <span class="domain-card-name">{domain.name}</span>
                <span class="domain-card-meta">{st.topics} topic{st.topics !== 1 ? 's' : ''} · {st.lessons} lesson{st.lessons !== 1 ? 's' : ''}</span>
                {#if domain.seedPrompt}<span class="domain-card-seed">{domain.seedPrompt}</span>{/if}
              </span>
            </button>
          {/each}
        </div>
      {/if}
    {:else if segment === 'topics'}
      {#if visibleTopics.length === 0}
        <div class="topics-empty"><div class="big">No topics yet</div><button type="button" class="cta" onclick={() => newTopicOpen = true}>+ New topic</button></div>
      {:else}
        {#each topicCards as t (t.id)}
          {@const st = topicStats(lessons, t.id)}
          {@const plannedCount = normalizeSyllabus(t.syllabus).slots.length}
          {@const lessonCount = plannedCount || st.total}
          <button type="button" class={`topic-card zone-${domainPlate(t.domainId)}`} onclick={() => go(`#library/topic/${encodeURIComponent(t.id)}`)}>
            <span class="spot-stamp topic-stamp">T</span>
            <span class="topic-card-body">
              <span class="topic-card-name">{t.name}</span>
              <span class="topic-card-meta">
                <span>{domainName(t.domainId)}</span><span class="sep">·</span>
                <span>{lessonCount} lesson{lessonCount !== 1 ? 's' : ''}</span><span class="sep">·</span>
                <span>{st.published}/{lessonCount} audio ready</span>
              </span>
            </span>
          </button>
        {/each}
        <button type="button" class="topic-card-add" onclick={() => newTopicOpen = true}>+ New topic</button>
      {/if}
    {:else if baseCount === 0}
      <div class="lib-empty">
        <div class="big">Nothing in your {segment === 'inbox' ? 'Loose Leaf' : 'library'} yet</div>
        <div>Make your first one in <button type="button" class="text-link" onclick={() => go('#studio')}>Studio →</button></div>
      </div>
    {:else if lessonList.length === 0}
      <div class="lib-empty"><div class="big">No matches</div><div>Try a different search or clear the filter.</div></div>
    {:else}
      {#each lessonList as item (item.id)}
        <LessonRow
          {item}
          lessonHref={`#library/lesson/${encodeURIComponent(item.id)}`}
          filingLabel={segment === 'all' ? filingLabel(item) : ''}
          filingPlate={filingPlate(item)}
        />
      {/each}
    {/if}
  </div>
</div>

<NewTopicModal open={newTopicOpen} domains={domains} onClose={() => newTopicOpen = false} />
{/if}
