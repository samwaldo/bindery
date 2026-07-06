<script>
  import { route, go } from '../stores/app.svelte.js';
  import { dbGetAllDomains, dbGetAllTopics, dbGetAllItems, ensureDefaultDomain, normalizeDomainPlate } from '../db.js';
  import { player } from '../stores/player.svelte.js';
  import { openChat } from '../stores/chat.svelte.js';
  import { domainStats, topicStats } from '../stats.js';
  import {
    homeBuildQueue, homeListeningTopics, readPinnedTopicIds, togglePinnedTopic,
  } from '../home.js';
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
  let pinnedTopicIds = $state(readPinnedTopicIds());

  // Only the launcher needs its own data; the drill-in surfaces load their own.
  let isLauncher = $derived(route.tab === 'home' && route.view === 'home');

  async function reload() {
    await ensureDefaultDomain();
    [domains, topics, lessons] = await Promise.all([dbGetAllDomains(), dbGetAllTopics(), dbGetAllItems()]);
    pinnedTopicIds = readPinnedTopicIds();
  }
  $effect(() => {
    route.tab; route.view; player.lessonsBump;
    if (isLauncher) reload();
  });

  let visibleDomains = $derived(domains.filter(d => !d.archivedAt && !d.deletedAt));
  let listeningTopics = $derived(homeListeningTopics(topics, lessons, pinnedTopicIds));
  let buildQueue = $derived(homeBuildQueue(topics, lessons));

  function domainForTopic(topic) {
    return visibleDomains.find(domain => domain.id === topic.domainId) || null;
  }

  function openLibrary(segment = null) {
    if (segment) localStorage.setItem('platen_library_segment', segment);
    go('#library');
  }

  function toggleTopicPin(topicId) {
    pinnedTopicIds = togglePinnedTopic(topicId, pinnedTopicIds);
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
      <div>
        <div class="cap">Home</div>
        <h2 class="bleed-title" data-title="Pick up the thread">Pick up the thread</h2>
        <p>Return to what you were hearing, browse your shelves, or start a fresh leaf.</p>
      </div>
      <div class="home-hero-actions">
        <button type="button" class="home-quick-btn" onclick={() => newTopicOpen = true}>New topic</button>
        <button type="button" class="home-quick-btn secondary" onclick={() => openChat('oneoff')}>Ask anything</button>
      </div>
    </section>

    {#if listeningTopics.length}
      <section class="home-band home-listening-band">
        <button type="button" class="home-band-head" onclick={() => openLibrary('all')}>
          <span>
            <span class="cap">Continue listening</span>
            <strong>Recently played and pinned topics</strong>
          </span>
          <span class="home-band-link">Open all audio →</span>
        </button>
        <div class="home-listening-grid">
          {#each listeningTopics as entry (entry.topic.id)}
            {@const domain = domainForTopic(entry.topic)}
            {@const st = topicStats(lessons, entry.topic.id)}
            <article class={`home-topic-card zone-${normalizeDomainPlate(domain?.plate)}`}>
              <button
                type="button"
                class="home-topic-open"
                onclick={() => go(`#home/topic/${encodeURIComponent(entry.topic.id)}`)}
              >
                <span class="spot-stamp topic-stamp">T</span>
                <span class="home-topic-copy">
                  <span class="home-topic-domain">{domain?.name || 'Loose Leaf'}</span>
                  <span class="home-topic-name">{entry.topic.name}</span>
                  <span class="home-topic-recent">
                    {relativeDate(entry.lastPlayedAt)}
                    {entry.lastPlayedLesson ? ` · ${entry.lastPlayedLesson.title}` : ''}
                  </span>
                  <span class="home-topic-progress">{st.played}/{st.total} played · {st.published} audio ready</span>
                </span>
              </button>
              <button
                type="button"
                class:active={entry.pinned}
                class="home-topic-pin"
                aria-label={entry.pinned ? `Unpin ${entry.topic.name}` : `Pin ${entry.topic.name}`}
                title={entry.pinned ? 'Unpin from Home' : 'Pin to Home'}
                onclick={() => toggleTopicPin(entry.topic.id)}
              >★</button>
            </article>
          {/each}
        </div>
      </section>
    {/if}

    <section class="home-band">
      <button type="button" class="home-band-head" onclick={() => openLibrary()}>
        <span>
          <span class="cap">Browse domains</span>
          <strong>Pick up a subject</strong>
        </span>
        <span class="home-band-link">Open Library →</span>
      </button>
      <div class="domain-launcher" aria-label="Domains">
        {#if visibleDomains.length === 0}
          <div class="lib-empty">
            <div class="big">Preparing your domains</div>
            <div>Reload the page if this does not resolve.</div>
          </div>
        {:else}
          {#each visibleDomains as domain (domain.id)}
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

    <section class="home-band home-start-band">
      <div class="home-band-head static">
        <span>
          <span class="cap">Start something</span>
          <strong>Four ways into the workshop</strong>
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
            <span class="cap">Continue building</span>
            <strong>Work waiting in your topics</strong>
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
