<script>
  import { route, go } from '../stores/app.svelte.js';
  import { gen } from '../stores/app.svelte.js';
  import { studio, autoTitleSetting, refreshAutoTitleDefault } from '../stores/studio.svelte.js';
  import { keyState } from '../stores/keys.svelte.js';
  import { voiceProfiles, pinnedVoices } from '../stores/profiles.svelte.js';
  import { VOICES, MODELS, CHARS_PER_MINUTE } from '../constants.js';
  import {
    escapeHtml, formatCost, formatDuration, formatElapsed, extractTitle,
    sanitizeForFilesystem, speedToPos, posToSpeed, slugify,
  } from '../format.js';
  import { showToast, showModal } from '../stores/ui.svelte.js';
  import { getOpenAIKey, getAnthropicKey } from '../keys.js';
  import {
    dbGetAllItems, dbGetAllTopics, dbGetAllDomains, dbAddItem, makeLesson,
  } from '../db.js';
  import {
    player, loadItemIntoPlayer, streamingState, resetStreamingState, onChunkArrivedDuringStream,
  } from '../stores/player.svelte.js';
  import {
    beginGeneration, endGeneration, measureDuration, computeNextPosition,
    startGenTimer, setGenChunkCurrent, setGenChunkProgress, stopGenTimer, wasHiddenDuringGen,
  } from '../generate.js';
  import { ttsGenerate, splitIntoChunks, splitForStreaming } from '../api.js';
  import { logTtsCost } from '../cost.js';
  import { generateLessonText } from '../engine.js';
  import { invalidatePreviewCache } from '../preview.svelte.js';
  import VoiceGrid from './VoiceGrid.svelte';

  function modelShort(m) { return (m || '').replace('gpt-4o-mini-tts', '4o-mini'); }

  // --- title / filename ---
  let autoTitle = $state(autoTitleSetting.defaultOn);
  let autoTitleUserOverride = $state(false);
  let togglePlaten = $state(false);
  let toggleDate = $state(false);
  let genTitleWorking = $state(false);

  $effect(() => {
    if (!autoTitleUserOverride && !studio.title.trim()) autoTitle = autoTitleSetting.defaultOn;
  });

  function syncAutoTitleFromDefault() {
    autoTitle = refreshAutoTitleDefault();
    autoTitleUserOverride = false;
  }

  function goSettings() {
    go('#more/settings');
  }

  function buildFilename(title, dateOverride) {
    const cleanTitle = sanitizeForFilesystem(title) || 'untitled';
    const parts = [];
    if (togglePlaten) parts.push('platen');
    parts.push(cleanTitle);
    if (toggleDate) parts.push(dateOverride || new Date().toISOString().slice(0, 10));
    return parts.join('_') + '.mp3';
  }
  let filenameBase = $derived.by(() => { const f = buildFilename(studio.title.trim()); return f.slice(0, f.lastIndexOf('.')); });

  function onTitleInput() {
    // typing a title turns off auto-title-on-generate (matches source)
    if (studio.title.trim().length > 0 && autoTitle) {
      autoTitle = false;
      autoTitleUserOverride = true;
    }
  }
  function onAutoTitleChange() {
    autoTitleUserOverride = true;
  }

  async function generateTitleFromText() {
    const text = studio.text.trim();
    if (!text) { showError('Paste some text first, then click Generate.'); return; }
    const apiKey = getOpenAIKey();
    if (!apiKey) { showError('Set your OpenAI API key in Settings to generate titles.'); return; }
    hideError();
    genTitleWorking = true;
    let title = '';
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You generate concise filename titles for audio files. Given some text, output a 3-7 word title in kebab-case (lowercase words separated by hyphens). Output ONLY the title — no quotes, no explanation, no punctuation other than hyphens. Examples: four-party-payments-model · stripe-versus-square-comparison · lesson-2-network-effects' },
            { role: 'user', content: text.slice(0, 2500) },
          ],
          max_tokens: 30, temperature: 0.3,
        }),
      });
      if (!res.ok) { let msg = `Title API error ${res.status}`; try { const err = await res.json(); msg = err?.error?.message || msg; } catch {} throw new Error(msg); }
      const data = await res.json();
      title = (data?.choices?.[0]?.message?.content || '').trim().replace(/^["'`]|["'`]$/g, '').replace(/[.!?]+$/, '').trim();
      if (!title) throw new Error('Empty title returned');
    } catch (e) {
      console.warn('LLM title generation failed, using heuristic:', e.message);
      title = slugify(extractTitle(text), 50) || 'untitled';
    } finally {
      genTitleWorking = false;
    }
    studio.title = title;
  }

  // --- text / meta ---
  let charMeta = $derived(studio.text.length > 0 ? `${studio.text.length.toLocaleString()} chars` : '');
  let estTime = $derived.by(() => {
    const chars = studio.text.length;
    const audioSeconds = chars > 0 ? (chars / CHARS_PER_MINUTE * 60) / studio.speed : 0;
    return formatDuration(audioSeconds);
  });
  let estCost = $derived.by(() => {
    const m = MODELS.find(x => x.id === studio.model) || MODELS[0];
    return formatCost((studio.text.length / 1000) * m.pricePerKChar);
  });

  // --- voice pinned strip ---
  let pinnedProfiles = $derived(voiceProfiles.filter(p => p.pinned));
  let pinnedBuiltins = $derived(VOICES.filter(v => pinnedVoices.includes(v.id)));
  let stripEmpty = $derived(pinnedProfiles.length === 0 && pinnedBuiltins.length === 0);
  let activeVoice = $derived(VOICES.find(v => v.id === studio.voice));
  let activeVoiceMeta = $derived(`${activeVoice?.label || studio.voice || 'Nova'} · ${modelShort(studio.model)} · ${studio.speed.toFixed(2)}×${studio.activeProfileId ? ' · profile' : ''}`);

  function persistSettings() {
    localStorage.setItem('platen_last_voice', studio.voice);
    localStorage.setItem('platen_last_model', studio.model);
    localStorage.setItem('platen_last_speed', studio.speed);
  }
  function applyProfile(profile) {
    studio.voice = profile.voice;
    studio.model = profile.model;
    studio.speed = profile.speed;
    studio.instructions = profile.instructions || '';
    localStorage.setItem('platen_last_instructions', profile.instructions || '');
    localStorage.setItem('platen_last_profile_id', profile.id);
    studio.activeProfileId = profile.id;
    persistSettings();
    invalidatePreviewCache();
  }
  function applyVoice(voiceId) {
    const v = VOICES.find(x => x.id === voiceId);
    if (!v) return;
    if (!v.compat.includes(studio.model)) studio.model = 'gpt-4o-mini-tts';
    studio.voice = voiceId;
    localStorage.removeItem('platen_last_profile_id');
    studio.activeProfileId = null;
    persistSettings();
    invalidatePreviewCache();
  }

  // --- model stack ---
  function selectModel(m) {
    studio.model = m.id;
    const v = VOICES.find(x => x.id === studio.voice);
    if (v && !v.compat.includes(m.id)) studio.voice = 'nova';
    persistSettings();
    invalidatePreviewCache();
  }
  let showInstructions = $derived(studio.model === 'gpt-4o-mini-tts');

  // --- speed slider (log scale) ---
  let speedPos = $derived(speedToPos(studio.speed));
  function onSpeedInput(e) {
    studio.speed = posToSpeed(parseFloat(e.target.value));
    localStorage.setItem('platen_last_speed', studio.speed);
    invalidatePreviewCache();
  }
  function onInstructionsInput() {
    localStorage.setItem('platen_last_instructions', studio.instructions);
    invalidatePreviewCache();
  }

  // --- save-to dropdown ---
  let saveToDomains = $state([]);
  let saveToTopics = $state([]);
  let saveToValue = $state('');
  let saveToOpen = $state(false);
  async function refreshSaveToDropdown(resetToUnfiled = false) {
    const [domains, topics] = await Promise.all([dbGetAllDomains(), dbGetAllTopics()]);
    saveToDomains = domains
      .filter(d => !d.archivedAt && !d.deletedAt)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    saveToTopics = topics
      .filter(t => !t.archivedAt && !t.deletedAt)
      .sort((a, b) => {
        const da = saveToDomains.find(d => d.id === a.domainId)?.name || '';
        const db = saveToDomains.find(d => d.id === b.domainId)?.name || '';
        return da.localeCompare(db) || (a.name || '').localeCompare(b.name || '');
      });
    if (resetToUnfiled) saveToValue = '';
    else if (saveToValue && !saveToTopics.some(t => t.id === saveToValue)) saveToValue = '';
  }
  function topicsForDomain(domainId) { return saveToTopics.filter(t => t.domainId === domainId); }
  function selectedTopic() { return saveToValue ? saveToTopics.find(t => t.id === saveToValue) : null; }
  const looseLeafLabel = 'Loose Leaf';
  function selectedSaveToLabel() {
    const topic = selectedTopic();
    if (!topic) return looseLeafLabel;
    const domain = saveToDomains.find(d => d.id === topic.domainId);
    return `${domain ? domain.name + ' · ' : ''}${topic.name}`;
  }
  function selectSaveTo(topicId) {
    saveToValue = topicId || '';
    saveToOpen = false;
  }
  // Studio shown: reset save-to to Loose Leaf each visit, unless arriving via "+ Add lesson".
  $effect(() => {
    if (route.tab === 'studio') {
      if (!autoTitleUserOverride && !studio.title.trim()) syncAutoTitleFromDefault();
      refreshSaveToDropdown(true).then(() => {
        if (studio.pendingSaveToTopic) { saveToValue = studio.pendingSaveToTopic; studio.pendingSaveToTopic = null; }
      });
    }
  });

  // --- draft with AI ---
  let draftAiOpen = $state(false);
  let draftAiPrompt = $state('');
  let draftAiUseOpus = $state(false);
  let draftAiErr = $state('');
  let draftAiKeyErr = $state(false);
  let draftAiWorking = $state(false);
  let draftAiContext = $derived.by(() => {
    const topic = selectedTopic();
    if (!topic) return 'Clean draft — no topic context.';
    const domain = saveToDomains.find(d => d.id === topic.domainId);
    return `Will use context from ${domain ? domain.name + ' / ' : ''}${topic.name || 'this topic'}.`;
  });
  function toggleDraftAi() { draftAiOpen = !draftAiOpen; if (draftAiOpen) { draftAiErr = ''; draftAiKeyErr = false; } }
  async function draftAiGo() {
    const prompt = draftAiPrompt.trim();
    if (!prompt) return;
    if (!getAnthropicKey()) { draftAiErr = ''; draftAiKeyErr = true; return; }
    draftAiErr = ''; draftAiKeyErr = false; draftAiWorking = true;
    const topicId = saveToValue || null;
    try {
      const text = await generateLessonText({ prompt, topicId, useOpus: draftAiUseOpus });
      if (!text) throw new Error('The model returned an empty draft. Try rephrasing your prompt.');
      studio.text = text;
      draftAiOpen = false;
      showToast('Draft ready — review, then render audio');
    } catch (e) {
      let msg = e.message || 'Something went wrong.';
      if (msg === 'NO_ANTHROPIC_KEY') msg = 'No Anthropic API key set. Add one in Settings.';
      const lower = msg.toLowerCase();
      if (lower.includes('failed to fetch') || lower.includes('load failed') || lower.includes('networkerror')) msg = 'Network error reaching Claude. Check your connection and try again.';
      else if (lower.includes('cors')) msg = 'The browser blocked the request (CORS). This is a known constraint of calling Claude directly from the browser.';
      draftAiErr = msg;
    } finally {
      draftAiWorking = false;
    }
  }

  // --- error box ---
  let errMsg = $state('');
  let errRetry = $state(null);
  function showError(msg, retry = null) { errMsg = msg; errRetry = retry; }
  function hideError() { errMsg = ''; errRetry = null; }
  function showGenerationPreparation(label) {
    gen.label = label;
    gen.progressShown = true;
    gen.progressIndeterminate = true;
    gen.progressPct = 0;
    gen.headerShown = true;
  }

  // --- new session ---
  async function findSavedMatch() {
    const text = studio.text.trim();
    if (!text) return null;
    const items = await dbGetAllItems();
    return items.find(item =>
      (item.text || '').trim() === text && item.voice === studio.voice && item.model === studio.model &&
      Math.abs(item.speed - studio.speed) < 0.01 && (item.instructions || '').trim() === (studio.instructions || '').trim()
    ) || null;
  }
  function clearStudio() {
    studio.title = '';
    studio.text = '';
    studio.instructions = localStorage.getItem('platen_default_instructions') || '';
    syncAutoTitleFromDefault();
    hideError();
  }
  async function newSession() {
    const text = studio.text.trim();
    const titleText = studio.title.trim();
    if (!text && !titleText) { showToast('Studio is already empty'); return; }
    const match = await findSavedMatch();
    if (match) {
      showModal({ title: 'Start a new session?', body: `✓ This is saved in your library as "${match.title}". Title, text, and instructions will be cleared. Voice and model settings will be kept.`, confirmText: 'Clear', danger: false, onConfirm: () => { clearStudio(); showToast('New session'); } });
    } else {
      showModal({ title: 'Start a new session?', body: `⚠ The current text hasn't been saved to your library (or settings have changed since). Anything in the Studio will be lost.`, confirmText: 'Clear anyway', danger: true, onConfirm: () => { clearStudio(); showToast('New session'); } });
    }
  }

  // --- generate ---
  let canGenerate = $derived(studio.text.trim().length > 0 && !gen.active);
  let genMode = $state(null); // 'gen' | 'stream' | null — which button is generating

  async function generate() {
    const apiKey = getOpenAIKey();
    if (!apiKey) { showError('Set your OpenAI API key in Settings.'); return; }
    if (!apiKey.startsWith('sk-')) { showError('That doesn\'t look like an OpenAI API key — it should start with "sk-".'); return; }
    const text = studio.text.trim();
    if (!text) { showError('Paste some text first.'); return; }
    hideError();
    const saveToTopicId = saveToValue || null;
    const saveToDomainId = selectedTopic()?.domainId || null;
    genMode = 'gen';
    await beginGeneration();
    try {
      if (autoTitle) {
        showGenerationPreparation('Preparing title');
        await generateTitleFromText();
      }
      const model = MODELS.find(m => m.id === studio.model) || MODELS[0];
      const chunks = splitIntoChunks(text, model.maxChars);
      const buffers = [];
      startGenTimer(chunks.length);
      const instr = (studio.model === 'gpt-4o-mini-tts' && studio.instructions.trim()) ? studio.instructions.trim() : undefined;
      for (let i = 0; i < chunks.length; i++) {
        setGenChunkCurrent(i);
        const buf = await ttsGenerate({ apiKey, model: studio.model, voice: studio.voice, input: chunks[i], speed: studio.speed, instructions: instr });
        buffers.push(buf);
        setGenChunkProgress(i + 1, chunks.length);
      }
      const totalSec = stopGenTimer();
      const blob = new Blob(buffers, { type: 'audio/mpeg' });
      const duration = await measureDuration(blob);
      const titleStr = studio.title.trim() || extractTitle(text) || 'Untitled';
      const position = await computeNextPosition(saveToTopicId);
      const item = makeLesson({
        title: titleStr, text, status: 'published', topicId: saveToTopicId, domainId: saveToDomainId, sourceThreadId: null, position,
        audioBlob: blob, voice: studio.voice, model: studio.model, speed: studio.speed,
        instructions: studio.instructions.trim(), durationSeconds: duration, generationSeconds: totalSec,
        fileSizeBytes: blob.size, audioRenderedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
      });
      await dbAddItem(item);
      logTtsCost({ model: studio.model, chars: text.length, lessonId: item.id, topicId: saveToTopicId, domainId: saveToDomainId });
      // only auto-load into player if nothing is currently playing
      const el = player.audioEl;
      if (!el || el.paused || !player.current) loadItemIntoPlayer(item);
      showToast('Saved to library', { action: { label: 'View', onClick: () => go('#library') } });
    } catch (e) {
      stopGenTimer();
      let msg = e.message || 'Unknown error';
      const lower = msg.toLowerCase();
      const net = lower.includes('failed to fetch') || lower.includes('load failed') || lower.includes('networkerror');
      if (net && wasHiddenDuringGen()) msg = 'Generation interrupted — your screen locked or you switched apps mid-generation. Tap Retry to try again. (Wake Lock is active, but iOS may still suspend the app if backgrounded for long.)';
      else if (net) msg = 'Network error reaching OpenAI. Check your internet connection.';
      showError(msg, () => generate());
    } finally {
      genMode = null;
      await endGeneration();
    }
  }

  // --- stream + generate ---
  async function streamGenerate() {
    const apiKey = getOpenAIKey();
    if (!apiKey) { showError('Set your OpenAI API key in Settings.'); return; }
    if (!apiKey.startsWith('sk-')) { showError('That doesn\'t look like an OpenAI API key — it should start with "sk-".'); return; }
    const text = studio.text.trim();
    if (!text) { showError('Paste some text first.'); return; }
    hideError();
    const saveToTopicId = saveToValue || null;
    const saveToDomainId = selectedTopic()?.domainId || null;
    genMode = 'stream';
    await beginGeneration();
    try {
      if (autoTitle) {
        showGenerationPreparation('Preparing title');
        await generateTitleFromText();
      }
      const el = player.audioEl;
      if (el && !el.paused) el.pause();
      resetStreamingState();

      const genStartedAt = new Date().toISOString();
      const titleStr = studio.title.trim() || extractTitle(text) || 'Untitled';
      const voiceUsed = studio.voice, modelUsed = studio.model, speedUsed = studio.speed;
      const instructionsUsed = (modelUsed === 'gpt-4o-mini-tts' && studio.instructions.trim()) ? studio.instructions.trim() : '';
      const chunks = splitForStreaming(text);
      streamingState.active = true;
      streamingState.totalChunks = chunks.length;
      streamingState.currentChunkIdx = 0;
      streamingState.chunkBuffers = new Array(chunks.length);
      streamingState.chunkUrls = new Array(chunks.length);
      streamingState.chunkDurations = new Array(chunks.length);
      startGenTimer(chunks.length);

      for (let i = 0; i < chunks.length; i++) {
        setGenChunkCurrent(i);
        const buf = await ttsGenerate({ apiKey, model: modelUsed, voice: voiceUsed, input: chunks[i], speed: speedUsed, instructions: instructionsUsed || undefined });
        streamingState.chunkBuffers[i] = buf;
        streamingState.chunkUrls[i] = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
        setGenChunkProgress(i + 1, chunks.length);
        if (i === 0) {
          if (streamingState.active) {
            player.current = null;
            player.streamTitle = titleStr;
            player.streamMeta = `${voiceUsed} · ${modelShort(modelUsed)} · gen ${speedUsed}× · streaming`;
            player.shown = true;
            el.src = streamingState.chunkUrls[0];
            el.playbackRate = player.rate;
            el.load();
            try { await el.play(); } catch {}
          }
        } else {
          onChunkArrivedDuringStream(i);
        }
      }
      const totalSec = stopGenTimer();
      const fullBlob = new Blob(streamingState.chunkBuffers, { type: 'audio/mpeg' });
      const duration = await measureDuration(fullBlob);
      const position = await computeNextPosition(saveToTopicId);
      const item = makeLesson({
        title: titleStr, text, status: 'published', topicId: saveToTopicId, domainId: saveToDomainId, sourceThreadId: null, position,
        audioBlob: fullBlob, voice: voiceUsed, model: modelUsed, speed: speedUsed,
        instructions: instructionsUsed, durationSeconds: duration, generationSeconds: totalSec,
        fileSizeBytes: fullBlob.size, audioRenderedAt: new Date().toISOString(), createdAt: genStartedAt,
      });
      await dbAddItem(item);
      logTtsCost({ model: modelUsed, chars: text.length, lessonId: item.id, topicId: saveToTopicId, domainId: saveToDomainId });
      streamingState.finalUrl = URL.createObjectURL(fullBlob);
      streamingState.finalItem = item;
      if (streamingState.active && streamingState.waitingForNext) {
        streamingState.waitingForNext = false;
        for (let i = 0; i < streamingState.chunkUrls.length; i++) { if (streamingState.chunkUrls[i]) { try { URL.revokeObjectURL(streamingState.chunkUrls[i]); } catch {} streamingState.chunkUrls[i] = null; } }
        streamingState.active = false;
        el.src = streamingState.finalUrl;
        el.playbackRate = player.rate;
        player.playing = false;
      }
      if (player.current === null) {
        player.current = item;
        player.streamTitle = null;
        player.streamMeta = null;
      }
      showToast(`Generation complete · ${formatElapsed(totalSec)}`, { action: { label: 'View', onClick: () => go('#library') } });
    } catch (e) {
      stopGenTimer();
      if (el && !el.paused) el.pause();
      resetStreamingState();
      player.playing = false;
      let msg = e.message || 'Unknown error';
      const lower = msg.toLowerCase();
      const net = lower.includes('failed to fetch') || lower.includes('load failed') || lower.includes('networkerror');
      if (net && wasHiddenDuringGen()) msg = 'Streaming interrupted — your screen locked or you switched apps. Tap Retry to start over. (Stream + Generate restarts from scratch on retry.)';
      else if (net) msg = 'Network error reaching OpenAI. Check your internet connection.';
      showError(msg, () => streamGenerate());
    } finally {
      genMode = null;
      await endGeneration();
      if (!streamingState.active) {
        for (let i = 0; i < streamingState.chunkUrls.length; i++) { if (streamingState.chunkUrls[i]) { try { URL.revokeObjectURL(streamingState.chunkUrls[i]); } catch {} streamingState.chunkUrls[i] = null; } }
      }
    }
  }

