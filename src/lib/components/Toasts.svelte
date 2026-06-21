<script>
  import { toasts } from '../stores/ui.svelte.js';
</script>

<div class="toast-container" id="toastContainer">
  {#each toasts as t (t.id)}
    <div class="toast" class:fading={t.fading}>
      {@html t.html}
      {#if t.action}
        <a onclick={t.action.onClick}>{t.action.label}</a>
      {/if}
    </div>
  {/each}
</div>
