<script>
  import { VOICES } from '../constants.js';

  let {
    value = $bindable('nova'),
    model = 'gpt-4o-mini-tts',
    voices = VOICES,
    label = 'Voice',
    compact = false,
    onChange,
  } = $props();

  let choices = $derived(voices.filter(v => !model || v.compat.includes(model)));

  function pick(id) {
    value = id;
    onChange && onChange(id);
  }
</script>

<div class="voice-grid-wrap" class:compact>
  <div class="cap voice-grid-label">{label}</div>
  <div class="voice-grid" role="radiogroup" aria-label={label}>
    {#each choices as v, index (v.id)}
      <button
        type="button"
        class="voice-grid-cell"
        class:selected={value === v.id}
        aria-checked={value === v.id}
        role="radio"
        onclick={() => pick(v.id)}
      >
        <span class="voice-grid-num">{String(index + 1).padStart(2, '0')}</span>
        <span class="voice-grid-copy">
          <span class="voice-grid-desc">{v.desc}</span>
          <span class="voice-grid-name">{v.label}</span>
        </span>
      </button>
    {/each}
  </div>
</div>
