<script>
  import { route, go } from '../stores/app.svelte.js';
  const tabs = ['studio', 'library', 'voices', 'settings'];
  const labels = { studio: 'Studio', library: 'Library', voices: 'Voices', settings: 'Settings' };
</script>

<nav class="tab-nav top-only">
  {#each tabs as t}
    <button data-tab={t} class:active={route.tab === t} onclick={() => go('#' + t)}>{labels[t]}</button>
  {/each}
</nav>

<nav class="tab-bar">
  <button data-tab="studio" class:active={route.tab === 'studio'} onclick={() => go('#studio')}>
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.49 6-3.31 6-6.72h-1.7z"/></svg>
    Studio
  </button>
  <button data-tab="library" class:active={route.tab === 'library'} onclick={() => go('#library')}>
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5h2v14H3V5zm4 0h2v14H7V5zm5 0c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h6c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2h-6zm0 2h6v10h-6V7z"/></svg>
    Library
  </button>
  <button data-tab="voices" class:active={route.tab === 'voices'} onclick={() => go('#voices')}>
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 11h2v2H3v-2zm4-3h2v8H7V8zm4-3h2v14h-2V5zm4 3h2v8h-2V8zm4 3h2v2h-2v-2z"/></svg>
    Voices
  </button>
  <button data-tab="settings" class:active={route.tab === 'settings'} onclick={() => go('#settings')}>
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.43 12.98c.04-.32.07-.64.07-.98 0-.34-.03-.66-.07-.98l2.11-1.65c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.3-.61-.22l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65C14.46 2.18 14.25 2 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1c-.23-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64l2.11 1.65c-.04.32-.07.65-.07.98 0 .33.03.66.07.98l-2.11 1.65c-.19.15-.24.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1c.23.09.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.65zM12 15.5c-1.93 0-3.5-1.57-3.5-3.5s1.57-3.5 3.5-3.5 3.5 1.57 3.5 3.5-1.57 3.5-3.5 3.5z"/></svg>
    Settings
  </button>
</nav>
