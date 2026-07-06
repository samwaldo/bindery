<script>
  import { route, go } from '../stores/app.svelte.js';
  import Voices from './Voices.svelte';
  import Settings from './Settings.svelte';
  import ApiUsage from './ApiUsage.svelte';

  function setPanel(panel) {
    route.morePanel = panel;
    localStorage.setItem('platen_more_panel', panel);
    go(`#more/${panel}`);
  }
</script>

<div class="more-shell">
  <div class="more-header">
    <div>
      <div class="cap">More</div>
      <h2>{route.morePanel === 'usage' ? 'API usage' : 'Voices and settings'}</h2>
    </div>
    <div class="more-switch" role="group" aria-label="More sections">
      <button type="button" class:active={route.morePanel === 'voices'} onclick={() => setPanel('voices')}>Voices</button>
      <button type="button" class:active={route.morePanel === 'settings'} onclick={() => setPanel('settings')}>Settings</button>
      <button type="button" class:active={route.morePanel === 'usage'} onclick={() => setPanel('usage')}>API Usage</button>
    </div>
  </div>

  <div class="more-panel" class:active={route.morePanel === 'voices'} id="moreVoicesPanel">
    <Voices />
  </div>
  <div class="more-panel" class:active={route.morePanel === 'settings'} id="moreSettingsPanel">
    <Settings />
  </div>
  <div class="more-panel" class:active={route.morePanel === 'usage'} id="moreUsagePanel">
    <ApiUsage />
  </div>
</div>
