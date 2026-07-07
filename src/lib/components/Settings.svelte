<script>
  import JSZip from 'jszip';
  import {
    getStoredOpenAIKey, setStoredOpenAIKey, clearStoredOpenAIKey,
    getStoredAnthropicKey, setStoredAnthropicKey, clearStoredAnthropicKey,
  } from '../keys.js';
  import { keyState } from '../stores/keys.svelte.js';
  import {
    dbGetAllItems, dbAddItem, dbClearAll, dbClearStore, makeLesson, uuid,
    hasExampleContent, clearExampleContent,
  } from '../db.js';
  import { DEFAULT_PREVIEW_TEXT, PREVIEW_TEXT_KEY, getPreviewText } from '../constants.js';
  import { formatBytes } from '../format.js';
  import { showToast, showModal } from '../stores/ui.svelte.js';
  import { player, setJumpSeconds } from '../stores/player.svelte.js';
  import { route, go } from '../stores/app.svelte.js';
  import { autoTitleSetting, setAutoTitleDefault } from '../stores/studio.svelte.js';
  import VoiceGrid from './VoiceGrid.svelte';

  // --- OpenAI key (bound to live field; storage synced per TP-13.1 coherence) ---
  let openaiSaved = $state(!!getStoredOpenAIKey());
  let openaiShown = $state(false);
  function onOpenaiInput() {
    if (getStoredOpenAIKey() && keyState.openaiField !== getStoredOpenAIKey()) openaiSaved = false;
  }
  function openaiRemember() {
    const val = keyState.openaiField.trim();
    if (!val) return;
    setStoredOpenAIKey(val);
    openaiSaved = true;
    keyState.openaiStored = !!getStoredOpenAIKey();
  }
  function openaiRemove() {
    clearStoredOpenAIKey();
    keyState.openaiField = '';
    openaiSaved = false;
    keyState.openaiStored = false;
  }
  function openaiBlur() {
    const val = keyState.openaiField.trim();
    if (val && val.startsWith('sk-') && val !== getStoredOpenAIKey()) {
      setStoredOpenAIKey(val); openaiSaved = true;
    }
    keyState.openaiStored = !!getStoredOpenAIKey();
  }
  let openaiStatus = $derived(
    keyState.openaiStored ? '✓ Key stored in this browser'
      : (keyState.openaiField.trim() ? 'Tap elsewhere to save, or click save' : 'No key set')
  );

  // --- Anthropic key ---
  let anthSaved = $state(!!getStoredAnthropicKey());
  let anthShown = $state(false);
  function onAnthInput() {
    if (getStoredAnthropicKey() && keyState.anthropicField !== getStoredAnthropicKey()) anthSaved = false;
  }
  function anthRemember() {
    const val = keyState.anthropicField.trim();
    if (!val) return;
    setStoredAnthropicKey(val);
    anthSaved = true;
    keyState.anthropicStored = !!getStoredAnthropicKey();
  }
  function anthRemove() {
    clearStoredAnthropicKey();
    keyState.anthropicField = '';
    anthSaved = false;
    keyState.anthropicStored = false;
  }
  function anthBlur() {
    const val = keyState.anthropicField.trim();
    if (val && val.startsWith('sk-ant-') && val !== getStoredAnthropicKey()) {
      setStoredAnthropicKey(val); anthSaved = true;
    }
    keyState.anthropicStored = !!getStoredAnthropicKey();
  }
  let anthStatus = $derived(
    keyState.anthropicStored ? '✓ Key stored in this browser'
      : (keyState.anthropicField.trim() ? 'Tap elsewhere to save, or click save' : 'No key set')
  );

  // --- simple localStorage-backed settings ---
  let defaultVoice = $state(localStorage.getItem('platen_last_voice') || 'nova');
  function onDefaultVoiceChange(id) {
    defaultVoice = id;
    localStorage.setItem('platen_last_voice', id);
  }

  let defaultInstructions = $state(localStorage.getItem('platen_default_instructions') || '');
  $effect(() => { localStorage.setItem('platen_default_instructions', defaultInstructions); });

  function onAutoTitleChange() { setAutoTitleDefault(autoTitleSetting.defaultOn); }

  let fsSourceDefault = $state(localStorage.getItem('platen_fs_source_default') || 'expanded');
  function onFsSourceChange() { localStorage.setItem('platen_fs_source_default', fsSourceDefault); }
  let jumpSecondsValue = $state(player.jumpSeconds);
  function onJumpSecondsChange() { jumpSecondsValue = setJumpSeconds(jumpSecondsValue); }

  let previewText = $state(getPreviewText());
  $effect(() => { localStorage.setItem(PREVIEW_TEXT_KEY, previewText); });
  function resetPreviewText() { previewText = DEFAULT_PREVIEW_TEXT; }

  // --- library management ---
  let storageInfo = $state('— items · — MB');
  let exporting = $state(false);
  let hasExamples = $state(false);
  let fileInput;

  async function refreshStorageInfo() {
    const items = await dbGetAllItems();
    const totalBytes = items.reduce((s, i) => s + (i.fileSizeBytes || 0), 0);
    storageInfo = `${items.length} item${items.length !== 1 ? 's' : ''} · ${formatBytes(totalBytes)}`;
  }
  async function refreshExampleBtnState() { hasExamples = await hasExampleContent(); }
  // refresh when the Settings tab becomes active (mirrors switchTab → refresh*)
  $effect(() => { if (route.tab === 'more' && route.morePanel === 'settings') { refreshStorageInfo(); refreshExampleBtnState(); } });

  function buildExportAudioName(item) {
    const clean = (item.title || 'untitled')
      .replace(/[\/\\:*?"<>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\s+/g, '-')
      .toLowerCase()
      .slice(0, 64) || 'untitled';
    const shortId = String(item.id || uuid()).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'audio';
    return `${clean}-${shortId}.mp3`;
  }

  async function exportLib() {
    const items = await dbGetAllItems();
    if (items.length === 0) { showToast('Library is empty'); return; }
    exporting = true;
    try {
      const zip = new JSZip();
      const manifest = items.map(item => ({
        id: item.id, title: item.title, text: item.text, status: item.status,
        voice: item.voice, model: item.model, speed: item.speed,
        instructions: item.instructions, durationSeconds: item.durationSeconds,
        generationSeconds: item.generationSeconds, fileSizeBytes: item.fileSizeBytes,
        createdAt: item.createdAt, lastPlayedAt: item.lastPlayedAt,
        audioRenderedAt: item.audioRenderedAt, audioIsStale: item.audioIsStale,
        draftModel: item.draftModel, researchSources: item.researchSources,
        starred: item.starred,
        audioFile: item.audioBlob ? `audio/${buildExportAudioName(item)}` : null,
      }));
      zip.file('manifest.json', JSON.stringify({
        platen_version: 'TP-16.6', exported_at: new Date().toISOString(), items: manifest,
      }, null, 2));
      const audioFolder = zip.folder('audio');
      items.forEach(item => { if (item.audioBlob) audioFolder.file(buildExportAudioName(item), item.audioBlob); });
      const content = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(content);
      a.download = `platen-library-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      showToast(`Exported ${items.length} item${items.length !== 1 ? 's' : ''}`);
    } catch (e) {
      showToast('Export failed: ' + e.message);
    } finally {
      exporting = false;
    }
  }

  async function onImportFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const zip = await JSZip.loadAsync(file);
      const manifestFile = zip.file('manifest.json');
      if (!manifestFile) throw new Error('Not a valid Platen export (no manifest.json)');
      const manifest = JSON.parse(await manifestFile.async('text'));
      const existing = await dbGetAllItems();
      const existingKeys = new Set(existing.map(i => `${i.title}|${i.createdAt}`));
      let imported = 0, skipped = 0;
      for (const m of manifest.items) {
        const key = `${m.title}|${m.createdAt}`;
        if (existingKeys.has(key)) { skipped++; continue; }
        let audioBlob = null;
        if (m.audioFile) {
          const af = zip.file(m.audioFile);
          if (af) audioBlob = new Blob([await af.async('blob')], { type: 'audio/mpeg' });
        }
        const text = m.text != null ? m.text : (m.sourceText || '');
        const isPublished = !!audioBlob && (m.status !== 'draft');
        const lesson = makeLesson({
          id: uuid(), title: m.title || 'Untitled', text,
          status: isPublished ? 'published' : 'draft', topicId: null, position: null,
          audioBlob: isPublished ? audioBlob : null,
          voice: isPublished ? m.voice : null, model: isPublished ? m.model : null,
          speed: isPublished ? m.speed : null,
          instructions: isPublished ? (m.instructions || null) : null,
          durationSeconds: isPublished ? (m.durationSeconds || 0) : null,
          generationSeconds: isPublished ? (m.generationSeconds || 0) : null,
          fileSizeBytes: isPublished ? (m.fileSizeBytes || 0) : null,
          audioRenderedAt: isPublished ? (m.audioRenderedAt || m.createdAt) : null,
          draftModel: m.draftModel || null,
          researchSources: Array.isArray(m.researchSources) ? m.researchSources : [],
          lastPlayedAt: m.lastPlayedAt || null, starred: !!m.starred,
          createdAt: m.createdAt || new Date().toISOString(),
        });
        await dbAddItem(lesson);
        imported++;
      }
      await refreshStorageInfo();
      refreshExampleBtnState();
      showToast(`Imported ${imported} to Loose Leaf, skipped ${skipped} duplicate${skipped !== 1 ? 's' : ''}`);
    } catch (err) {
      showToast('Import failed: ' + err.message);
    } finally {
      e.target.value = '';
    }
  }

  function clearExamples() {
    showModal({
      title: 'Clear example content?',
      body: 'The "Getting Started" topic and its example lessons (plus the example Loose Leaf items) will be removed. Your own content is untouched.',
      confirmText: 'Clear examples', danger: false,
      onConfirm: async () => {
        await clearExampleContent();
        if (player.current && String(player.current.id).startsWith('example_')) {
          player.audioEl && player.audioEl.pause();
          player.current = null; player.shown = false;
        }
        if (route.topicId && String(route.topicId).startsWith('example_')) { go('#library'); }
        await refreshStorageInfo();
        refreshExampleBtnState();
        showToast('Example content cleared');
      },
    });
  }

  function clearLib() {
    showModal({
      title: 'Clear entire library?',
      body: 'All lessons and topics — audio, text, and organization — will be permanently deleted. This cannot be undone.',
      confirmText: 'Clear all',
      onConfirm: async () => {
        await dbClearAll();
        await dbClearStore('topics');
        if (player.current) {
          player.audioEl && player.audioEl.pause();
          player.current = null; player.shown = false;
        }
        if (window.location.hash.startsWith('#library/topic/')) go('#library');
        await refreshStorageInfo();
        refreshExampleBtnState();
        showToast('Library cleared');
      },
    });
  }
</script>

<!-- OpenAI key -->
<div class="settings-section">
  <div class="settings-section-title">OpenAI API Key</div>
  <div class="settings-row">
    <div class="key-wrap" id="keyWrap" class:shown={openaiShown}>
      <input type="text" id="apiKey" name="bindery-openai-api-key" class="secret-field" class:masked={!openaiShown}
             placeholder="sk-proj-..." autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
             bind:value={keyState.openaiField} oninput={onOpenaiInput} onblur={openaiBlur} />
      <div class="key-actions">
        <button id="rememberBtn" title="Save in this browser" style={openaiSaved ? 'color:#6a8a60' : ''} onclick={openaiRemember}>{openaiSaved ? 'saved' : 'save'}</button>
        {#if keyState.openaiStored}<button id="removeOpenaiBtn" title="Remove key from this browser" onclick={openaiRemove}>remove</button>{/if}
        <button id="showBtn" onclick={() => openaiShown = !openaiShown}>{openaiShown ? 'hide' : 'show'}</button>
      </div>
    </div>
    <div class="key-status" id="keyStatus" class:missing={!keyState.openaiStored && !keyState.openaiField.trim()}>
      <span id="keyStatusText">{openaiStatus}</span>
    </div>
    <span class="hint">Used for <strong>audio generation</strong> and optional OpenAI curriculum drafting. Stored locally in your browser only. Get one at <a href="https://platform.openai.com/api-keys" target="_blank" style="color:#a09080;text-decoration:none;border-bottom:1px solid #4a4540;">platform.openai.com/api-keys</a></span>
  </div>
</div>

<!-- Anthropic key -->
<div class="settings-section">
  <div class="settings-section-title">Anthropic API Key</div>
  <div class="settings-row">
    <div class="key-wrap" id="anthKeyWrap" class:shown={anthShown}>
      <input type="text" id="anthKey" name="bindery-anthropic-api-key" class="secret-field" class:masked={!anthShown}
             placeholder="sk-ant-..." autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
             bind:value={keyState.anthropicField} oninput={onAnthInput} onblur={anthBlur} />
      <div class="key-actions">
        <button id="anthRememberBtn" title="Save in this browser" style={anthSaved ? 'color:#6a8a60' : ''} onclick={anthRemember}>{anthSaved ? 'saved' : 'save'}</button>
        {#if keyState.anthropicStored}<button id="removeAnthBtn" title="Remove key from this browser" onclick={anthRemove}>remove</button>{/if}
        <button id="anthShowBtn" onclick={() => anthShown = !anthShown}>{anthShown ? 'hide' : 'show'}</button>
      </div>
    </div>
    <div class="key-status" id="anthKeyStatus" class:missing={!keyState.anthropicStored && !keyState.anthropicField.trim()}>
      <span id="anthKeyStatusText">{anthStatus}</span>
    </div>
    <span class="hint">Used for <strong>AI drafting and summaries</strong> (text). Stored locally in your browser only. Get one at <a href="https://console.anthropic.com" target="_blank" style="color:#a09080;text-decoration:none;border-bottom:1px solid #4a4540;">console.anthropic.com</a></span>
  </div>
</div>

<!-- Default Reading Voice -->
<div class="settings-section">
  <div class="settings-section-title">Default Reading Voice</div>
  <div class="settings-row">
    <VoiceGrid bind:value={defaultVoice} label="Default reading voice" compact={true} onChange={onDefaultVoiceChange} />
    <span class="hint">Used by fresh Studio sessions unless a more recent voice/profile choice is already stored.</span>
  </div>
</div>

<!-- Default Voice Instructions -->
<div class="settings-section">
  <div class="settings-section-title">Default Voice Instructions</div>
  <div class="settings-row">
    <input type="text" id="defaultInstructions" placeholder="e.g. read in a calm, thoughtful tone, like a podcast host" bind:value={defaultInstructions} />
    <span class="hint">Pre-populates the Studio's voice instructions field on each new session. Only used with gpt-4o-mini-tts; delivery changes are experimental and can be subtle.</span>
  </div>
</div>

<!-- Title Generation -->
<div class="settings-section">
  <div class="settings-section-title">Title Generation</div>
  <div class="settings-row">
    <label class="settings-toggle-row">
      <input type="checkbox" id="autoTitleDefaultToggle" bind:checked={autoTitleSetting.defaultOn} onchange={onAutoTitleChange} />
      <span>Auto-generate titles when clicking Generate</span>
    </label>
    <span class="hint">When ON, Studio will create a title for you (using AI) before generating audio. Costs ~$0.0001 per title. Per-session override available in Studio.</span>
  </div>
</div>

<!-- Player Defaults -->
<div class="settings-section">
  <div class="settings-section-title">Player Defaults</div>
  <div class="settings-row">
    <label class="cap" for="fsSourceDefault">Fullscreen source text</label>
    <select id="fsSourceDefault" bind:value={fsSourceDefault} onchange={onFsSourceChange}>
      <option value="expanded">Always start expanded</option>
      <option value="collapsed">Always start collapsed</option>
      <option value="remember">Remember last state</option>
    </select>
    <span class="hint">Controls whether the source text panel in the fullscreen "Now Playing" view starts open or closed.</span>
  </div>
  <div class="settings-row">
    <label class="cap" for="jumpSeconds">Jump length</label>
    <input type="number" id="jumpSeconds" min="5" max="60" step="5" bind:value={jumpSecondsValue} onchange={onJumpSecondsChange} onblur={onJumpSecondsChange} />
    <span class="hint">Mini-player jumps use this length. Fullscreen outer jump buttons use twice this length.</span>
  </div>
</div>

<!-- Voice Preview Text -->
<div class="settings-section">
  <div class="settings-section-title">Voice Preview Text</div>
  <div class="settings-row">
    <textarea id="previewTextEl" rows="3" placeholder="Text used when previewing voices..." bind:value={previewText}></textarea>
    <div class="settings-actions-row" style="margin-top: 6px;">
      <button class="settings-action-btn" id="resetPreviewTextBtn" onclick={resetPreviewText}>Reset to default</button>
    </div>
    <span class="hint">The passage used for voice previews (in Studio, Voices tab, and profile editor). Keep it short for snappier previews; longer passages reveal more of a voice's character.</span>
  </div>
</div>

<!-- Library Management -->
<div class="settings-section">
  <div class="settings-section-title">Library Management</div>
  <div class="settings-info" id="storageInfo">{storageInfo}</div>
  <div class="settings-actions-row">
    <button class="settings-action-btn" id="exportLibBtn" disabled={exporting} onclick={exportLib}>{exporting ? 'Exporting...' : 'Export library (.zip)'}</button>
    <button class="settings-action-btn" id="importLibBtn" onclick={() => fileInput.click()}>Import library (.zip)</button>
    <input type="file" id="importLibFile" accept=".zip" style="display:none" bind:this={fileInput} onchange={onImportFile} />
    <button class="settings-action-btn" id="clearExamplesBtn" disabled={!hasExamples} onclick={clearExamples}>Clear example content</button>
    <button class="settings-action-btn danger" id="clearLibBtn" onclick={clearLib}>Clear library</button>
  </div>
</div>

<!-- About -->
<div class="settings-section">
  <div class="settings-section-title">About</div>
  <div class="settings-info">
    Bindery TP-16.6 · Test Press 16.6<br>
    A focused tool for turning text into audio.<br>
    Built by Platen Magnetics.
  </div>
</div>
