<script>
  import { onMount } from 'svelte';
  import {
    player, registerAudio, togglePlay, skip, seek, setRate,
    openFullscreen, closeFullscreen, onFsAnimationEnd, toggleFsSource,
    toggleSpeedMenu, closeSpeedMenus,
  } from '../stores/player.svelte.js';
  import { formatTime } from '../format.js';

  let audioEl;
  const RATES = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
  const WAVE_BARS = [18, 34, 48, 30, 62, 44, 74, 56, 38, 68, 82, 52, 28, 46, 70, 58, 40, 76, 64, 36, 54, 84, 50, 32];

  function modelShort(m) { return (m || '').replace('gpt-4o-mini-tts', '4o-mini'); }
  let upMeta = $derived(player.current ? `${player.current.voice} · ${modelShort(player.current.model)} · gen ${player.current.speed}×` : (player.streamMeta || '—'));
  let fsMeta = $derived(player.current ? `${player.current.voice} · ${modelShort(player.current.model)} · ${formatTime(player.current.durationSeconds)}` : '—');
  let fsCreated = $derived.by(() => {
    if (!player.current || !player.current.createdAt) return '';
    const d = new Date(player.current.createdAt);
    return 'Created ' + d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  });
  let rateLabel = $derived(player.rate.toFixed(2) + '×');
  let rateActive = $derived(Math.abs(player.rate - 1.0) > 0.01);
  let scrubbing = $state(false);
  let scrubValue = $state(0);
  let waveProgress = $derived(player.duration > 0 ? Math.max(0, Math.min(1, (scrubbing ? scrubValue : player.curTime) / player.duration)) : 0);

  $effect(() => {
    if (!scrubbing) scrubValue = player.curTime;
  });

  function previewScrub(e) {
    scrubbing = true;
    scrubValue = parseFloat(e.target.value) || 0;
  }
  function commitScrub(e) {
    scrubValue = parseFloat(e.target.value) || 0;
    seek(scrubValue);
    scrubbing = false;
  }

  onMount(() => {
    registerAudio(audioEl);
  });
</script>

<svelte:window
  onkeydown={(e) => { if (e.key === 'Escape' && player.fsShown) closeFullscreen(); }}
  onclick={closeSpeedMenus}
/>

