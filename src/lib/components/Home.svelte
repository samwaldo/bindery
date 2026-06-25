<script>
  import { route, go } from '../stores/app.svelte.js';
  import { dbGetAllDomains, dbGetAllTopics, dbGetAllItems, ensureDefaultDomain, normalizeDomainPlate } from '../db.js';
  import { player } from '../stores/player.svelte.js';
  import { openChat } from '../stores/chat.svelte.js';
  import { domainStats } from '../stats.js';
  import Domain from './Domain.svelte';
  import Topic from './Topic.svelte';
  import Lesson from './Lesson.svelte';
  import NewDomainModal from './NewDomainModal.svelte';

  let domains = $state([]);
  let topics = $state([]);
  let lessons = $state([]);
  let newDomainOpen = $state(false);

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
</script>

{#if route.tab === 'home' && route.view === 'domain'}
  <Domain />
{:else if route.tab === 'home' && route.view === 'topic'}
  <Topic />
{:else if route.tab === 'home' && route.view === 'lesson'}
  <Lesson />
{:else if route.tab === 'home'}
  <section class="home-hero press-sheet">
    <div>
      <div class="cap">Home</div>
      <h2 class="bleed-title" data-title="Choose a domain">Choose a domain</h2>
      <p>Domains are your top-level shelves. Open one to see its topics and lessons, or start a new one.</p>
    </div>
    <div class="home-hero-actions">
      <button type="button" class="home-quick-btn" onclick={() => openChat('oneoff')}>Ask anything</button>
      <button type="button" class="home-quick-btn secondary" onclick={() => go('#studio')}>Open Studio</button>
    </div>
  </section>

  <section class="domain-launcher" aria-label="Domains">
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
      <button type="button" class="domain-card domain-card-add" onclick={() => newDomainOpen = true}>
        <span class="spot-stamp domain-add-stamp">+</span>
        <span class="domain-card-body">
          <span class="domain-card-name">New domain</span>
          <span class="domain-card-meta">A name and a seed — that's all it takes.</span>
        </span>
      </button>
    {/if}
  </section>

  <NewDomainModal open={newDomainOpen} onClose={() => newDomainOpen = false} />
{/if}
