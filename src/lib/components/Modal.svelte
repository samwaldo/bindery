<script>
  import { modal, closeModal } from '../stores/ui.svelte.js';
  async function confirm() {
    const fn = modal.onConfirm;
    closeModal();
    if (fn) await fn();
  }
</script>

<div class="modal-backdrop" class:hidden={!modal.open} id="modalBackdrop">
  <div class="modal">
    <div class="modal-title" id="modalTitle">{modal.title}</div>
    <div class="modal-body" id="modalBody">{modal.body}</div>
    <div class="modal-actions">
      <button class="settings-action-btn" id="modalCancel" onclick={closeModal}>Cancel</button>
      <button class="settings-action-btn" class:danger={modal.danger} id="modalConfirm" onclick={confirm}>{modal.confirmText}</button>
    </div>
  </div>
</div>
