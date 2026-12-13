<script>
  import { route, go } from '../stores/app.svelte.js';
  import {
    dbGetItem, dbGetTopic, dbGetDomain, dbGetAllTopics, dbGetAllDomains, normalizeDomainPlate,
    dbUpdateItem, dbDeleteItem, dbGetOne, dbPutTopic,
  } from '../db.js';
  import { normalizeSyllabus } from '../curriculum.js';
  import { player, loadItemIntoPlayer } from '../stores/player.svelte.js';
  import { studio } from '../stores/studio.svelte.js';
  import { openChatThread } from '../stores/chat.svelte.js';
  import { voiceProfiles } from '../stores/profiles.svelte.js';
  import { showToast, showModal } from '../stores/ui.svelte.js';
  import { getOpenAIKey } from '../keys.js';
  import { isGenerating, beginGeneration, endGeneration, computeNextPosition } from '../generate.js';
  import { resolveRenderSettings, renderDraftAudio, renderErrorMessage, lastUsedRenderLabel } from '../render.js';
  import { formatTime, formatElapsed, formatBytes, formatCost } from '../format.js';
  import { claudeModelLabel } from '../constants.js';
  import NewTopicModal from './NewTopicModal.svelte';
  import NewDomainModal from './NewDomainModal.svelte';

  // --- data ---
  let item = $state(null);
  let topic = $state(null);
  let domain = $state(null);
  let domains = $state([]);
  let topics = $state([]);
  let sourceThread = $state(null);
  let notFound = $state(false);

  async function reload() {
    const id = route.lessonId;
    if (!id) return;
    const l = await dbGetItem(id);
    if (!l) { item = null; notFound = true; return; }
    notFound = false;
    item = l;
    topic = l.topicId ? await dbGetTopic(l.topicId) : null;
    domain = l.domainId ? await dbGetDomain(l.domainId) : (topic && topic.domainId ? await dbGetDomain(topic.domainId) : null);
    sourceThread = l.sourceThreadId ? await dbGetOne('threads', l.sourceThreadId) : null;
    [topics, domains] = await Promise.all([dbGetAllTopics(), dbGetAllDomains()]);
  }
  $effect(() => {
    route.lessonId; route.view;
    if (route.view === 'lesson' && route.lessonId) { editingTitle = false; editingText = false; renderOpen = false; reload(); }
  });

  let isDraft = $derived(item ? item.status !== 'published' : true);
  let isLoose = $derived(item ? item.topicId == null : false);
  let isDomainLoose = $derived(item ? item.topicId == null && item.domainId != null : false);
  let zoneClass = $derived(isLoose && !isDomainLoose ? 'zone-yellow' : `zone-${normalizeDomainPlate(domain?.plate)}`);
  let backHref = $derived(item && item.topicId
    ? `#${route.tab}/topic/${encodeURIComponent(item.topicId)}`
    : (item && item.domainId ? `#${route.tab}/domain/${encodeURIComponent(item.domainId)}` : '#library'));
  let backLabel = $derived(item && item.topicId ? (topic ? topic.name : 'Topic') : (item?.domainId ? (domain?.name || 'Domain') : 'Loose Leaf'));
  let contextCap = $derived(item && item.topicId ? 'Lesson' : (item?.domainId ? 'Loose lesson' : 'Loose Leaf lesson'));
  let contextCrumb = $derived(item && item.topicId ? `in ${backLabel}` : (item?.domainId ? `filed in ${backLabel}` : 'in Loose Leaf'));

  function modelShort(m) { return (m || '').replace('gpt-4o-mini-tts', '4o-mini'); }
  function wordCount(t) { return (t || '').trim().split(/\s+/).filter(Boolean).length; }

  // --- title edit ---
  let editingTitle = $state(false);
  let titleValue = $state('');
  function startEditTitle() { titleValue = item.title || ''; editingTitle = true; }
  function focusSelect(node) { node.focus(); node.select(); }
  async function saveTitle() {
    if (!editingTitle) return;
    const t = titleValue.trim() || 'Untitled';
    item.title = t;
    await dbUpdateItem(item);
    if (player.current && player.current.id === item.id) player.current.title = t;
    editingTitle = false;
    player.lessonsBump++;
  }

  // --- text edit ---
  let editingText = $state(false);
  let textValue = $state('');
  function startEditText() { textValue = item.text || ''; editingText = true; }
  function cancelEditText() { editingText = false; }
  async function saveText() {
    const changed = textValue !== (item.text || '');
    item.text = textValue;
    if (changed && item.status === 'published') item.audioIsStale = true;
    await dbUpdateItem(item);
    editingText = false;
    player.lessonsBump++;
    showToast('Lesson saved');
  }

  // --- play ---
  let isCur = $derived(player.current && item && player.current.id === item.id);
  let isPlayingThis = $derived(player.playing && isCur);
  function play() {
    const el = player.audioEl;
    if (isCur && player.playing) el.pause();
    else if (isCur) el.play();
    else { loadItemIntoPlayer(item); el.play().catch(() => {}); }
  }

  // --- render (draft render or re-render) ---
  let renderOpen = $state(false);
  let renderVoiceValue = $state('');
  let renderErr = $state('');
  let rendering = $state(false);
  let renderLabel = $state('');
  let renderTimer = null;
  function openRender() {
    renderOpen = !renderOpen;
    if (renderOpen) {
      renderErr = '';
      renderVoiceValue = localStorage.getItem('platen_last_profile_id') || '';
      if (renderVoiceValue && !voiceProfiles.some(p => p.id === renderVoiceValue)) renderVoiceValue = '';
    }
  }
  function renderCostLabel() { return `Render audio (~${formatCost((item.text || '').length / 1000 * 0.015)})`; }
  async function doRender() {
    const apiKey = getOpenAIKey();
    if (!apiKey) { renderErr = 'Set your OpenAI API key in Settings.'; return; }
    if (!apiKey.startsWith('sk-')) { renderErr = 'That doesn\'t look like an OpenAI API key — it should start with "sk-".'; return; }
    if (isGenerating()) { renderErr = 'Another generation is in progress. Try again in a moment.'; return; }
    const settings = resolveRenderSettings(renderVoiceValue);
    renderErr = ''; rendering = true; renderLabel = 'Rendering · 0:00';
    await beginGeneration();
    const startT = performance.now();
    renderTimer = setInterval(() => { renderLabel = 'Rendering · ' + formatElapsed((performance.now() - startT) / 1000); }, 250);
    try {
      await renderDraftAudio({ apiKey, item, settings });
      clearInterval(renderTimer);
      renderOpen = false;
      await reload();
      if (player.current && player.current.id === item.id) loadItemIntoPlayer(item);
      player.lessonsBump++;
      showToast('Audio rendered');
    } catch (e) {
      clearInterval(renderTimer);
      renderErr = renderErrorMessage(e);
    } finally {
      rendering = false;
      await endGeneration();
    }
  }

  // --- actions ---
  function sendToStudio() {
    studio.title = item.title || '';
    studio.text = item.text || '';
    studio.voice = item.voice;
    studio.model = item.model;
    studio.speed = item.speed;
    studio.instructions = item.instructions || '';
    if (item.voice) localStorage.setItem('platen_last_voice', item.voice);
    if (item.model) localStorage.setItem('platen_last_model', item.model);
    if (item.speed != null) localStorage.setItem('platen_last_speed', item.speed);
    go('#studio');
    showToast('Loaded into Studio');
  }
  function downloadItem() {
    const dateStr = (item.createdAt || new Date().toISOString()).slice(0, 10);
    const clean = (item.title || 'untitled').replace(/[\/\\:*?"<>|]/g, '').replace(/\s+/g, ' ').trim() || 'untitled';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(item.audioBlob);
    a.download = `${clean}_${dateStr}.mp3`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }
  let autoTitling = $state(false);
  async function autoTitle() {
    const apiKey = getOpenAIKey();
    if (!apiKey) { showToast('Set your OpenAI API key in Settings'); return; }
    autoTitling = true;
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
      const newTitle = (data?.choices?.[0]?.message?.content || '').trim().replace(/^["'`]|["'`]$/g, '').replace(/[.!?]+$/, '').trim();
      if (!newTitle) throw new Error('Empty title returned');
      item.title = newTitle;
      await dbUpdateItem(item);
      if (player.current && player.current.id === item.id) player.current.title = newTitle;
      player.lessonsBump++;
      showToast('Title updated');
    } catch (e) {
      showToast('Auto-title failed: ' + e.message);
    } finally {
      autoTitling = false;
    }
  }

  // --- move ---
  let moveOpen = $state(false);
  let newTopicOpen = $state(false);
  let newDomainOpen = $state(false);
  let moveTopics = $derived([...topics.filter(t => !t.archivedAt && !t.deletedAt)].sort((a, b) => (a.name || '').localeCompare(b.name || '')));
  let moveDomains = $derived([...domains.filter(d => !d.archivedAt && !d.deletedAt)].sort((a, b) => (a.name || '').localeCompare(b.name || '')));
  async function unlinkSyllabusSlot() {
    if (!item.syllabusSlotId || !item.topicId) return;
    const oldTopic = await dbGetTopic(item.topicId);
    if (oldTopic) {
      const syllabus = normalizeSyllabus(oldTopic.syllabus);
      const slot = syllabus.slots.find(candidate => candidate.id === item.syllabusSlotId);
      if (slot && slot.lessonId === item.id) {
        slot.lessonId = null;
        oldTopic.syllabus = syllabus;
        await dbPutTopic(oldTopic);
      }
    }
    item.syllabusSlotId = null;
  }
  async function moveTo(topicId) {
    if (topicId !== item.topicId) await unlinkSyllabusSlot();
    item.topicId = topicId;
    item.domainId = topicId ? (topics.find(t => t.id === topicId)?.domainId || null) : null;
    item.position = await computeNextPosition(topicId);
    await dbUpdateItem(item);
    moveOpen = false;
    await reload();
    player.lessonsBump++;
    showToast(topicId ? `Moved to ${topics.find(t => t.id === topicId)?.name || 'topic'}` : 'Moved to Loose Leaf');
  }
  async function moveToDomain(domainId) {
    if (item.topicId) await unlinkSyllabusSlot();
    const domainName = domains.find(d => d.id === domainId)?.name || 'domain';
    item.topicId = null;
    item.domainId = domainId;
    item.position = null;
    await dbUpdateItem(item);
    moveOpen = false;
    await reload();
    player.lessonsBump++;
    showToast(`Filed in ${domainName}`);
  }

  function deleteLesson() {
    showModal({
      title: 'Delete this lesson?',
      body: `"${item.title || 'Untitled'}" will be permanently removed.`,
      confirmText: 'Delete',
      onConfirm: async () => {
        const back = backHref;
        await unlinkSyllabusSlot();
        await dbDeleteItem(item.id);
        if (player.current && player.current.id === item.id) {
          player.audioEl && player.audioEl.pause();
          player.current = null; player.shown = false;
        }
        player.lessonsBump++;
        showToast('Deleted');
        go(back);
      },
    });
  }

  function openSourceThread() {
    if (!item?.sourceThreadId) return;
    openChatThread(item.sourceThreadId);
  }

  let syllabusSeedPrompt = $derived(item
    ? `Use this lesson as the seed for a deeper listening syllabus.\n\nLesson title: ${item.title || 'Untitled'}\n\nLesson text:\n${item.text || ''}`
    : '');

  function buildSyllabusFromLesson() {
    moveOpen = false;
    newTopicOpen = true;
  }

  function createDomainFromMove() {
    moveOpen = false;
    newDomainOpen = true;
  }
</script>

{#if notFound}
  <div class="lib-empty">
    <div class="big">Lesson not found</div>
    <div>It may have been deleted. <button type="button" class="text-link" onclick={() => go('#library')}>Back to Library →</button></div>
  </div>
{:else if item}
<div class={`content-surface entered-surface lesson-detail ${zoneClass}`}>
  <div class="surface-header press-sheet">
    <button class="surface-back" aria-label="Back to {backLabel}" onclick={() => go(backHref)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
    </button>
    <div class="surface-head-text">
      <div class="cap">{contextCap}</div>
      <div class="surface-crumb">{contextCrumb}</div>
    </div>
    <span class={`spot-stamp ${isLoose ? 'unfiled-stamp' : 'lesson-stamp'}`}>{isLoose ? (isDomainLoose ? 'D' : 'U') : 'L'}</span>
  </div>

  <div class="lesson-title-block">
    {#if editingTitle}
      <input class="lesson-title-edit" type="text" bind:value={titleValue} use:focusSelect onblur={saveTitle}
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } if (e.key === 'Escape') editingTitle = false; }} />
    {:else}
      <h2 class="lesson-title"><button type="button" class="lesson-title-btn" title="Click to edit title" onclick={startEditTitle}>{item.title || 'Untitled'}</button></h2>
    {/if}
    <div class="lesson-status-line">
      {#if isDraft}
        <span class="draft-badge">Draft</span>
        <span>
          ~{wordCount(item.text)} words · not yet rendered
          {item.draftModel ? ` · ${claudeModelLabel(item.draftModel)}` : ''}
          {item.researchSources?.length ? ` · ${item.researchSources.length} sources` : ''}
        </span>
      {:else}
        {#if item.audioIsStale}<span class="draft-badge">stale</span>{/if}
        <span class="played-indicator" class:played={item.lastPlayedAt}></span>
        <span>{formatTime(item.durationSeconds)} · {item.voice} · {modelShort(item.model)} · {item.speed}×</span>
      {/if}
    </div>
  </div>

  <div class="lesson-controls">
    {#if !isDraft}
      <button class="gen-btn primary lesson-play-btn" onclick={play}>
        {#if isPlayingThis}<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h4v12H6zm8 0h4v12h-4z"/></svg> Pause{:else}<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Play{/if}
      </button>
      <button class="lib-action-btn" onclick={downloadItem}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg> Download
      </button>
      <button class="lib-action-btn" onclick={openRender}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg> Re-render
      </button>
    {:else if !renderOpen}
      <button class="gen-btn primary" onclick={openRender}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg> Render audio
      </button>
    {/if}
  </div>

  {#if renderOpen}
    <div class="render-panel lesson-render-panel">
      <div class="render-panel-head">
        <div>
          <div class="render-panel-label">Render audio</div>
          <div class="render-panel-sub">Choose a voice profile, then press the lesson.</div>
        </div>
        <button class="render-cancel" onclick={() => renderOpen = false}>Cancel</button>
      </div>
      <div class="render-panel-grid">
        <div>
          <div class="render-panel-label">Voice</div>
        <div class="render-choice-list" role="radiogroup" aria-label="Render voice">
          <button type="button" class:current={renderVoiceValue === ''} aria-checked={renderVoiceValue === ''} role="radio" onclick={() => renderVoiceValue = ''}>
            <span>{lastUsedRenderLabel()}</span>
            {#if renderVoiceValue === ''}<span class="picker-check">✓</span>{/if}
          </button>
          {#each voiceProfiles as p (p.id)}
            <button type="button" class:current={renderVoiceValue === p.id} aria-checked={renderVoiceValue === p.id} role="radio" onclick={() => renderVoiceValue = p.id}>
              <span>{p.name} — {p.voice} · {modelShort(p.model)} · {p.speed.toFixed(2)}×</span>
              {#if renderVoiceValue === p.id}<span class="picker-check">✓</span>{/if}
            </button>
          {/each}
        </div>
      </div>
      <div class="render-panel-actions">
        <button class="gen-btn primary" disabled={rendering} onclick={doRender}>
          {#if rendering}<span class="spin"></span>{:else}<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg>{/if}
          <span>{rendering ? renderLabel : (isDraft ? renderCostLabel() : 'Re-render audio')}</span>
        </button>
      </div>
      </div>
      {#if renderErr}<div class="render-panel-err">{renderErr}</div>{/if}
    </div>
  {/if}

  <div class="lesson-text-section">
    <div class="lesson-section-head">
      <div class="cap">Lesson text</div>
      {#if editingText}
        <div class="lesson-section-actions">
          <button class="lib-action-btn" onclick={saveText}>Save</button>
          <button class="render-cancel" onclick={cancelEditText}>Cancel</button>
        </div>
      {:else}
        <button class="lib-action-btn" onclick={startEditText}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z"/></svg> Edit text
        </button>
      {/if}
    </div>
    {#if editingText}
      <textarea class="lesson-text-edit" rows="14" bind:value={textValue}></textarea>
      <div class="hint">Editing the text of a rendered lesson marks its audio <strong>stale</strong> until you re-render.</div>
    {:else}
      <div class="lesson-text-read">{item.text || ''}</div>
    {/if}
  </div>

  {#if item.researchSources?.length}
    <div class="lesson-research-section">
      <div class="cap">Research sources</div>
      <div class="lesson-source-list">
        {#each item.researchSources as source, index (source.url)}
          <a href={source.url} target="_blank" rel="noreferrer">
            <span>{String(index + 1).padStart(2, '0')}</span>
            <strong>{source.title}</strong>
          </a>
        {/each}
      </div>
    </div>
  {/if}

  {#if !isDraft}
    <div class="lesson-meta-section">
      <div class="cap">Generation details</div>
      <div class="lib-row-detail-meta">
        <span><strong>Voice:</strong> {item.voice}</span>
        <span><strong>Model:</strong> {item.model}</span>
        <span><strong>Speed:</strong> {item.speed}×</span>
        <span><strong>Duration:</strong> {formatTime(item.durationSeconds)}</span>
        <span><strong>Generated in:</strong> {formatElapsed(item.generationSeconds || 0)}</span>
        <span><strong>Size:</strong> {formatBytes(item.fileSizeBytes || 0)}</span>
        <span><strong>Created:</strong> {new Date(item.createdAt).toLocaleString()}</span>
      </div>
      {#if item.instructions}
        <div class="lesson-instr"><span class="cap">Voice instructions</span><div>{item.instructions}</div></div>
      {/if}
    </div>
  {/if}

  <div class="source-slot hatch" class:active={item.sourceThreadId}>
    <div class="source-slot-head"><span class="cap">Source conversation</span><span class="source-slot-tag">{item.sourceThreadId ? 'Linked' : 'Not linked'}</span></div>
    <div class="source-slot-body">
      {#if item.sourceThreadId}
        <span>{sourceThread ? (sourceThread.name || 'Conversation') : 'Conversation'}</span>
        <button type="button" class="text-link" onclick={openSourceThread}>Open conversation →</button>
      {:else}
        Lessons promoted from a chat will link back to their conversation here.
      {/if}
    </div>
  </div>

  {#if isLoose || item.sourceThreadId}
    <div class="lesson-next-actions">
      <div>
        <div class="cap">Go deeper</div>
        <p>Turn this loose lesson into a longer path, or return to the conversation that made it.</p>
      </div>
      <div class="lesson-next-buttons">
        <button type="button" class="lib-action-btn primary-soft" onclick={buildSyllabusFromLesson}>Build syllabus from this</button>
        {#if item.sourceThreadId}
          <button type="button" class="lib-action-btn" onclick={openSourceThread}>Expand in conversation</button>
        {/if}
      </div>
    </div>
  {/if}

  <div class="lesson-actions-bar">
    <button class="lib-action-btn" onclick={() => moveOpen = true}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg> Move to…
    </button>
    {#if isDraft}
      <button class="lib-action-btn" onclick={sendToStudio}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg> Send to Studio
      </button>
    {:else}
      <button class="lib-action-btn" onclick={sendToStudio}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg> Send to Studio
      </button>
      <button class="lib-action-btn" disabled={autoTitling} onclick={autoTitle}>
        {#if autoTitling}<span class="mini-spin"></span> Working…{:else}<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg> Auto-title{/if}
      </button>
    {/if}
    <button class="lib-action-btn danger" onclick={deleteLesson}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg> Delete
    </button>
  </div>
</div>

<div class="modal-backdrop" class:hidden={!moveOpen} role="presentation" onclick={(e) => { if (e.currentTarget === e.target) moveOpen = false; }}>
  <div class="modal" style="max-width:420px;">
    <div class="modal-title">Move to…</div>
    <div class="move-picker-list">
      {#if item}
        {@const inInbox = item.topicId == null && item.domainId == null}
        <button class="move-picker-item" class:current={inInbox} onclick={() => { if (!inInbox) moveTo(null); }}>
          <span>Loose Leaf</span>{#if inInbox}<span class="tag">current</span>{/if}
        </button>
        <div class="move-picker-section">Domains</div>
        {#each moveDomains as d (d.id)}
          {@const hereDomain = item.topicId == null && item.domainId === d.id}
          <button class="move-picker-item" class:current={hereDomain} onclick={() => { if (!hereDomain) moveToDomain(d.id); }}>
            <span>{d.name}</span>{#if hereDomain}<span class="tag">current</span>{/if}
          </button>
        {/each}
        <button class="move-picker-item create" onclick={createDomainFromMove}>
          <span>+ Create new domain</span>
        </button>
        {#if moveTopics.length}
          <div class="move-picker-section">Specific topics</div>
        {/if}
        {#each moveTopics as t (t.id)}
          {@const here = item.topicId === t.id}
          <button class="move-picker-item" class:current={here} onclick={() => { if (!here) moveTo(t.id); }}>
            <span>{t.name}</span>{#if here}<span class="tag">current</span>{/if}
          </button>
        {/each}
      {/if}
    </div>
    <div class="modal-actions"><button class="settings-action-btn" onclick={() => moveOpen = false}>Cancel</button></div>
  </div>
</div>

<NewTopicModal
  open={newTopicOpen}
  domains={domains}
  initialPrompt={syllabusSeedPrompt}
  onClose={() => newTopicOpen = false}
  onSaved={async (savedTopic) => {
    topics = [...topics.filter(t => t.id !== savedTopic.id), savedTopic];
    await moveTo(savedTopic.id);
  }}
/>
<NewDomainModal
  open={newDomainOpen}
  navigateOnCreate={false}
  onClose={() => newDomainOpen = false}
  onSaved={async (savedDomainId) => {
    const savedDomain = await dbGetDomain(savedDomainId);
    if (savedDomain) domains = [...domains.filter(d => d.id !== savedDomain.id), savedDomain];
    await moveToDomain(savedDomainId);
  }}
/>
{/if}
