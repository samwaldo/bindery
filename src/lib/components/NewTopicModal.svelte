<script>
  import { go } from '../stores/app.svelte.js';
  import { dbPutTopic, makeTopic, ensureDefaultDomain } from '../db.js';
  import {
    generateSyllabusDraft, makeSyllabus, makeSyllabusSlot, normalizeSyllabus, SYLLABUS_DEPTHS,
  } from '../curriculum.js';
  import {
    AUTHORING_MODELS, DEFAULT_AUTHORING_MODEL, authoringModelLabel,
  } from '../constants.js';
  import { showToast } from '../stores/ui.svelte.js';

  let {
    open = false, domainId = null, domains = [], topic = null, initialPrompt = '', onClose, onSaved,
  } = $props();

  let step = $state('brief');
  let promptValue = $state('');
  let nameValue = $state('');
  let descValue = $state('');
  let pickedDomain = $state(null);
  let depthValue = $state('standard');
  let targetMinutes = $state(8);
  let lessonCount = $state(6);
  let syllabusModel = $state(DEFAULT_AUTHORING_MODEL);
  let lessonModel = $state(DEFAULT_AUTHORING_MODEL);
  let researchEnabled = $state(true);
  let sources = $state([]);
  let slots = $state([]);
  let working = $state(false);
  let errorMessage = $state('');
  let promptInput = $state(null);

  let liveDomains = $derived(domains.filter(d => !d.archivedAt && !d.deletedAt));
  let isEditing = $derived(!!topic);

  $effect(() => {
    if (!open) return;
    const syllabus = normalizeSyllabus(topic?.syllabus);
    promptValue = syllabus.description || initialPrompt || '';
    nameValue = topic?.name || '';
    descValue = syllabus.description;
    pickedDomain = topic?.domainId || domainId || liveDomains[0]?.id || null;
    depthValue = syllabus.depth;
    targetMinutes = syllabus.targetMinutes;
    lessonCount = syllabus.slots.length || 6;
    syllabusModel = topic ? syllabus.syllabusModel : DEFAULT_AUTHORING_MODEL;
    lessonModel = topic ? syllabus.lessonModel : DEFAULT_AUTHORING_MODEL;
    researchEnabled = topic ? syllabus.researchEnabled : true;
    sources = topic ? syllabus.sources : [];
    slots = syllabus.slots.map(slot => ({ ...slot }));
    step = topic && syllabus.slots.length ? 'review' : 'brief';
    working = false;
    errorMessage = '';
    setTimeout(() => promptInput && promptInput.focus(), 30);
  });

  function close() { onClose && onClose(); }
  function openSettings() { close(); go('#more/settings'); }
  function openUsage() { close(); go('#more/usage'); }

  async function draftSyllabus() {
    const prompt = promptValue.trim();
    if (!prompt) { promptInput && promptInput.focus(); return; }
    working = true;
    errorMessage = '';
    try {
      const proposal = await generateSyllabusDraft({
        prompt,
        domainId: topic?.domainId || domainId || pickedDomain,
        lessonCount,
        depth: depthValue,
        targetMinutes,
        syllabusModel,
        lessonModel,
        researchEnabled,
      });
      nameValue = proposal.name;
      descValue = proposal.syllabus.description;
      sources = proposal.syllabus.sources;
      slots = proposal.syllabus.slots;
      step = 'review';
    } catch (error) {
      errorMessage = error.message === 'NO_ANTHROPIC_KEY'
        ? 'Set your Anthropic API key in Settings to use that model.'
        : error.message === 'NO_OPENAI_KEY'
          ? 'Set your OpenAI API key in Settings to use that model.'
        : (error.message || 'Syllabus drafting failed.');
    } finally {
      working = false;
    }
  }

  function startManually() {
    const prompt = promptValue.trim();
    nameValue = nameValue || prompt.split(/[.!?\n]/)[0].trim().slice(0, 72) || 'New topic';
    descValue = descValue || prompt;
    if (!slots.length) slots = [makeSyllabusSlot({ title: 'First lesson', brief: '' }, 0)];
    step = 'review';
    errorMessage = '';
  }

  function updateSlot(index, field, value) {
    slots[index] = { ...slots[index], [field]: value };
    slots = [...slots];
  }

  function moveSlot(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= slots.length) return;
    const next = [...slots];
    [next[index], next[target]] = [next[target], next[index]];
    slots = next.map((slot, i) => ({ ...slot, position: i + 1 }));
  }

  function removeSlot(index) {
    slots = slots.filter((_, i) => i !== index)
      .map((slot, i) => ({ ...slot, position: i + 1 }));
  }

  function addSlot() {
    slots = [...slots, makeSyllabusSlot({ title: `Lesson ${slots.length + 1}` }, slots.length)];
  }

  async function save() {
    const name = nameValue.trim();
    if (!name) return;
    let domId = topic?.domainId || domainId || pickedDomain;
    if (!domId) domId = (await ensureDefaultDomain()).id;
    const syllabus = makeSyllabus({
      description: descValue,
      depth: depthValue,
      targetMinutes,
      syllabusModel,
      lessonModel,
      researchEnabled,
      sources,
      slots: slots.map((slot, i) => ({ ...slot, position: i + 1 })),
    });
    const saved = topic
      ? { ...topic, name, syllabus }
      : makeTopic({ name, domainId: domId, syllabus });
    await dbPutTopic(saved);
    close();
    showToast(topic ? 'Syllabus saved' : 'Topic and syllabus created');
    onSaved && onSaved(saved);
    if (!topic) go(`#home/topic/${encodeURIComponent(saved.id)}`);
  }

  function onKey(event) {
    if (event.key === 'Escape') close();
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      step === 'brief' ? draftSyllabus() : save();
    }
  }
