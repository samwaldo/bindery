<script>
  import { dbGetAll } from '../db.js';
  import { AUTHORING_MODELS } from '../constants.js';
  import { route } from '../stores/app.svelte.js';

  let rows = $state([]);
  let loaded = $state(false);

  let total = $derived(rows.reduce((sum, row) => sum + (Number(row.estimatedCost) || 0), 0));
  let textTotal = $derived(rows
    .filter(row => row.operation !== 'lesson_audio')
    .reduce((sum, row) => sum + (Number(row.estimatedCost) || 0), 0));
  let audioTotal = $derived(rows
    .filter(row => row.operation === 'lesson_audio')
    .reduce((sum, row) => sum + (Number(row.estimatedCost) || 0), 0));
  let searchCount = $derived(rows.reduce((sum, row) => sum + (Number(row.webSearchRequests) || 0), 0));
  let recent = $derived([...rows]
    .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
    .slice(0, 12));

  $effect(() => {
    if (route.tab === 'more' && route.morePanel === 'usage') refresh();
  });

  async function refresh() {
    rows = await dbGetAll('costLog');
    loaded = true;
  }

  function money(value) {
    if (!value) return '$0.00';
    if (value < 0.01) return `<$0.01`;
    return `$${value.toFixed(2)}`;
  }

  function callLabel(operation) {
    return {
      syllabus: 'Syllabus',
      lesson_text: 'Lesson script',
      lesson_audio: 'Audio',
      chat: 'Chat',
      title: 'Title',
      lesson_summary: 'Lesson summary',
      summary_thread: 'Thread summary',
      summary_topic: 'Topic summary',
      summary_domain: 'Domain summary',
    }[operation] || operation || 'API call';
  }

  function shortDate(timestamp) {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleString([], {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    });
  }
</script>

<section class="usage-summary settings-section">
  <div class="usage-section-head">
    <div>
      <div class="cap">Local estimate</div>
      <h3>API call costs</h3>
    </div>
    <button type="button" class="text-link" onclick={refresh}>Refresh</button>
  </div>
  <div class="usage-totals">
    <div><strong>{money(total)}</strong><span>Total</span></div>
    <div><strong>{money(textTotal)}</strong><span>Text + research</span></div>
    <div><strong>{money(audioTotal)}</strong><span>Audio</span></div>
    <div><strong>{searchCount}</strong><span>Web searches</span></div>
  </div>
  <p class="hint">
    Bindery estimates these amounts from usage reported by each API. They are useful for auditing this
    browser, but your provider dashboard remains the final invoice.
  </p>
</section>

<section class="usage-model-guide settings-section">
  <div class="cap">Model guide</div>
  <h3>Choose the engine for the job</h3>
  <div class="usage-model-grid">
    {#each AUTHORING_MODELS as model (model.id)}
      <div class="usage-model-card">
        <div class="usage-model-title">
          <strong>{model.label}</strong>
          <span>{model.provider === 'anthropic' ? 'Anthropic' : 'OpenAI'}</span>
        </div>
        <div class="usage-model-price">{model.costRange}</div>
        <p>{model.desc}</p>
      </div>
    {/each}
  </div>
  <div class="usage-notes">
    <p><strong>Script estimates:</strong> ranges assume roughly five minutes of finished spoken text. Longer context, revisions, and unusually long responses cost more.</p>
    <p><strong>Web research:</strong> when enabled, the model searches only when useful. Search calls and the extra material they read can add a few cents and some time.</p>
    <p><strong>Audio is separate:</strong> rendering five minutes is roughly $0.08 with Standard or GPT-4o mini TTS, or $0.15 with HD.</p>
  </div>
</section>

<section class="usage-history settings-section">
  <div class="cap">Recent calls</div>
  <h3>This browser</h3>
  {#if !loaded}
    <p class="hint">Loading usage…</p>
  {:else if !recent.length}
    <p class="hint">No API calls have been recorded here yet.</p>
  {:else}
    <div class="usage-call-list">
      {#each recent as row (row.id)}
        <div class="usage-call-row">
          <div>
            <strong>{callLabel(row.operation)}</strong>
            <span>{row.model || row.provider}</span>
          </div>
          <div>
            <strong>{money(Number(row.estimatedCost) || 0)}</strong>
            <span>{shortDate(row.timestamp)}{row.webSearchRequests ? ` · ${row.webSearchRequests} search${row.webSearchRequests === 1 ? '' : 'es'}` : ''}</span>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</section>
