<script>
  import { go } from '../stores/app.svelte.js';
  import { voiceProfiles, pinnedVoices, saveProfiles, savePinnedVoices } from '../stores/profiles.svelte.js';
  import { VOICES } from '../constants.js';
  import { speedToPos, posToSpeed } from '../format.js';
  import { showToast, showModal } from '../stores/ui.svelte.js';
  import { preview, playPreview, stopPreview } from '../preview.svelte.js';

  function modelShort(m) { return (m || '').replace('gpt-4o-mini-tts', '4o-mini'); }
  function isVoicePinned(id) { return pinnedVoices.includes(id); }

  const GALLERY_PREVIEW_TEXT = "Hello — this is a longer preview of how this voice sounds. Notice the pacing, the inflection, and the overall character. Some voices work better for narrative, others for explanation; with a passage like this one, the differences come through more clearly.";

  // --- profiles list actions ---
  function previewProfile(profile) {
    playPreview({ key: 'profile:' + profile.id, voiceId: profile.voice, model: profile.model, speed: profile.speed, instructions: profile.instructions || '', onError: m => showToast(m) });
  }
  function togglePinProfile(profile) {
    if (profile.isDefault) { showToast('Default profile is always pinned'); return; }
    profile.pinned = !profile.pinned;
    saveProfiles();
    showToast(profile.pinned ? `Pinned "${profile.name}" to Studio` : `Unpinned "${profile.name}"`);
  }
  function setDefaultProfile(profile) {
    voiceProfiles.forEach(p => p.isDefault = (p.id === profile.id));
    profile.pinned = true; // default is force-pinned
    saveProfiles();
    showToast('Default profile set');
  }
  function deleteProfile(profile) {
    showModal({
      title: 'Delete this profile?',
      body: `"${profile.name}" will be removed. Library items already generated with this profile are unaffected.`,
      confirmText: 'Delete',
      onConfirm: () => {
        const idx = voiceProfiles.findIndex(p => p.id === profile.id);
        if (idx >= 0) voiceProfiles.splice(idx, 1);
        saveProfiles();
        showToast('Profile deleted');
      },
    });
  }

  // --- voice gallery actions ---
  function previewGalleryVoice(v) {
    playPreview({ key: 'gallery:' + v.id, voiceId: v.id, model: 'gpt-4o-mini-tts', speed: 1.0, instructions: '', text: GALLERY_PREVIEW_TEXT, onError: m => showToast(m) });
  }
  function togglePinVoice(v) {
    if (isVoicePinned(v.id)) { const i = pinnedVoices.indexOf(v.id); if (i >= 0) pinnedVoices.splice(i, 1); }
    else pinnedVoices.push(v.id);
    savePinnedVoices();
    showToast(isVoicePinned(v.id) ? `Pinned ${v.label} to Studio` : `Unpinned ${v.label}`);
  }

  // --- profile modal ---
  let modalOpen = $state(false);
  let editingId = $state(null);
  let metaOpen = $state(false);
  let nameVal = $state('');
  let voiceVal = $state('nova');
  let modelVal = $state('gpt-4o-mini-tts');
  let speedVal = $state(1.0);
  let instructionsVal = $state('');
  let isDefaultVal = $state(false);
  let genderVal = $state(''), ageVal = $state(''), accentVal = $state(''), vibeVal = $state(''), useCaseVal = $state(''), notesVal = $state('');
  let nameInput;

  let modalTitle = $derived(editingId ? 'Edit voice profile' : 'New voice profile');
  let saveLabel = $derived(editingId ? 'Save changes' : 'Save profile');
  let compatVoices = $derived(VOICES.filter(v => v.compat.includes(modelVal)));
  let showProfileInstructions = $derived(modelVal === 'gpt-4o-mini-tts');
  let profileSpeedPos = $derived(speedToPos(speedVal));

  function openProfileModal(existing = null) {
    editingId = existing ? existing.id : null;
    nameVal = existing ? existing.name : '';
    modelVal = existing ? existing.model : 'gpt-4o-mini-tts';
    voiceVal = existing ? existing.voice : 'nova';
    speedVal = existing ? existing.speed : 1.0;
    instructionsVal = existing ? (existing.instructions || '') : '';
    isDefaultVal = existing ? !!existing.isDefault : (voiceProfiles.length === 0);
    genderVal = existing ? (existing.gender || '') : '';
    ageVal = existing ? (existing.age || '') : '';
    accentVal = existing ? (existing.accent || '') : '';
    vibeVal = existing ? (existing.vibe || '') : '';
    useCaseVal = existing ? (existing.useCase || '') : '';
    notesVal = existing ? (existing.notes || '') : '';
    metaOpen = !!(existing && (existing.gender || existing.age || existing.accent || existing.vibe || existing.useCase || existing.notes));
    stopPreview();
    modalOpen = true;
    setTimeout(() => nameInput && nameInput.focus(), 100);
  }
  function closeProfileModal() { stopPreview(); modalOpen = false; editingId = null; }

  // keep voice selection valid + stop preview when settings change
  function onModelChange() {
    if (!compatVoices.some(v => v.id === voiceVal)) voiceVal = compatVoices[0]?.id || 'nova';
    stopPreview();
  }
  function onSettingChange() { stopPreview(); }
  function onSpeedInput(e) { speedVal = posToSpeed(parseFloat(e.target.value)); stopPreview(); }

  function testPreview() {
    playPreview({ key: 'profile-test', voiceId: voiceVal, model: modelVal, speed: speedVal, instructions: instructionsVal.trim(), onError: m => showToast(m) });
  }

  function saveProfile() {
    const name = nameVal.trim();
    if (!name) { showToast('Profile name required'); return; }
    const data = {
      name, voice: voiceVal, model: modelVal, speed: posToSpeed(speedToPos(speedVal)),
      instructions: instructionsVal.trim(), isDefault: isDefaultVal,
      gender: genderVal.trim(), age: ageVal.trim(), accent: accentVal.trim(),
      vibe: vibeVal.trim(), useCase: useCaseVal.trim(), notes: notesVal.trim(),
    };
    if (data.isDefault) voiceProfiles.forEach(p => p.isDefault = false);
    if (editingId) {
      const idx = voiceProfiles.findIndex(p => p.id === editingId);
      if (idx >= 0) {
        voiceProfiles[idx] = { ...voiceProfiles[idx], ...data };
        if (data.isDefault) voiceProfiles[idx].pinned = true;
      }
    } else {
      voiceProfiles.push({
        id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
        ...data,
        pinned: data.isDefault || true, // new profiles default to pinned
        createdAt: new Date().toISOString(),
      });
    }
    saveProfiles();
    const wasEditing = !!editingId;
    closeProfileModal();
    showToast(wasEditing ? 'Profile updated' : 'Profile saved');
  }

  function profileMeta(p) {
    const bits = [];
    if (p.gender) bits.push(p.gender);
    if (p.age) bits.push(p.age);
    if (p.accent) bits.push(p.accent);
    if (p.vibe) bits.push(p.vibe);
    return bits.join(' · ');
  }
