<script>
  import { route, go } from '../stores/app.svelte.js';
  import {
    dbGetAllItems, dbGetAllTopics, dbUpdateItem, dbDeleteItem,
    dbDeleteTopic, dbPutTopic, makeTopic, dbGetAllDomains, ensureDefaultDomain,
  } from '../db.js';
  import { player, loadItemIntoPlayer } from '../stores/player.svelte.js';
  import { studio } from '../stores/studio.svelte.js';
  import { voiceProfiles } from '../stores/profiles.svelte.js';
  import { VOICES, MODELS } from '../constants.js';
  import { escapeHtml, formatTime, formatElapsed, formatBytes, formatCost, speedToPos } from '../format.js';
  import { showToast, showModal } from '../stores/ui.svelte.js';
  import {
    beginGeneration, endGeneration, ttsToBlob, measureDuration,
    computeNextPosition, isGenerating, wasHiddenDuringGen,
  } from '../generate.js';
  import { logTtsCost } from '../cost.js';
  import { getOpenAIKey } from '../keys.js';

  // --- data ---
  let lessons = $state([]);
  let topics = $state([]);
  let domains = $state([]);
  async function reload() {
    await ensureDefaultDomain();
    [lessons, topics, domains] = await Promise.all([dbGetAllItems(), dbGetAllTopics(), dbGetAllDomains()]);
  }
  // reload when the Library tab is shown, when the topic drill-in changes, and
  // when a play-mark updates a lesson (so the played indicator refreshes live).
  $effect(() => {
    route.tab; route.topicId; route.domainId; player.lessonsBump;
    if (route.tab === 'library') reload();
  });

  // --- browse controls ---
  let segment = $state(localStorage.getItem('platen_library_segment') || 'all');
  let searchQuery = $state('');
  let sortKey = $state('newest');
  let starFilter = $state(false);
  let expandedItemId = $state(null);

  function setSegment(s) { segment = s; localStorage.setItem('platen_library_segment', s); }

  let visibleLessons = $derived(lessons.filter(l => !l.archivedAt && !l.deletedAt));
  let visibleDomains = $derived(domains.filter(d => !d.archivedAt && !d.deletedAt));
  let currentDomain = $derived(route.domainId ? visibleDomains.find(d => d.id === route.domainId) : null);
  let visibleTopics = $derived(topics.filter(t => !t.archivedAt && !t.deletedAt && (!route.domainId || t.domainId === route.domainId)));
  let visibleTopicIds = $derived(new Set(visibleTopics.map(t => t.id)));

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

  // current topic (drill-in)
  let currentTopic = $derived(route.topicId ? topics.find(t => t.id === route.topicId) : null);

  // lesson lists per view
  let lessonList = $derived.by(() => {
    if (route.topicId) {
      let l = visibleLessons.filter(x => x.topicId === route.topicId);
      l.sort((a, b) => {
        const pa = a.position == null ? Infinity : a.position;
        const pb = b.position == null ? Infinity : b.position;
        if (pa !== pb) return pa - pb;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      });
      return l;
    }
    let base = route.domainId ? visibleLessons.filter(l => visibleTopicIds.has(l.topicId)) : visibleLessons;
    if (segment === 'inbox') base = base.filter(l => l.topicId == null);
    return applyFilterSort(base);
  });
  let baseCount = $derived.by(() => {
    if (segment === 'inbox') return visibleLessons.filter(l => l.topicId == null).length;
    if (route.domainId) return visibleLessons.filter(l => visibleTopicIds.has(l.topicId)).length;
    return visibleLessons.length;
  });

  // topic cards
  let topicCards = $derived.by(() => {
    let t = visibleTopics;
    if (searchQuery) { const q = searchQuery.toLowerCase(); t = t.filter(x => (x.name || '').toLowerCase().includes(q)); }
    return [...t].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  });
  function topicStats(t) {
    const inTopic = visibleLessons.filter(l => l.topicId === t.id);
    return { total: inTopic.length, played: inTopic.filter(l => l.lastPlayedAt).length };
  }

  function posLabel(lesson) { return lesson.position != null ? String(lesson.position).padStart(2, '0') : '··'; }
  function modelShort(m) { return (m || '').replace('gpt-4o-mini-tts', '4o-mini'); }
  function wordCount(text) { return (text || '').trim().split(/\s+/).filter(Boolean).length; }
  function toggleExpand(id) { expandedItemId = expandedItemId === id ? null : id; }

  // --- inline title edit ---
  let editingTitleId = $state(null);
  let editTitleValue = $state('');
  function startEditTitle(item) { editingTitleId = item.id; editTitleValue = item.title || ''; }
  async function saveEditTitle(item) {
    if (editingTitleId !== item.id) return;
    const newTitle = editTitleValue.trim() || 'Untitled';
    item.title = newTitle;
    await dbUpdateItem(item);
    if (player.current && player.current.id === item.id) player.current.title = newTitle;
    editingTitleId = null;
  }
  function cancelEditTitle() { editingTitleId = null; }
  // focus + select the inline title input when it mounts
  function focusSelect(node) { node.focus(); node.select(); }
  function titleKey(e, item) {
    if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    if (e.key === 'Escape') { editingTitleId = null; }
  }

  // --- actions ---
  function playItem(item) {
    const el = player.audioEl;
    if (player.current && player.current.id === item.id && player.playing) el.pause();
    else if (player.current && player.current.id === item.id) el.play();
    else { loadItemIntoPlayer(item); el.play().catch(() => {}); }
  }
  async function toggleStar(item) { item.starred = !item.starred; await dbUpdateItem(item); }
  function downloadItem(item) {
    const dateStr = item.createdAt.slice(0, 10);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(item.audioBlob);
    a.download = buildDownloadName(item.title, dateStr);
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }
  // filename for downloads (Platen-prefix/date toggles live in Studio; library
  // downloads mirror the source: sanitized title + date).
  function buildDownloadName(title, dateStr) {
    const clean = (title || 'untitled').replace(/[\/\\:*?"<>|]/g, '').replace(/\s+/g, ' ').trim() || 'untitled';
    return `${clean}_${dateStr}.mp3`;
  }
  function sendToStudio(item) {
    studio.title = item.title || '';
    studio.text = item.text || '';
    studio.voice = item.voice;
    studio.model = item.model;
    studio.speed = item.speed;
    studio.instructions = item.instructions || '';
    localStorage.setItem('platen_last_voice', item.voice);
    localStorage.setItem('platen_last_model', item.model);
    localStorage.setItem('platen_last_speed', item.speed);
    go('#studio');
    showToast('Loaded into Studio');
  }
  function deleteItem(item) {
    showModal({
      title: 'Delete this item?',
      body: `"${item.title || 'Untitled'}" will be permanently removed from your library.`,
      confirmText: 'Delete',
      onConfirm: async () => {
        await dbDeleteItem(item.id);
        if (player.current && player.current.id === item.id) {
          player.audioEl && player.audioEl.pause();
          player.current = null; player.shown = false;
        }
        await reload();
        showToast('Deleted');
      },
    });
  }

  let autoTitlingId = $state(null);
  async function autoTitle(item) {
    const apiKey = getOpenAIKey();
    if (!apiKey) { showToast('Set your OpenAI API key in Settings'); return; }
    autoTitlingId = item.id;
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You generate concise filename titles for audio files. Given some text, output a 3-7 word title in kebab-case (lowercase words separated by hyphens). Output ONLY the title — no quotes, no explanation, no punctuation other than hyphens. Examples: four-party-payments-model · stripe-versus-square-comparison · lesson-2-network-effects' },
            { role: 'user', content: (item.text || '').slice(0, 2500) },
          ],
          max_tokens: 30, temperature: 0.3,
        }),
      });
      if (!res.ok) { let msg = `API error ${res.status}`; try { const err = await res.json(); msg = err?.error?.message || msg; } catch {} throw new Error(msg); }
      const data = await res.json();
      let newTitle = (data?.choices?.[0]?.message?.content || '').trim().replace(/^["'`]|["'`]$/g, '').replace(/[.!?]+$/, '').trim();
      if (!newTitle) throw new Error('Empty title returned');
      item.title = newTitle;
      await dbUpdateItem(item);
      if (player.current && player.current.id === item.id) player.current.title = newTitle;
      showToast('Title updated');
    } catch (e) {
      showToast('Auto-title failed: ' + e.message);
    } finally {
      autoTitlingId = null;
    }
  }

  // --- draft render panel ---
  let renderVoiceValue = $state('');
  let renderErr = $state('');
  let renderingId = $state(null);
  let renderLabel = $state('');
  let renderTimer = null;

  function openDraftPanel(item) {
    if (expandedItemId === item.id) { expandedItemId = null; return; }
    expandedItemId = item.id;
    renderErr = '';
    renderVoiceValue = localStorage.getItem('platen_last_profile_id') || '';
    if (renderVoiceValue && !voiceProfiles.some(p => p.id === renderVoiceValue)) renderVoiceValue = '';
  }
  function lastUsedLabel() {
    const v = localStorage.getItem('platen_last_voice') || studio.voice || 'nova';
    const m = localStorage.getItem('platen_last_model') || studio.model || 'gpt-4o-mini-tts';
    const s = parseFloat(localStorage.getItem('platen_last_speed')) || studio.speed || 1.0;
    return `Last used (${v} · ${modelShort(m)} · ${s.toFixed(2)}×)`;
  }
  function resolveRenderSettings(selectValue) {
    if (selectValue) {
      const p = voiceProfiles.find(x => x.id === selectValue);
      if (p) return { voice: p.voice, model: p.model, speed: p.speed, instructions: p.instructions || '' };
    }
    return {
      voice: localStorage.getItem('platen_last_voice') || studio.voice || 'nova',
      model: localStorage.getItem('platen_last_model') || studio.model || 'gpt-4o-mini-tts',
      speed: parseFloat(localStorage.getItem('platen_last_speed')) || studio.speed || 1.0,
      instructions: localStorage.getItem('platen_last_instructions') || '',
    };
  }
  function renderCostLabel(item) { return `Render audio (~${formatCost((item.text || '').length / 1000 * 0.015)})`; }

  async function renderDraft(item) {
    const apiKey = getOpenAIKey();
    if (!apiKey) { renderErr = 'Set your OpenAI API key in Settings.'; return; }
    if (!apiKey.startsWith('sk-')) { renderErr = 'That doesn\'t look like an OpenAI API key — it should start with "sk-".'; return; }
    if (isGenerating()) { renderErr = 'Another generation is in progress. Try again in a moment.'; return; }

    const settings = resolveRenderSettings(renderVoiceValue);
    const text = item.text || '';
    renderErr = '';
    renderingId = item.id;
    renderLabel = 'Rendering · 0:00';
    await beginGeneration();
    const startT = performance.now();
    renderTimer = setInterval(() => { renderLabel = 'Rendering · ' + formatElapsed((performance.now() - startT) / 1000); }, 250);
    try {
      const blob = await ttsToBlob({ apiKey, text, settings });
      const totalSec = (performance.now() - startT) / 1000;
      const duration = await measureDuration(blob);
      item.audioBlob = blob;
      item.voice = settings.voice;
      item.model = settings.model;
      item.speed = settings.speed;
      item.instructions = settings.instructions || null;
      item.durationSeconds = duration;
      item.generationSeconds = totalSec;
      item.fileSizeBytes = blob.size;
      item.audioRenderedAt = new Date().toISOString();
      item.audioIsStale = false;
      item.status = 'published';
      await dbUpdateItem(item);
      logTtsCost({ model: settings.model, chars: text.length, lessonId: item.id, topicId: item.topicId, domainId: item.domainId });
      clearInterval(renderTimer);
      expandedItemId = null;
      await reload();
      showToast('Audio rendered');
    } catch (e) {
      clearInterval(renderTimer);
      let msg = e.message || 'Unknown error';
      const lower = msg.toLowerCase();
      if (lower.includes('failed to fetch') || lower.includes('load failed') || lower.includes('networkerror')) {
        msg = wasHiddenDuringGen()
          ? 'Render interrupted — your screen locked or you switched apps. Tap Render audio to retry.'
          : 'Network error reaching OpenAI. Check your connection and retry.';
      }
      renderErr = msg;
    } finally {
      renderingId = null;
      await endGeneration();
    }
  }

  // --- topic view actions ---
  function backToLibrary() { setSegment('topics'); go(route.domainId ? `#library/domain/${encodeURIComponent(route.domainId)}` : '#library'); }
  function deleteTopic() {
    const topicId = route.topicId;
    if (!topicId) return;
    const t = topics.find(x => x.id === topicId);
    const name = t ? t.name : 'this topic';
    showModal({
      title: 'Delete this topic?',
      body: `"${name}" will be deleted. Its lessons will be moved to Unfiled — no audio is lost.`,
      confirmText: 'Delete topic',
      onConfirm: async () => {
        const ls = (await dbGetAllItems()).filter(l => l.topicId === topicId);
        for (const l of ls) { l.topicId = null; l.domainId = null; l.position = null; await dbUpdateItem(l); }
        await dbDeleteTopic(topicId);
        setSegment('topics');
        showToast(`Topic deleted · ${ls.length} lesson${ls.length !== 1 ? 's' : ''} moved to Unfiled`);
        go('#library');
      },
    });
  }
  function addLessonToTopic(topicId) { studio.pendingSaveToTopic = topicId; go('#studio'); }

  // --- new topic modal ---
  let topicModalOpen = $state(false);
  let topicNameValue = $state('');
  let topicNameInput;
  function openNewTopicModal() { topicNameValue = ''; topicModalOpen = true; setTimeout(() => topicNameInput && topicNameInput.focus(), 30); }
  function closeTopicModal() { topicModalOpen = false; }
  async function createTopic() {
    const name = topicNameValue.trim();
    if (!name) { topicNameInput && topicNameInput.focus(); return; }
    const domain = currentDomain || await ensureDefaultDomain();
    const topic = makeTopic({ name, domainId: domain.id });
    await dbPutTopic(topic);
    closeTopicModal();
    topics = await dbGetAllTopics();
    showToast('Topic created');
    go(`#library/topic/${encodeURIComponent(topic.id)}`);
  }

  // --- move picker ---
  let movePickerLesson = $state(null);
  let moveTopics = $derived.by(() => [...visibleTopics].sort((a, b) => (a.name || '').localeCompare(b.name || '')));
  function openMovePicker(lesson) { movePickerLesson = lesson; }
  function closeMovePicker() { movePickerLesson = null; }
  async function moveLessonTo(lesson, topicId) {
    lesson.topicId = topicId;
    lesson.domainId = topicId ? (topics.find(t => t.id === topicId)?.domainId || null) : null;
    lesson.position = await computeNextPosition(topicId);
    await dbUpdateItem(lesson);
    closeMovePicker();
    const target = topicId ? (topics.find(t => t.id === topicId)?.name || 'topic') : 'Unfiled';
    await reload();
    showToast(`Moved to ${target}`);
  }