</script>

<div class="modal-backdrop" class:hidden={!open} role="presentation" onclick={(event) => { if (event.currentTarget === event.target) close(); }}>
  <div class="modal curriculum-modal" role="dialog" aria-modal="true" aria-label={isEditing ? 'Edit syllabus' : 'New topic'}>
    <div class="modal-title">{isEditing ? 'Edit syllabus' : 'New topic'}</div>

    {#if step === 'brief'}
      <div class="modal-body curriculum-brief">
        <label class="cap create-label" for="topicPromptInput">What do you want to learn?</label>
        <textarea
          id="topicPromptInput"
          rows="5"
          bind:this={promptInput}
          bind:value={promptValue}
          placeholder="Describe the subject, your current level, and what you want to understand or be able to do."
          onkeydown={onKey}
        ></textarea>

        {#if !topic && !domainId && liveDomains.length > 1}
          <div class="cap create-label">Domain</div>
          <div class="curriculum-domain-picks">
            {#each liveDomains as domain (domain.id)}
              <button type="button" class:active={pickedDomain === domain.id} onclick={() => pickedDomain = domain.id}>{domain.name}</button>
            {/each}
          </div>
        {/if}

        <div class="curriculum-options">
          <div>
            <div class="cap create-label">Depth</div>
            <div class="curriculum-segments">
              {#each SYLLABUS_DEPTHS as depth (depth.id)}
                <button type="button" class:active={depthValue === depth.id} onclick={() => depthValue = depth.id}>{depth.label}</button>
              {/each}
            </div>
          </div>
          <label>
            <span class="cap create-label">Lessons</span>
            <input type="number" min="2" max="12" bind:value={lessonCount} />
          </label>
          <label>
            <span class="cap create-label">Minutes each</span>
            <input type="number" min="3" max="30" bind:value={targetMinutes} />
          </label>
        </div>

        <div class="curriculum-generation-options">
          <div>
            <div class="cap create-label">Syllabus model</div>
            <div class="curriculum-model-picks">
              {#each AUTHORING_MODELS as model (model.id)}
                <button type="button" class:active={syllabusModel === model.id} onclick={() => syllabusModel = model.id}>
                  <strong>{model.label}</strong>
                  <span>{model.desc}</span>
                  <small>{model.syllabusCostRange || model.costRange} per syllabus</small>
                </button>
              {/each}
            </div>
          </div>
          <div>
            <div class="cap create-label">Lesson model</div>
            <div class="curriculum-model-picks">
              {#each AUTHORING_MODELS as model (model.id)}
                <button type="button" class:active={lessonModel === model.id} onclick={() => lessonModel = model.id}>
                  <strong>{model.label}</strong>
                  <span>{model.desc}</span>
                  <small>{model.costRange} per 5-min script</small>
                </button>
              {/each}
            </div>
          </div>
          <button
            type="button"
            class="curriculum-research-toggle"
            class:active={researchEnabled}
            aria-pressed={researchEnabled}
            onclick={() => researchEnabled = !researchEnabled}
          >
            <span class="research-check">{researchEnabled ? '✓' : ''}</span>
            <span><strong>Allow web research</strong><small>Uses current information when it helps · adds ~$0.01–0.04 per draft.</small></span>
          </button>
          <button type="button" class="curriculum-cost-link" onclick={openUsage}>
            Compare models and costs →
          </button>
        </div>

        {#if errorMessage}
          <div class="curriculum-error">
            {errorMessage}
            {#if errorMessage.includes('Settings')}<button type="button" class="text-link" onclick={openSettings}>Open Settings</button>{/if}
          </div>
        {/if}
      </div>
      <div class="modal-actions curriculum-actions">
        <button class="settings-action-btn" onclick={close}>Cancel</button>
        <button class="settings-action-btn" onclick={startManually}>Start manually</button>
        <button class="settings-action-btn primary" disabled={working || !promptValue.trim()} onclick={draftSyllabus}>
          {working ? (researchEnabled ? 'Researching + drafting...' : 'Drafting syllabus...') : 'Draft syllabus'}
        </button>
      </div>
    {:else}
      <div class="modal-body curriculum-review">
        <div class="curriculum-review-head">
          <div>
            <div class="cap">Proposed syllabus</div>
            <div class="hint">Edit everything before creating lesson scripts.</div>
          </div>
          <button type="button" class="text-link" onclick={() => step = 'brief'}>Change brief</button>
        </div>

        <label class="cap create-label" for="topicNameInput">Topic name</label>
        <input id="topicNameInput" type="text" bind:value={nameValue} placeholder="Topic name" onkeydown={onKey} />

        <label class="cap create-label" for="topicDescInput">Course purpose</label>
        <textarea id="topicDescInput" rows="3" bind:value={descValue} placeholder="What this course should accomplish" onkeydown={onKey}></textarea>

        <div class="curriculum-outline-head">
          <span class="cap">Lesson sequence</span>
          <span class="curriculum-target">
            {depthValue} · ~{targetMinutes} min · {authoringModelLabel(lessonModel)}{researchEnabled ? ' · research' : ''}
          </span>
        </div>
        <div class="curriculum-slot-editor">
          {#each slots as slot, index (slot.id)}
            <div class="curriculum-slot-edit">
              <div class="curriculum-slot-number">{String(index + 1).padStart(2, '0')}</div>
              <div class="curriculum-slot-fields">
                <input
                  type="text"
                  value={slot.title}
                  aria-label={`Lesson ${index + 1} title`}
                  oninput={(event) => updateSlot(index, 'title', event.currentTarget.value)}
                />
                <textarea
                  rows="2"
                  value={slot.brief}
                  aria-label={`Lesson ${index + 1} brief`}
                  placeholder="What this lesson should teach and why it belongs here"
                  oninput={(event) => updateSlot(index, 'brief', event.currentTarget.value)}
                ></textarea>
              </div>
              <div class="curriculum-slot-tools">
                <button type="button" aria-label="Move lesson up" disabled={index === 0} onclick={() => moveSlot(index, -1)}>↑</button>
                <button type="button" aria-label="Move lesson down" disabled={index === slots.length - 1} onclick={() => moveSlot(index, 1)}>↓</button>
                <button type="button" class="danger" aria-label="Remove lesson" onclick={() => removeSlot(index)}>×</button>
              </div>
            </div>
          {/each}
          <button type="button" class="curriculum-add-slot" onclick={addSlot}>+ Add lesson</button>
        </div>

        {#if sources.length}
          <div class="curriculum-research-sources">
            <div class="cap">Research sources</div>
            <div class="hint">These informed the syllabus and stay outside the spoken lesson text.</div>
            {#each sources as source (source.url)}
              <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
            {/each}
          </div>
        {/if}
      </div>
      <div class="modal-actions curriculum-actions">
        <button class="settings-action-btn" onclick={close}>Cancel</button>
        <button class="settings-action-btn primary" disabled={!nameValue.trim() || slots.length === 0} onclick={save}>
          {topic ? 'Save syllabus' : 'Create topic'}
        </button>
      </div>
    {/if}
  </div>
</div>