</script>

<div class="voices-intro">
  <div class="voices-intro-title">Voice profiles</div>
  <div class="voices-intro-desc">Save combinations of voice, speed, and instructions as reusable presets. Apply any profile from Studio with one click.</div>
</div>

<div class="voices-section-head">
  <span class="cap">Saved profiles</span>
  <button class="voices-add-btn" id="voicesAddBtn" onclick={() => openProfileModal(null)}>
    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
    New profile
  </button>
</div>
<div class="profiles-list" id="profilesList">
  {#if voiceProfiles.length === 0}
    <div class="lib-empty" style="padding:30px 20px;">
      <div style="font-size:13px; color:#d4ccbc;">No saved profiles yet</div>
      <div style="font-size:11px; margin-top:6px;">Save voice + speed + instructions combinations as named presets to use them quickly from Studio.</div>
    </div>
  {:else}
    {#each voiceProfiles as profile (profile.id)}
      <div class="profile-card" class:default={profile.isDefault} data-id={profile.id}>
        <button class="profile-preview-btn" class:loading={preview.loadingKey === 'profile:' + profile.id} class:playing={preview.playingKey === 'profile:' + profile.id} aria-label="Preview {profile.name}" onclick={(e) => { e.stopPropagation(); previewProfile(profile); }}>
          {#if preview.loadingKey === 'profile:' + profile.id}<div class="mini-spin"></div>
          {:else if preview.playingKey === 'profile:' + profile.id}<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h4v12H6zm8 0h4v12h-4z"/></svg>
          {:else}<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style="margin-left:1px"><path d="M8 5v14l11-7z"/></svg>{/if}
        </button>
        <div class="profile-body">
          <div class="profile-name-row">
            <div class="profile-name">{profile.name}</div>
            {#if profile.isDefault}<span class="profile-default-badge">Default</span>{/if}
          </div>
          <div class="profile-details">
            <strong style="color:#d4ccbc;">{profile.voice}</strong> · {modelShort(profile.model)} · {profile.speed.toFixed(2)}×
            {#if profile.instructions}<br><em>"{profile.instructions}"</em>{/if}
          </div>
          {#if profileMeta(profile)}<div class="profile-meta-line">{profileMeta(profile)}</div>{/if}
          {#if profile.useCase}<div class="profile-usecase-line">{profile.useCase}</div>{/if}
        </div>
        <div class="profile-actions">
          <button class="pin-btn {profile.pinned ? 'pinned' : ''} {profile.isDefault ? 'locked' : ''}" title={profile.isDefault ? 'Default is always pinned' : (profile.pinned ? 'Unpin from Studio' : 'Pin to Studio')} aria-label={profile.pinned ? 'Pinned' : 'Pin to Studio'} onclick={(e) => { e.stopPropagation(); togglePinProfile(profile); }}>
            {#if profile.pinned}<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 9V4l1-1V1H7v2l1 1v5l-2 2v2h5.2v7l.8 2 .8-2v-7H18v-2l-2-2z"/></svg>
            {:else}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>{/if}
          </button>
          {#if !profile.isDefault}
            <button class="profile-action-btn" title="Set as default" onclick={(e) => { e.stopPropagation(); setDefaultProfile(profile); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg></button>
          {/if}
          <button class="profile-action-btn" title="Edit" onclick={(e) => { e.stopPropagation(); openProfileModal(profile); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z"/></svg></button>
          <button class="profile-action-btn danger" title="Delete" onclick={(e) => { e.stopPropagation(); deleteProfile(profile); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg></button>
        </div>
      </div>
    {/each}
  {/if}
</div>

<div class="voices-section-head" style="margin-top:8px">
  <span class="cap">Voice gallery</span>
</div>
<div class="voices-intro-desc" style="margin-top:-8px">Listen to a longer test passage of any voice. Useful when picking voices for new profiles.</div>
<div class="voices-gallery" id="voicesGallery">
  {#each VOICES as v (v.id)}
    {@const miniOnly = v.compat.length === 1 && v.compat[0] === 'gpt-4o-mini-tts'}
    <div class="gallery-voice-card">
      <button class="gallery-preview-btn" class:loading={preview.loadingKey === 'gallery:' + v.id} class:playing={preview.playingKey === 'gallery:' + v.id} aria-label="Preview {v.label}" onclick={() => previewGalleryVoice(v)}>
        {#if preview.loadingKey === 'gallery:' + v.id}<div class="mini-spin"></div>
        {:else if preview.playingKey === 'gallery:' + v.id}<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h4v12H6zm8 0h4v12h-4z"/></svg>
        {:else}<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" style="margin-left:1px"><path d="M8 5v14l11-7z"/></svg>{/if}
      </button>
      <div class="gallery-voice-body">
        <div class="gallery-voice-name">{v.label}</div>
        <div class="gallery-voice-desc">{v.desc}</div>
        {#if miniOnly}<div class="gallery-voice-tag">4o-mini only</div>{/if}
      </div>
      <button class="pin-btn {isVoicePinned(v.id) ? 'pinned' : ''}" title={isVoicePinned(v.id) ? 'Unpin from Studio' : 'Pin to Studio'} aria-label={isVoicePinned(v.id) ? 'Unpin from Studio' : 'Pin to Studio'} onclick={() => togglePinVoice(v)}>
        {#if isVoicePinned(v.id)}<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 9V4l1-1V1H7v2l1 1v5l-2 2v2h5.2v7l.8 2 .8-2v-7H18v-2l-2-2z"/></svg>
        {:else}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>{/if}
      </button>
    </div>
  {/each}
</div>

<!-- PROFILE EDITOR MODAL -->
<div class="modal-backdrop" class:hidden={!modalOpen} id="profileModalBackdrop" role="presentation" onclick={(e) => { if (e.target.id === 'profileModalBackdrop') closeProfileModal(); }}>
  <div class="modal" style="max-width: 480px;">
    <div class="modal-title" id="profileModalTitle">{modalTitle}</div>
    <div class="profile-form">
      <div class="field">
        <label class="cap" for="profileName">Name</label>
        <input type="text" id="profileName" placeholder="e.g. Calm narrator, Energetic explainer" bind:this={nameInput} bind:value={nameVal} />
      </div>
      <div class="field">
        <label class="cap" for="profileVoice">Base voice</label>
        <select id="profileVoice" bind:value={voiceVal} onchange={onSettingChange}>
          {#each compatVoices as v (v.id)}<option value={v.id}>{v.label} — {v.desc}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label class="cap" for="profileModelSelect">Model</label>
        <select id="profileModelSelect" bind:value={modelVal} onchange={onModelChange}>
          <option value="gpt-4o-mini-tts">GPT-4o mini · Steerable</option>
          <option value="tts-1">Standard · Fastest</option>
          <option value="tts-1-hd">HD · Higher quality</option>
        </select>
      </div>
      <div class="field">
        <div class="field-head">
          <label class="cap" for="profileSpeed">Speed</label>
          <span class="meta" id="profileSpeedVal">{speedVal.toFixed(2)}×</span>
        </div>
        <input type="range" id="profileSpeed" min="0" max="1" step="0.001" value={profileSpeedPos} oninput={onSpeedInput} />
      </div>
      <div class="field" id="profileInstructionsField" class:shown={showProfileInstructions}>
        <label class="cap" for="profileInstructions">Voice instructions <span style="color:#6a6358;font-size:9px;letter-spacing:normal;text-transform:none;">(optional, gpt-4o-mini-tts only)</span></label>
        <input type="text" id="profileInstructions" placeholder="e.g. read in a calm, thoughtful tone" bind:value={instructionsVal} oninput={onSettingChange} />
      </div>
      <div class="field">
        <button class="profile-test-btn" class:loading={preview.loadingKey === 'profile-test'} class:playing={preview.playingKey === 'profile-test'} id="profileTestBtn" title="Generate a preview with current settings" onclick={testPreview}>
          {#if preview.loadingKey === 'profile-test'}<div class="mini-spin"></div><span id="profileTestBtnLabel">Working...</span>
          {:else if preview.playingKey === 'profile-test'}<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h4v12H6zm8 0h4v12h-4z"/></svg><span id="profileTestBtnLabel">Stop</span>
          {:else}<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style="margin-left:1px"><path d="M8 5v14l11-7z"/></svg><span id="profileTestBtnLabel">Test preview</span>{/if}
        </button>
        <span class="hint">Hear how your current settings sound before saving.</span>
      </div>

      <button type="button" class="profile-meta-toggle" class:open={metaOpen} id="profileMetaToggle" onclick={() => metaOpen = !metaOpen}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>
        <span>Optional details</span>
      </button>
      <div class="profile-meta-fields" class:shown={metaOpen} id="profileMetaFields">
        <div class="profile-meta-grid">
          <div class="field"><label class="cap" for="profileGender">Gender</label><input type="text" id="profileGender" placeholder="e.g. female, male, neutral" bind:value={genderVal} /></div>
          <div class="field"><label class="cap" for="profileAge">Age</label><input type="text" id="profileAge" placeholder="e.g. young adult, mature" bind:value={ageVal} /></div>
          <div class="field"><label class="cap" for="profileAccent">Accent</label><input type="text" id="profileAccent" placeholder="e.g. American, British" bind:value={accentVal} /></div>
          <div class="field"><label class="cap" for="profileVibe">Vibe</label><input type="text" id="profileVibe" placeholder="e.g. warm, sharp, contemplative" bind:value={vibeVal} /></div>
        </div>
        <div class="field"><label class="cap" for="profileUseCase">Use case</label><input type="text" id="profileUseCase" placeholder="e.g. lessons on history, casual podcasts" bind:value={useCaseVal} /></div>
        <div class="field"><label class="cap" for="profileNotes">Notes</label><input type="text" id="profileNotes" placeholder="Free-text notes for your reference" bind:value={notesVal} /></div>
      </div>

      <div class="field">
        <label class="settings-toggle-row" style="font-size:12px;">
          <input type="checkbox" id="profileIsDefault" bind:checked={isDefaultVal} />
          <span>Set as default profile</span>
        </label>
        <span class="hint" style="margin-top:2px;">Default profile loads first time you open Studio. After that, your last-used settings persist.</span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="settings-action-btn" id="profileModalCancel" onclick={closeProfileModal}>Cancel</button>
      <button class="settings-action-btn" id="profileModalSave" style="border-color: #d97706; color: #d97706;" onclick={saveProfile}>{saveLabel}</button>
    </div>
  </div>
</div>