</script>

{#if route.topicId}
  <!-- TOPIC VIEW -->
  <div class="topic-view-header" id="topicViewHeader" style="display:flex;">
    <button class="topic-back-btn" id="topicBackBtn" aria-label="Back to library" onclick={backToLibrary}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
    </button>
    <span class="topic-view-name" id="topicViewName">{currentTopic ? currentTopic.name : 'Topic'}</span>
    {#if currentTopic}
      <button class="topic-delete-btn" id="topicDeleteBtn" aria-label="Delete topic" title="Delete topic" onclick={deleteTopic}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
      </button>
    {/if}
  </div>
{:else}
  <!-- BROWSE CONTROLS -->
  <div id="libBrowseControls">
    {#if route.domainId}
      <div class="domain-context-bar">
        <button type="button" class="topic-back-btn" aria-label="Back to Home" onclick={() => go('#home')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
        </button>
        <div>
          <div class="cap">Domain</div>
          <div class="topic-view-name">{currentDomain ? currentDomain.name : 'Domain'}</div>
        </div>
      </div>
    {/if}
    <div class="library-controls">
      <div class="library-search">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
        <input type="search" id="librarySearch" placeholder="Search by title or content..." bind:value={searchQuery} />
      </div>
      {#if segment !== 'topics'}
        <select id="librarySort" bind:value={sortKey}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="unplayed-first">Unplayed first</option>
          <option value="title">Title (A→Z)</option>
          <option value="duration-desc">Duration (long→short)</option>
          <option value="duration-asc">Duration (short→long)</option>
        </select>
        <button class="star-filter-btn" class:active={starFilter} id="starFilterBtn" title="Show favorites only" onclick={() => starFilter = !starFilter}>★</button>
      {/if}
    </div>
    <div class="library-segments" id="librarySegments">
      <button class="lib-seg" class:active={segment === 'all'} data-segment="all" onclick={() => setSegment('all')}>All</button>
      <button class="lib-seg" class:active={segment === 'inbox'} data-segment="inbox" onclick={() => setSegment('inbox')}>Unfiled</button>
      <button class="lib-seg" class:active={segment === 'topics'} data-segment="topics" onclick={() => setSegment('topics')}>Topics</button>
    </div>
  </div>
{/if}

<div class="library-list" id="libraryList">
  {#if route.topicId}
    {#if !currentTopic}
      <div class="lib-empty"><div class="big">Topic not found</div><div>It may have been deleted. <button type="button" class="text-link" onclick={backToLibrary}>Back to Library →</button></div></div>
    {:else if lessonList.length === 0}
      <div class="topics-empty"><div class="big">No lessons in this topic yet</div><button type="button" class="cta" onclick={() => addLessonToTopic(currentTopic.id)}>+ Add lesson</button></div>
    {:else}
      {#each lessonList as item (item.id)}
        {@render libRow(item, posLabel(item))}
      {/each}
      <button type="button" class="lesson-add-card" onclick={() => addLessonToTopic(currentTopic.id)}>+ Add lesson</button>
    {/if}
  {:else if segment === 'topics'}
    {#if visibleTopics.length === 0}
      <div class="topics-empty"><div class="big">No topics yet</div><button type="button" class="cta" onclick={openNewTopicModal}>+ New topic</button></div>
    {:else}
      {#each topicCards as t (t.id)}
        {@const st = topicStats(t)}
        <button type="button" class="topic-card" onclick={() => go(`#library/topic/${encodeURIComponent(t.id)}`)}>
          <div class="topic-card-name">{t.name}</div>
          <div class="topic-card-meta">
            <span>{st.total} lesson{st.total !== 1 ? 's' : ''}</span>
            <span class="sep">·</span>
            <span>{st.played}/{st.total} played</span>
          </div>
        </button>
      {/each}
      <button type="button" class="topic-card-add" onclick={openNewTopicModal}>+ New topic</button>
    {/if}
  {:else if baseCount === 0}
    <div class="lib-empty">
      <div class="big">Nothing in your {segment === 'inbox' ? 'Unfiled' : 'library'} yet</div>
      <div>Make your first one in <button type="button" class="text-link" onclick={() => go('#studio')}>Studio →</button></div>
    </div>
  {:else if lessonList.length === 0}
    <div class="lib-empty"><div class="big">No matches</div><div>Try a different search or clear the filter.</div></div>
  {:else}
    {#each lessonList as item (item.id)}
      {@render libRow(item, '')}
    {/each}
  {/if}
</div>

{#snippet libRow(item, position)}
  {@const isDraft = item.status === 'draft'}
  {@const expanded = expandedItemId === item.id}
  {@const isCur = player.current && player.current.id === item.id}
  <div class="lib-row" class:expanded class:playing-this={isCur} data-id={item.id}>
    {#if isDraft}
      <!-- DRAFT ROW -->
      <div class="lib-row-collapsed">
        {#if position}<div class="lib-row-position">{position}</div>{/if}
        <button class="lib-row-render" title="Generate audio" onclick={(e) => { e.stopPropagation(); openDraftPanel(item); }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg>
        </button>
        <div class="lib-row-body" role="button" tabindex="0" onclick={() => openDraftPanel(item)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDraftPanel(item); } }}>
          {#if editingTitleId === item.id}
            <div class="lib-row-title"><input class="lib-row-title-edit" type="text" bind:value={editTitleValue} onclick={(e) => e.stopPropagation()} use:focusSelect onblur={() => saveEditTitle(item)} onkeydown={(e) => titleKey(e, item)} /></div>
          {:else}
            <div class="lib-row-title">{item.title || 'Untitled'}</div>
          {/if}
          <div class="lib-row-meta">
            <span class="draft-badge">Draft</span>
            <span>~{wordCount(item.text)} words</span>
            <span class="sep">·</span>
            <span>not yet rendered</span>
          </div>
        </div>
        <button class="lib-row-star" class:starred={item.starred} title="Toggle favorite" onclick={(e) => { e.stopPropagation(); toggleStar(item); }}>★</button>
        <button class="lib-row-expand" aria-label="Toggle details" onclick={(e) => { e.stopPropagation(); openDraftPanel(item); }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>
        </button>
      </div>
      <div class="lib-row-detail">
        <div class="lib-row-detail-section">
          <div class="lib-row-detail-label">Lesson text</div>
          <div class="lib-row-source">{item.text || ''}</div>
        </div>
        <div class="render-panel">
          <div>
            <div class="render-panel-label">Voice</div>
            <select bind:value={renderVoiceValue}>
              <option value="">{lastUsedLabel()}</option>
              {#each voiceProfiles as p (p.id)}
                <option value={p.id}>{p.name} — {p.voice} · {modelShort(p.model)} · {p.speed.toFixed(2)}×</option>
              {/each}
            </select>
          </div>
          <div class="render-panel-actions">
            <button class="render-go-btn" disabled={renderingId === item.id} onclick={(e) => { e.stopPropagation(); renderDraft(item); }}>
              {#if renderingId === item.id}<span class="spin"></span>{:else}<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg>{/if}
              <span>{renderingId === item.id ? renderLabel : renderCostLabel(item)}</span>
            </button>
            <button class="render-cancel" onclick={(e) => { e.stopPropagation(); expandedItemId = null; }}>Cancel</button>
          </div>
          {#if renderErr && expandedItemId === item.id}<div class="render-panel-err">{renderErr}</div>{/if}
        </div>
        {@render rowActions(item, true)}
      </div>
    {:else}
      <!-- PUBLISHED ROW -->
      {@const isCurrentlyPlaying = player.playing && isCur}
      <div class="lib-row-collapsed">
        {#if position}<div class="lib-row-position">{position}</div>{/if}
        <button class="lib-row-play" class:playing={isCurrentlyPlaying} onclick={(e) => { e.stopPropagation(); playItem(item); }}>
          {#if isCurrentlyPlaying}<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h4v12H6zm8 0h4v12h-4z"/></svg>{:else}<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="margin-left:1px"><path d="M8 5v14l11-7z"/></svg>{/if}
        </button>
        <div class="lib-row-body" role="button" tabindex="0" onclick={() => toggleExpand(item.id)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleExpand(item.id); } }}>
          {#if editingTitleId === item.id}
            <div class="lib-row-title"><input class="lib-row-title-edit" type="text" bind:value={editTitleValue} onclick={(e) => e.stopPropagation()} use:focusSelect onblur={() => saveEditTitle(item)} onkeydown={(e) => titleKey(e, item)} /></div>
          {:else}
            <div class="lib-row-title">{item.title || 'Untitled'}{#if item.audioIsStale} <span class="draft-badge" title="Text changed since render">stale</span>{/if}</div>
          {/if}
          <div class="lib-row-meta">
            <span class="played-indicator" class:played={item.lastPlayedAt} title={item.lastPlayedAt ? 'Played ' + new Date(item.lastPlayedAt).toLocaleDateString() : 'Not played yet'}></span>
            <span>{formatTime(item.durationSeconds)}</span>
            <span class="sep">·</span><span>{item.voice}</span>
            <span class="sep">·</span><span>{modelShort(item.model)}</span>
            <span class="sep">·</span><span>{new Date(item.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
        <button class="lib-row-star" class:starred={item.starred} title="Toggle favorite" onclick={(e) => { e.stopPropagation(); toggleStar(item); }}>★</button>
        <button class="lib-row-expand" aria-label="Toggle details" onclick={(e) => { e.stopPropagation(); toggleExpand(item.id); }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>
        </button>
      </div>
      <div class="lib-row-detail">
        <div class="lib-row-detail-section">
          <div class="lib-row-detail-label">Source text</div>
          <div class="lib-row-source">{item.text || ''}</div>
        </div>
        {#if item.instructions}
          <div class="lib-row-detail-section">
            <div class="lib-row-detail-label">Voice instructions</div>
            <div class="lib-row-detail-meta">{item.instructions}</div>
          </div>
        {/if}
        <div class="lib-row-detail-section">
          <div class="lib-row-detail-label">Generation details</div>
          <div class="lib-row-detail-meta">
            <span><strong>Voice:</strong> {item.voice}</span>
            <span><strong>Model:</strong> {item.model}</span>
            <span><strong>Speed:</strong> {item.speed}×</span>
            <span><strong>Duration:</strong> {formatTime(item.durationSeconds)}</span>
            <span><strong>Generated in:</strong> {formatElapsed(item.generationSeconds || 0)}</span>
            <span><strong>Size:</strong> {formatBytes(item.fileSizeBytes || 0)}</span>
            <span><strong>Created:</strong> {new Date(item.createdAt).toLocaleString()}</span>
          </div>
        </div>
        {@render rowActions(item, false)}
      </div>
    {/if}
  </div>
{/snippet}

{#snippet rowActions(item, isDraft)}
  <div class="lib-row-actions">
    {#if !isDraft}
      <button class="lib-action-btn" onclick={(e) => { e.stopPropagation(); sendToStudio(item); }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
        Send to Studio
      </button>
      <button class="lib-action-btn" onclick={(e) => { e.stopPropagation(); downloadItem(item); }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>
        Download
      </button>
    {/if}
    <button class="lib-action-btn" onclick={(e) => { e.stopPropagation(); openMovePicker(item); }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
      Move to…
    </button>
    {#if !isDraft}
      <button class="lib-action-btn" disabled={autoTitlingId === item.id} onclick={(e) => { e.stopPropagation(); autoTitle(item); }}>
        {#if autoTitlingId === item.id}<div class="mini-spin"></div> Working...{:else}<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg> Auto-title{/if}
      </button>
    {/if}
    <button class="lib-action-btn" onclick={(e) => { e.stopPropagation(); startEditTitle(item); }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z"/></svg>
      Edit title
    </button>
    <button class="lib-action-btn danger" onclick={(e) => { e.stopPropagation(); deleteItem(item); }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
      Delete
    </button>
  </div>
{/snippet}

<!-- NEW TOPIC MODAL -->
<div class="modal-backdrop" class:hidden={!topicModalOpen} id="topicModalBackdrop" role="presentation" onclick={(e) => { if (e.target.id === 'topicModalBackdrop') closeTopicModal(); }}>
  <div class="modal">
    <div class="modal-title">New topic</div>
    <div class="modal-body" style="padding-bottom:4px;">
      <input type="text" bind:this={topicNameInput} bind:value={topicNameValue} placeholder="Topic name" autocomplete="off"
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); createTopic(); } if (e.key === 'Escape') closeTopicModal(); }}
        style="width:100%;background:#0c0b09;border:1px solid #2a2720;border-radius:6px;color:#e8e0d0;padding:10px 12px;font-size:13px;font-family:inherit;" />
    </div>
    <div class="modal-actions">
      <button class="settings-action-btn" onclick={closeTopicModal}>Cancel</button>
      <button class="settings-action-btn" style="border-color:#3a2f10;background:#1a1608;color:#d97706;" onclick={createTopic}>Create</button>
    </div>
  </div>
</div>

<!-- MOVE PICKER -->
<div class="modal-backdrop" class:hidden={!movePickerLesson} id="movePickerBackdrop" role="presentation" onclick={(e) => { if (e.target.id === 'movePickerBackdrop') closeMovePicker(); }}>
  <div class="modal" style="max-width:420px;">
    <div class="modal-title">Move to…</div>
    <div class="move-picker-list" id="movePickerList">
      {#if movePickerLesson}
        {@const inInbox = movePickerLesson.topicId == null}
        <button class="move-picker-item" class:current={inInbox} onclick={() => { if (!inInbox) moveLessonTo(movePickerLesson, null); }}>
          <span>Unfiled</span>{#if inInbox}<span class="tag">current</span>{/if}
        </button>
        {#each moveTopics as t (t.id)}
          {@const here = movePickerLesson.topicId === t.id}
          <button class="move-picker-item" class:current={here} onclick={() => { if (!here) moveLessonTo(movePickerLesson, t.id); }}>
            <span>{t.name}</span>{#if here}<span class="tag">current</span>{/if}
          </button>
        {/each}
      {/if}
    </div>
    <div class="modal-actions">
      <button class="settings-action-btn" onclick={closeMovePicker}>Cancel</button>
    </div>
  </div>
</div>
