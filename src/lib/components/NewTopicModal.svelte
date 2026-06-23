<script>
  import { go } from '../stores/app.svelte.js';
  import { dbPutTopic, makeTopic, ensureDefaultDomain } from '../db.js';
  import { showToast } from '../stores/ui.svelte.js';

  // Domain-aware topic creation. A name is required; an optional one-line
  // description seeds the topic's syllabus so later lessons can build on it
  // (the engine already reads topic.syllabus.description as context). The richer
  // conversational syllabus is deferred to TP-16. Pass `domainId` to fix the
  // domain (e.g. from a Domain view); otherwise a picker is shown.
  let { open = false, domainId = null, domains = [], onClose, onSaved } = $props();

  let nameValue = $state('');
  let descValue = $state('');
  let pickedDomain = $state(null);
  let nameInput;

  let liveDomains = $derived(domains.filter(d => !d.archivedAt && !d.deletedAt));

  $effect(() => {
    if (open) {
      nameValue = ''; descValue = '';
      pickedDomain = domainId || (liveDomains[0] && liveDomains[0].id) || null;
      setTimeout(() => nameInput && nameInput.focus(), 30);
    }
  });

  function close() { onClose && onClose(); }
  async function save() {
    const name = nameValue.trim();
    if (!name) { nameInput && nameInput.focus(); return; }
    let domId = domainId || pickedDomain;
    if (!domId) domId = (await ensureDefaultDomain()).id;
    const desc = descValue.trim();
    const topic = makeTopic({ name, domainId: domId, syllabus: desc ? { description: desc } : null });
    await dbPutTopic(topic);
    close();
    showToast('Topic created');
    onSaved && onSaved(topic);
    go(`#home/topic/${encodeURIComponent(topic.id)}`);
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
  }
</script>

<div class="modal-backdrop" class:hidden={!open} role="presentation" onclick={(e) => { if (e.currentTarget === e.target) close(); }}>
  <div class="modal create-modal" role="dialog" aria-modal="true" aria-label="New topic">
    <div class="modal-title">New topic</div>
    <div class="modal-body create-body">
      <label class="cap create-label" for="topicNameInput">Topic name</label>
      <input id="topicNameInput" type="text" bind:this={nameInput} bind:value={nameValue} placeholder="e.g. Pulling a clean shot" autocomplete="off" onkeydown={onKey} />
      {#if !domainId && liveDomains.length > 1}
        <label class="cap create-label" for="topicDomainSelect">Domain</label>
        <select id="topicDomainSelect" bind:value={pickedDomain}>
          {#each liveDomains as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
        </select>
      {/if}
      <label class="cap create-label" for="topicDescInput">What do you want to learn? <span class="create-optional">(optional)</span></label>
      <textarea id="topicDescInput" rows="3" bind:value={descValue} placeholder="A line on what this topic covers. Helps lessons build on each other." onkeydown={onKey}></textarea>
    </div>
    <div class="modal-actions">
      <button class="settings-action-btn" onclick={close}>Cancel</button>
      <button class="settings-action-btn primary" onclick={save}>Create topic</button>
    </div>
  </div>
</div>