</script>

<section class="studio-header press-sheet">
  <div>
    <div class="cap">Studio</div>
    <h2 class="bleed-title" data-title="Generate Audio">Generate Audio</h2>
    <p>Manual press for one-off scripts, drafts, and quick text-to-audio work.</p>
  </div>
  <button class="studio-action-btn" id="newSessionBtn" title="Clear Studio for a new session" onclick={newSession}>
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>
    New Session
  </button>
</section>

  <div class="key-banner" class:shown={!keyState.openaiStored} id="keyBanner">
    No OpenAI API key set. <button type="button" class="text-link" id="keyBannerLink" onclick={goSettings}>Open Settings</button>
  </div>

  <!-- Title -->
  <div class="field">
    <div class="field-head">
      <label class="cap" for="title">Title <span style="color:#6a6358;font-size:9px;letter-spacing:normal;text-transform:none;">(optional · used for filename)</span></label>
      <label class="auto-title-toggle" title="When ON, clicking Generate auto-creates a title first">
        <input type="checkbox" id="autoTitleToggle" bind:checked={autoTitle} onchange={onAutoTitleChange} />
        <span>Auto-title on generate</span>
      </label>
    </div>
    <div class="title-row">
      <input type="text" id="title" placeholder="Type a title or click Generate..." autocomplete="off" bind:value={studio.title} oninput={onTitleInput} />
      <button type="button" class="title-gen-btn" id="genTitleBtn" title="Generate title from text using AI" disabled={genTitleWorking || gen.active} onclick={generateTitleFromText}>
        {#if genTitleWorking}<div class="mini-spin"></div>{:else}<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg>{/if}
        <span id="genTitleLabel">{genTitleWorking ? 'Working...' : 'Generate'}</span>
      </button>
    </div>
    <div class="filename-preview" id="filenamePreview">{filenameBase}<span class="ext">.mp3</span></div>
    <div class="filename-toggles">
      <label><input type="checkbox" id="togglePlaten" bind:checked={togglePlaten} /> Platen prefix</label>
      <label><input type="checkbox" id="toggleDate" bind:checked={toggleDate} /> Date suffix</label>
    </div>
  </div>

  <!-- Text -->
  <div class="field">
    <div class="field-head">
      <label class="cap" for="text">Text</label>
      <div style="display:flex;align-items:center;gap:12px;">
        <span class="meta" id="charMeta">{charMeta}</span>
        <button class="draft-ai-link" id="draftAiBtn" type="button" onclick={toggleDraftAi}>✨ Draft with AI</button>
      </div>
    </div>
    <textarea id="text" rows="9" placeholder="Paste whatever Claude, Gemini, or ChatGPT just gave you..." bind:value={studio.text}></textarea>

    <div class="draft-ai-panel" id="draftAiPanel" style="display:{draftAiOpen ? 'flex' : 'none'};">
      <textarea id="draftAiPrompt" rows="3" placeholder="What should this lesson cover?" bind:value={draftAiPrompt}></textarea>
      <div class="draft-ai-row">
        <div class="draft-ai-toggle" id="draftAiModelToggle" role="group" aria-label="Model">
          <button type="button" class:active={!draftAiUseOpus} data-model="sonnet" onclick={() => draftAiUseOpus = false}>Sonnet</button>
          <button type="button" class:active={draftAiUseOpus} data-model="opus" onclick={() => draftAiUseOpus = true}>Opus</button>
        </div>
        <span class="draft-ai-note" id="draftAiModelNote">Opus = higher quality, ~1.67× cost</span>
      </div>
      <div class="draft-ai-context" id="draftAiContext">{draftAiContext}</div>
      {#if draftAiKeyErr}
        <div class="draft-ai-err" style="display:block;">No Anthropic API key set. <button type="button" class="text-link" onclick={goSettings}>Add one in Settings</button>.</div>
      {:else if draftAiErr}
        <div class="draft-ai-err" style="display:block;">{draftAiErr}</div>
      {/if}
      <div class="draft-ai-actions">
        <button class="draft-ai-go" id="draftAiGo" type="button" disabled={draftAiWorking} onclick={draftAiGo}>
          {#if draftAiWorking}<span class="spin"></span>{:else}<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg>{/if}
          <span id="draftAiGoLabel">{draftAiWorking ? 'Drafting…' : 'Draft lesson'}</span>
        </button>
        <button class="draft-ai-cancel" id="draftAiCancel" type="button" onclick={() => draftAiOpen = false}>Cancel</button>
      </div>
    </div>
  </div>

  <!-- Voice -->
  <div class="field">
    <div class="field-head">
      <div class="cap">Voice</div>
      <button class="voice-manage-link" id="voiceManageLink" onclick={() => go('#voices')}>Manage voices →</button>
    </div>
    <div class="pinned-strip" id="pinnedStrip">
      {#if stripEmpty}
        <div class="pinned-empty">No voices pinned to Studio. <button type="button" class="text-link" onclick={() => go('#voices')}>Pin some in the Voices tab</button>.</div>
      {:else}
        {#each pinnedProfiles as profile (profile.id)}
          <button class="pinned-chip profile" class:active={profile.id === studio.activeProfileId} title={profile.isDefault ? 'Default profile' : 'Voice profile'} onclick={() => applyProfile(profile)}>
            {profile.name}{#if profile.isDefault}<span class="chip-mark">★</span>{/if}
          </button>
        {/each}
        {#each pinnedBuiltins as v (v.id)}
          <button class="pinned-chip voice" class:active={!studio.activeProfileId && v.id === studio.voice} title={!v.compat.includes(studio.model) ? `${v.label} — auto-switches model on click` : ''} onclick={() => applyVoice(v.id)}>{v.label}</button>
        {/each}
      {/if}
    </div>
    <div class="hint">Active voice: <strong>{activeVoiceMeta}</strong>. Fresh sessions default to Nova unless a last-used voice or profile is stored.</div>
    <VoiceGrid bind:value={studio.voice} model={studio.model} label="Reading voice" compact={true} onChange={applyVoice} />
  </div>

  <!-- Model + Speed -->
  <div class="row2">
    <div class="field">
      <div class="cap">Model</div>
      <div class="model-stack" id="modelStack">
        {#each MODELS as m (m.id)}
          <button class="model-btn" class:selected={studio.model === m.id} onclick={() => selectModel(m)}>
            <div class="mname">{m.label}</div><div class="mdesc">{m.desc}</div>
          </button>
        {/each}
      </div>
    </div>
    <div class="field speed-wrap">
      <div class="field-head">
        <label class="cap" for="speed">Speed</label>
        <span class="meta" id="speedVal">{studio.speed.toFixed(2)}×</span>
      </div>
      <input type="range" id="speed" min="0" max="1" step="0.001" value={speedPos} oninput={onSpeedInput} />
      <div class="scale"><span>0.25×</span><span>1×</span><span>4×</span></div>
      <div class="estimate">
        <div class="estimate-row"><span class="estimate-label">Listening</span><span class="estimate-val" id="estTime">{estTime}</span></div>
        <div class="estimate-row"><span class="estimate-label">Cost</span><span class="estimate-val" id="estCost">{estCost}</span></div>
      </div>
    </div>
  </div>

  <!-- Instructions -->
  <div class="field" id="instructionsField" class:shown={showInstructions}>
    <div class="field-head">
      <label class="cap" for="instructions">Voice instructions <span style="color:#6a6358;font-size:9px;letter-spacing:normal;text-transform:none;">(optional)</span></label>
    </div>
    <input type="text" id="instructions" placeholder="e.g. read in a calm, thoughtful tone, like a podcast host" bind:value={studio.instructions} oninput={onInstructionsInput} />
    <span class="hint">Only available with gpt-4o-mini-tts. Experimental: the model may respond subtly or ignore strong tone directions.</span>
  </div>

  <div class="err" class:shown={!!errMsg} id="errBox">
    {#if errMsg}
      <div>{errMsg}</div>
      {#if errRetry}
        <button class="err-retry-btn" onclick={() => { const r = errRetry; hideError(); r(); }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg> Retry generation
        </button>
      {/if}
    {/if}
  </div>

  <!-- Save-to -->
  <div class="save-to-row">
    <span class="cap">Save to:</span>
    <div class="bespoke-picker save-to-picker">
      <button type="button" class="bespoke-picker-trigger" aria-expanded={saveToOpen} onclick={() => saveToOpen = !saveToOpen}>
        <span>{selectedSaveToLabel()}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {#if saveToOpen}
        <div class="bespoke-picker-menu" role="menu">
          <button type="button" class:current={saveToValue === ''} onclick={() => selectSaveTo('')}>
            <span class="plate-swatch zone-yellow"></span>
            <span>{looseLeafLabel}</span>
            {#if saveToValue === ''}<span class="picker-check">✓</span>{/if}
          </button>
          {#each saveToDomains as d (d.id)}
            {@const domainTopics = topicsForDomain(d.id)}
            {#if domainTopics.length}
              <div class="picker-domain-label">
                <span class={`plate-swatch zone-${d.plate || 'cyan'}`}></span>
                <span>{d.name}</span>
              </div>
              {#each domainTopics as t (t.id)}
                <button type="button" class:current={saveToValue === t.id} onclick={() => selectSaveTo(t.id)}>
                  <span>{t.name}</span>
                  {#if saveToValue === t.id}<span class="picker-check">✓</span>{/if}
                </button>
              {/each}
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <!-- Generate buttons -->
  <div class="gen-btn-row">
    <button class="gen-btn primary" class:generating={genMode === 'gen'} id="genBtn" disabled={!canGenerate} aria-busy={genMode === 'gen'} onclick={generate}>
      {#if genMode === 'gen'}
        <span
          class="gen-btn-progress"
          class:indeterminate={gen.progressIndeterminate}
          style:width={gen.progressIndeterminate ? '100%' : `${gen.progressPct}%`}
          aria-hidden="true"
        ></span>
      {/if}
      <span class="gen-btn-content">
        {#if genMode !== 'gen'}<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/></svg>{/if}
        <span id="genLabel">{genMode === 'gen' ? gen.label : 'Generate'}</span>
      </span>
    </button>
    <button class="gen-btn secondary" class:generating={genMode === 'stream'} id="streamGenBtn" title="Start playing while remaining audio generates" disabled={!canGenerate} aria-busy={genMode === 'stream'} onclick={streamGenerate}>
      {#if genMode === 'stream'}
        <span
          class="gen-btn-progress"
          class:indeterminate={gen.progressIndeterminate}
          style:width={gen.progressIndeterminate ? '100%' : `${gen.progressPct}%`}
          aria-hidden="true"
        ></span>
      {/if}
      <span class="gen-btn-content">
        {#if genMode !== 'stream'}<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>{/if}
        <span id="streamGenLabel">{genMode === 'stream' ? gen.label : 'Stream + Generate'}</span>
      </span>
    </button>
  </div>
