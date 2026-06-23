<script>
  import { route, go } from '../stores/app.svelte.js';
  import { dbGetAllDomains, dbGetAllTopics, dbGetAllItems, ensureDefaultDomain } from '../db.js';

  let domains = $state([]);
  let topics = $state([]);
  let lessons = $state([]);

  async function reload() {
    await ensureDefaultDomain();
    [domains, topics, lessons] = await Promise.all([dbGetAllDomains(), dbGetAllTopics(), dbGetAllItems()]);
  }

  $effect(() => {
    route.tab;
    if (route.tab === 'home') reload();
  });

  let visibleDomains = $derived(domains.filter(d => !d.archivedAt && !d.deletedAt));
  let visibleTopics = $derived(topics.filter(t => !t.archivedAt && !t.deletedAt));
  let visibleLessons = $derived(lessons.filter(l => !l.archivedAt && !l.deletedAt));

  function domainStats(domain) {
    const domainTopics = visibleTopics.filter(t => t.domainId === domain.id);
    const topicIds = new Set(domainTopics.map(t => t.id));
    const domainLessons = visibleLessons.filter(l => topicIds.has(l.topicId));
    return {
      topics: domainTopics.length,
      lessons: domainLessons.length,
      played: domainLessons.filter(l => l.lastPlayedAt).length,
    };
  }
</script>

<section class="home-hero">
  <div>
    <div class="cap">Home</div>
    <h2>Choose a domain</h2>
    <p>Domains are the top-level shelves for TP-15. Phase 2 gives them a real home; Phase 3 adds the richer domain and topic workrooms.</p>
  </div>
  <button type="button" class="home-quick-btn" onclick={() => go('#studio')}>Open Studio</button>
</section>

<section class="domain-launcher" aria-label="Domains">
  {#if visibleDomains.length === 0}
    <div class="lib-empty">
      <div class="big">Preparing your domains</div>
      <div>Reload the page if this does not resolve.</div>
    </div>
  {:else}
    {#each visibleDomains as domain (domain.id)}
      {@const st = domainStats(domain)}
      <button type="button" class="domain-card" onclick={() => go(`#library/domain/${encodeURIComponent(domain.id)}`)}>
        <span class="spot-stamp domain-stamp">D</span>
        <span class="domain-card-body">
          <span class="domain-card-name">{domain.name}</span>
          <span class="domain-card-meta">{st.topics} topic{st.topics !== 1 ? 's' : ''} · {st.lessons} lesson{st.lessons !== 1 ? 's' : ''} · {st.played}/{st.lessons} played</span>
          {#if domain.seedPrompt}<span class="domain-card-seed">{domain.seedPrompt}</span>{/if}
        </span>
      </button>
    {/each}
  {/if}
</section>
