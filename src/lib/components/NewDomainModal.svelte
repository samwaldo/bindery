<script>
  import { go } from '../stores/app.svelte.js';
  import { dbPutDomain, makeDomain } from '../db.js';
  import { showToast } from '../stores/ui.svelte.js';

  // Low-friction domain creation/edit. Per the design direction this is a SEED,
  // not a brief: a name is enough; the casual "what are you getting into?" line is
  // optional and the domain's memory grows from use. Pass `domain` to edit.
  let { open = false, domain = null, onClose, onSaved } = $props();

  let nameValue = $state('');
  let seedValue = $state('');
  let nameInput;

  $effect(() => {
    if (open) {
      nameValue = domain ? (domain.name || '') : '';
      seedValue = domain ? (domain.seedPrompt || '') : '';
      setTimeout(() => nameInput && nameInput.focus(), 30);
    }
  });

  function close() { onClose && onClose(); }
  async function save() {
    const name = nameValue.trim();
    if (!name) { nameInput && nameInput.focus(); return; }
    const seed = seedValue.trim();
    const isEdit = !!domain;
    const rec = isEdit
      ? { ...domain, name, seedPrompt: seed, purposeText: seed || domain.purposeText || '' }
      : makeDomain({ name, seedPrompt: seed });
    const id = await dbPutDomain(rec);
    close();
    showToast(isEdit ? 'Domain updated' : 'Domain created');
    onSaved && onSaved(id);
    if (!isEdit) go(`#home/domain/${encodeURIComponent(id)}`);
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
  }
</script>

<div class="modal-backdrop" class:hidden={!open} role="presentation" onclick={(e) => { if (e.currentTarget === e.target) close(); }}>
  <div class="modal create-modal" role="dialog" aria-modal="true" aria-label={domain ? 'Edit domain' : 'New domain'}>
    <div class="modal-title">{domain ? 'Edit domain' : 'New domain'}</div>
    <div class="modal-body create-body">
      <label class="cap create-label" for="domainNameInput">Name</label>
      <input id="domainNameInput" type="text" bind:this={nameInput} bind:value={nameValue} placeholder="e.g. Espresso · Korean · Systems design" autocomplete="off" onkeydown={onKey} />
      <label class="cap create-label" for="domainSeedInput">What are you getting into? <span class="create-optional">(optional)</span></label>
      <textarea id="domainSeedInput" rows="3" bind:value={seedValue} placeholder="A throwaway line is fine — the domain learns as you use it." onkeydown={onKey}></textarea>
      <div class="create-hint">Just a seed, not a spec. A name on its own is plenty.</div>
    </div>
    <div class="modal-actions">
      <button class="settings-action-btn" onclick={close}>Cancel</button>
      <button class="settings-action-btn primary" onclick={save}>{domain ? 'Save' : 'Create domain'}</button>
    </div>
  </div>
</div>