<!-- UNIVERSAL PLAYER -->
<div class="universal-player" class:shown={player.shown} id="universalPlayer">
  <audio bind:this={audioEl} id="audio"></audio>
  <div class="up-row">
    <button class="up-skip-btn" id="upSkipBackBtn" title="Back 15 seconds" aria-label="Back 15 seconds" onclick={() => skip(-15)}>
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M11.99 5V1l-5 5 5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6h-2c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>
        <text x="12" y="17.5" font-family="Space Mono, monospace" font-size="8" font-weight="700" text-anchor="middle" fill="currentColor">15</text>
      </svg>
    </button>
    <button class="up-play-btn" id="upPlayBtn" onclick={togglePlay}>
      {#if player.playing}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="#0c0b09"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
      {:else}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="#0c0b09" style="margin-left:2px"><path d="M8 5v14l11-7z"/></svg>
      {/if}
    </button>
    <button class="up-skip-btn" id="upSkipForwardBtn" title="Forward 15 seconds" aria-label="Forward 15 seconds" onclick={() => skip(15)}>
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M12.01 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z"/>
        <text x="12" y="17.5" font-family="Space Mono, monospace" font-size="8" font-weight="700" text-anchor="middle" fill="currentColor">15</text>
      </svg>
    </button>
    <button type="button" class="up-info" id="upInfoArea" title="Tap to expand" onclick={() => player.current && openFullscreen()}>
      <div class="up-title" id="upTitle">{player.current ? (player.current.title || 'Untitled') : (player.streamTitle || '—')}</div>
      <div class="up-meta" id="upMeta">{upMeta}</div>
    </button>
    <div class="up-scrubber-wrap">
      <div class="waveform-shell up-waveform" style={`--wave-progress:${waveProgress * 100}%`} aria-hidden="true">
        {#each WAVE_BARS as h, i}
          <span class:played={(i + 0.5) / WAVE_BARS.length <= waveProgress} style={`--h:${h}%`}></span>
        {/each}
      </div>
      <input type="range" id="upScrubber" class="up-scrubber" min="0" max={player.duration} step="0.1" value={scrubbing ? scrubValue : player.curTime} oninput={previewScrub} onchange={commitScrub} onpointerup={commitScrub} onpointercancel={() => scrubbing = false} />
      <span class="up-time"><span id="upCurTime">{formatTime(player.curTime)}</span> / <span id="upTotalTime">{formatTime(player.duration)}</span></span>
    </div>
    <div class="up-speed-wrap">
      <button class="up-speed" class:active={rateActive} id="upSpeedBtn" title="Playback speed" aria-haspopup="menu" aria-expanded={player.openSpeedMenu === 'up'} onclick={(e) => { e.stopPropagation(); toggleSpeedMenu('up'); }}>{rateLabel}</button>
      <div class="speed-menu" class:shown={player.openSpeedMenu === 'up'} id="upSpeedMenu" role="menu">
        {#each RATES as r}
          <button data-rate={r} role="menuitem" class:active={Math.abs(r - player.rate) < 0.01} onclick={(e) => { e.stopPropagation(); setRate(r); }}>{r.toFixed(2)}×</button>
        {/each}
      </div>
    </div>
  </div>
</div>

<!-- FULLSCREEN "NOW PLAYING" -->
<div class="fullscreen-player" class:shown={player.fsShown} class:closing={player.fsClosing} id="fullscreenPlayer" onanimationend={onFsAnimationEnd}>
  <div class="fs-top">
    <button class="fs-close-btn" id="fsCloseBtn" aria-label="Close" onclick={closeFullscreen}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
    </button>
    <div class="fs-now-playing-label">Now playing</div>
    <div style="width: 36px"></div>
  </div>

  <div class="fs-content">
    <div class="fs-title" id="fsTitle">{player.current ? (player.current.title || 'Untitled') : '—'}</div>
    <div class="fs-meta" id="fsMeta">{fsMeta}</div>
    <div class="fs-created" id="fsCreated">{fsCreated}</div>

    <div class="fs-source-section" class:expanded={player.fsExpanded}>
      <button class="fs-source-toggle" id="fsSourceToggle" onclick={toggleFsSource}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>
        <span>Source text</span>
      </button>
      <div class="fs-source-text" id="fsSourceText">{player.current ? (player.current.text || '(no source text)') : ''}</div>
    </div>
  </div>

  <div class="fs-controls">
    <div class="fs-scrubber-wrap">
      <div class="waveform-shell fs-waveform" style={`--wave-progress:${waveProgress * 100}%`} aria-hidden="true">
        {#each WAVE_BARS as h, i}
          <span class:played={(i + 0.5) / WAVE_BARS.length <= waveProgress} style={`--h:${h}%`}></span>
        {/each}
      </div>
      <input type="range" id="fsScrubber" class="fs-scrubber" min="0" max={player.duration} step="0.1" value={scrubbing ? scrubValue : player.curTime} oninput={previewScrub} onchange={commitScrub} onpointerup={commitScrub} onpointercancel={() => scrubbing = false} />
      <div class="fs-time">
        <span id="fsCurTime">{formatTime(player.curTime)}</span>
        <span id="fsTotalTime">{formatTime(player.duration)}</span>
      </div>
    </div>

    <div class="fs-transport">
      <button class="fs-transport-btn" id="fsSkipBack30" title="Back 30 seconds" aria-label="Back 30 seconds" onclick={() => skip(-30)}>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.99 5V1l-5 5 5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6h-2c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/><text x="12" y="17.5" font-family="Space Mono, monospace" font-size="8" font-weight="700" text-anchor="middle" fill="currentColor">30</text></svg>
      </button>
      <button class="fs-transport-btn" id="fsSkipBack15" title="Back 15 seconds" aria-label="Back 15 seconds" onclick={() => skip(-15)}>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.99 5V1l-5 5 5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6h-2c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/><text x="12" y="17.5" font-family="Space Mono, monospace" font-size="8" font-weight="700" text-anchor="middle" fill="currentColor">15</text></svg>
      </button>
      <button class="fs-play-btn" id="fsPlayBtn" aria-label="Play/pause" onclick={togglePlay}>
        {#if player.playing}
          <svg width="28" height="28" viewBox="0 0 24 24" fill="#0c0b09"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
        {:else}
          <svg width="28" height="28" viewBox="0 0 24 24" fill="#0c0b09" style="margin-left:3px"><path d="M8 5v14l11-7z"/></svg>
        {/if}
      </button>
      <button class="fs-transport-btn" id="fsSkipFwd15" title="Forward 15 seconds" aria-label="Forward 15 seconds" onclick={() => skip(15)}>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.01 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z"/><text x="12" y="17.5" font-family="Space Mono, monospace" font-size="8" font-weight="700" text-anchor="middle" fill="currentColor">15</text></svg>
      </button>
      <button class="fs-transport-btn" id="fsSkipFwd30" title="Forward 30 seconds" aria-label="Forward 30 seconds" onclick={() => skip(30)}>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.01 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z"/><text x="12" y="17.5" font-family="Space Mono, monospace" font-size="8" font-weight="700" text-anchor="middle" fill="currentColor">30</text></svg>
      </button>
    </div>

    <div class="fs-speed-row">
      <div class="fs-speed-wrap">
        <button class="fs-speed-btn" class:active={rateActive} id="fsSpeedBtn" aria-haspopup="menu" aria-expanded={player.openSpeedMenu === 'fs'} onclick={(e) => { e.stopPropagation(); toggleSpeedMenu('fs'); }}>{rateLabel}</button>
        <div class="speed-menu speed-menu-fs" class:shown={player.openSpeedMenu === 'fs'} id="fsSpeedMenu" role="menu">
          {#each RATES as r}
            <button data-rate={r} role="menuitem" class:active={Math.abs(r - player.rate) < 0.01} onclick={(e) => { e.stopPropagation(); setRate(r); }}>{r.toFixed(2)}×</button>
          {/each}
        </div>
      </div>
    </div>
  </div>
</div>
