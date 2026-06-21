<script>
  import { toasts } from '../stores/ui.svelte.js';
</script>

<div class="toast-container" id="toastContainer">
  {#each toasts as t (t.id)}
    <div class="toast" class:fading={t.fading}>
      {t.message}
      {#if t.action}
        <button type="button" class="toast-action" onclick={t.action.onClick}>{t.action.label}</button>
      {/if}
    </div>
  {/each}
</div>
