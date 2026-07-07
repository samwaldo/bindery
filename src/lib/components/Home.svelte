<script>
  import { route, go } from '../stores/app.svelte.js';
  import { dbGetAllDomains, dbGetAllTopics, dbGetAllItems, ensureDefaultDomain, normalizeDomainPlate } from '../db.js';
  import { player, loadItemIntoPlayer } from '../stores/player.svelte.js';
  import { openChat } from '../stores/chat.svelte.js';
  import { domainStats, topicStats } from '../stats.js';
  import {
    homeBuildQueue, homeListeningLessons, recentDomains, recentTopics, starterLesson,
  } from '../home.js';
  import { formatTime } from '../format.js';
  import { normalizeSyllabus } from '../curriculum.js';
  import Domain from './Domain.svelte';
  import Topic from './Topic.svelte';
  import Lesson from './Lesson.svelte';
  import NewDomainModal from './NewDomainModal.svelte';
  import NewTopicModal from './NewTopicModal.svelte';

  let domains = $state([]);
  let topics = $state([]);
  let lessons = $state([]);
  let newDomainOpen = $state(false);
  let newTopicOpen = $state(false);

  // Only the launcher needs its own data; the drill-in surfaces load their own.
  let isLauncher = $derived(route.tab === 'home' && route.view === 'home');

  async function reload() {
    await ensureDefaultDomain();
    [domains, topics, lessons] = await Promise.all([dbGetAllDomains(), dbGetAllTopics(), dbGetAllItems()]);
  }
  $effect(() => {
    route.tab; route.view; player.lessonsBump;
    if (isLauncher) reload();
  });

  let visibleDomains = $derived(domains.filter(d => !d.archivedAt && !d.deletedAt));
  let listeningLessons = $derived(homeListeningLessons(lessons));
  let suggestedStarter = $derived(starterLesson(lessons));
  let domainShelf = $derived(recentDomains(visibleDomains, topics, lessons));
  let topicShelf = $derived(recentTopics(topics, lessons));
  let buildQueue = $derived(homeBuildQueue(topics, lessons));

  function domainForTopic(topic) {
    return visibleDomains.find(domain => domain.id === topic.domainId) || null;
  }

  function topicForLesson(lesson) {
    return lesson.topicId ? topics.find(topic => topic.id === lesson.topicId) || null : null;
  }

  function domainForLesson(lesson) {
    const lessonTopic = topicForLesson(lesson);
    const domainId = lesson.domainId || lessonTopic?.domainId;
    return visibleDomains.find(domain => domain.id === domainId) || null;
  }

  function lessonFilingLabel(lesson) {
    const lessonTopic = topicForLesson(lesson);
    if (lessonTopic) return lessonTopic.name;
    const lessonDomain = domainForLesson(lesson);
    return lessonDomain ? `${lessonDomain.name} · Loose` : 'Loose Leaf';
  }

  function openLibrary(segment = null) {
    if (segment) localStorage.setItem('platen_library_segment', segment);
    go('#library');
  }

  function relativeDate(timestamp) {
    if (!timestamp) return 'Pinned';
    const elapsed = Date.now() - new Date(timestamp).getTime();
    const days = Math.max(0, Math.floor(elapsed / 86_400_000));
    if (days === 0) return 'Played today';
    if (days === 1) return 'Played yesterday';
    if (days < 7) return `Played ${days} days ago`;
    return `Played ${new Date(timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  }

  function playLesson(lesson) {
    const el = player.audioEl;
    if (player.current?.id === lesson.id && player.playing) el.pause();
    else if (player.current?.id === lesson.id) el.play().catch(() => {});
    else { loadItemIntoPlayer(lesson); el.play().catch(() => {}); }
  }

  function playLabel(lesson) {
    return player.current?.id === lesson.id && player.playing ? 'Pause' : 'Play';
  }

  function buildHref(item) {
    return item.lesson
      ? `#home/lesson/${encodeURIComponent(item.lesson.id)}`
      : `#home/topic/${encodeURIComponent(item.topic.id)}`;
  }
</script>

{#if route.tab === 'home' && route.view === 'domain'}
  <Domain />
{:else if route.tab === 'home' && route.view === 'topic'}
  <Topic />
{:else if route.tab === 'home' && route.view === 'lesson'}
  <Lesson />
{:else if route.tab === 'home'}
  <div class="home-dashboard">
    <section class="home-hero home-dashboard-hero press-sheet">
      <h2 class="bleed-title" data-title="Home">Home</h2>
    </section>

    <section class="home-band home-listening-band">
      <button type="button" class="home-band-head" onclick={() => openLibrary('all')}>
        <span>
          <strong>Keep listening</strong>
        </span>
        <span class="home-band-link">Open Library →</span>
      </button>
      {#if listeningLessons.length}
        <div class="home-lesson-grid">
          {#each listeningLessons as lesson (lesson.id)}
            {@const lessonTopic = topicForLesson(lesson)}
            {@const lessonDomain = domainForLesson(lesson)}
            <article class={`home-lesson-card zone-${normalizeDomainPlate(lessonDomain?.plate)}`}>
              <button type="button" class="home-lesson-play" onclick={() => playLesson(lesson)} aria-label={`${playLabel(lesson)} ${lesson.title || 'lesson'}`}>
                {#if player.current?.id === lesson.id && player.playing}
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h4v12H6zm8 0h4v12h-4z"/></svg>
                {:else}
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                {/if}
              </button>
              <button type="button" class="home-lesson-open" onclick={() => go(`#home/lesson/${encodeURIComponent(lesson.id)}`)}>
                <span class="home-lesson-title">{lesson.title || 'Untitled'}</span>
                <span class="home-lesson-meta">
                  {lessonFilingLabel(lesson)} · {formatTime(lesson.durationSeconds || 0)}
                  {lesson.lastPlayedAt ? ` · ${relativeDate(lesson.lastPlayedAt)}` : ''}
                </span>
              </button>
            </article>
          {/each}
        </div>
      {:else}
        <div class="home-starter-card">
          <div>
            <strong>Start with a short press check</strong>
            <span>{suggestedStarter ? suggestedStarter.title : 'Make good prompts'}</span>
            <small>Open the starter lesson, render it once, then Home becomes one-click listening.</small>
          </div>
          <button type="button" class="home-quick-btn" onclick={() => suggestedStarter && go(`#home/lesson/${encodeURIComponent(suggestedStarter.id)}`)} disabled={!suggestedStarter}>
            Open starter
          </button>
        </div>
      {/if}
    </section>

    <section class="home-band">
      <button type="button" class="home-band-head" onclick={() => openLibrary('domains')}>
        <span>
          <strong>Browse Domains</strong>
        </span>
        <span class="home-band-link">See all →</span>
      </button>
      <div class="domain-launcher" aria-label="Domains">
        {#if visibleDomains.length === 0}
          <div class="lib-empty">
            <div class="big">Preparing your domains</div>
            <div>Reload the page if this does not resolve.</div>
          </div>
        {:else}
          {#each domainShelf as domain (domain.id)}
            {@const st = domainStats(topics, lessons, domain.id)}
            <button type="button" class={`domain-card zone-${normalizeDomainPlate(domain.plate)}`} onclick={() => go(`#home/domain/${encodeURIComponent(domain.id)}`)}>
              <span class="spot-stamp domain-stamp">D</span>
              <span class="domain-card-body">
                <span class="domain-card-name">{domain.name}</span>
                <span class="domain-card-meta">{st.topics} topic{st.topics !== 1 ? 's' : ''} · {st.lessons} lesson{st.lessons !== 1 ? 's' : ''} · {st.played}/{st.lessons} played</span>
                {#if domain.seedPrompt}<span class="domain-card-seed">{domain.seedPrompt}</span>{/if}
              </span>
            </button>
          {/each}
        {/if}
      </div>
    </section>

    <section class="home-band">
      <button type="button" class="home-band-head" onclick={() => openLibrary('topics')}>
        <span>
          <strong>Browse Topics</strong>
        </span>
        <span class="home-band-link">See all →</span>
      </button>
      <div class="home-topic-shelf">
        {#if topicShelf.length === 0}
          <div class="lib-empty">
            <div class="big">No topics yet</div>
            <div>Create a topic when you want a lesson sequence instead of a loose page.</div>
          </div>
        {:else}
          {#each topicShelf as topic (topic.id)}
            {@const domain = domainForTopic(topic)}
            {@const st = topicStats(lessons, topic.id)}
            <button type="button" class={`topic-card zone-${normalizeDomainPlate(domain?.plate)}`} onclick={() => go(`#home/topic/${encodeURIComponent(topic.id)}`)}>
              <span class="spot-stamp topic-stamp">T</span>
              <span class="topic-card-body">
                <span class="topic-card-name">{topic.name}</span>
                <span class="topic-card-meta">
                  <span>{domain?.name || 'Domain'}</span><span class="sep">·</span>
                  <span>{st.published}/{st.total} audio ready</span>
                </span>
              </span>
            </button>
          {/each}
        {/if}
      </div>
    </section>

    <section class="home-band home-start-band">
      <div class="home-band-head static">
        <span>
          <strong>Start Something</strong>
        </span>
      </div>
      <div class="home-start-grid">
        <button type="button" onclick={() => newTopicOpen = true}>
          <span class="home-start-mark">T</span><strong>New topic</strong><small>Plan a syllabus and build lessons</small>
        </button>
        <button type="button" onclick={() => newDomainOpen = true}>
          <span class="home-start-mark">D</span><strong>New domain</strong><small>Open a new area of learning</small>
        </button>
        <button type="button" onclick={() => openChat('oneoff')}>
          <span class="home-start-mark">?</span><strong>Ask anything</strong><small>Open a clean one-off conversation</small>
        </button>
        <button type="button" onclick={() => go('#studio')}>
          <span class="home-start-mark">S</span><strong>Open Studio</strong><small>Use the manual text-to-audio bench</small>
        </button>
      </div>
    </section>

    {#if buildQueue.length}
      <section class="home-band home-building-band">
        <button type="button" class="home-band-head" onclick={() => openLibrary('topics')}>
          <span>
            <strong>Continue Building</strong>
          </span>
          <span class="home-band-link">Open all topics →</span>
        </button>
        <div class="home-build-list">
          {#each buildQueue as item (item.topic.id)}
            {@const domain = domainForTopic(item.topic)}
            {@const planned = normalizeSyllabus(item.topic.syllabus).slots.length}
            <button type="button" class={`home-build-row zone-${normalizeDomainPlate(domain?.plate)}`} onclick={() => go(buildHref(item))}>
              <span class="home-build-plate"></span>
              <span class="home-build-copy">
                <strong>{item.topic.name}</strong>
                <small>{domain?.name || 'Domain'} · {planned || topicStats(lessons, item.topic.id).total} lesson{(planned || topicStats(lessons, item.topic.id).total) === 1 ? '' : 's'} · {item.detail}</small>
              </span>
              <span class="home-build-action">{item.label} →</span>
            </button>
          {/each}
        </div>
      </section>
    {/if}
  </div>

  <NewDomainModal open={newDomainOpen} onClose={() => newDomainOpen = false} />
  <NewTopicModal open={newTopicOpen} domains={domains} onClose={() => newTopicOpen = false} />
{/if}
