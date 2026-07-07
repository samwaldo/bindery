<script>
  import { go } from '../stores/app.svelte.js';
  import { player, loadItemIntoPlayer } from '../stores/player.svelte.js';
  import { dbUpdateItem } from '../db.js';
  import { formatTime } from '../format.js';

  // Compact lesson row shared by Topic view and Library. Clicking the body opens
  // the Lesson detail at `lessonHref`; published rows get an inline play toggle.
  let {
    item, lessonHref, showPosition = false, filingLabel = '', filingPlate = 'yellow',
  } = $props();

  function modelShort(m) { return (m || '').replace('gpt-4o-mini-tts', '4o-mini'); }
  function wordCount(t) { return (t || '').trim().split(/\s+/).filter(Boolean).length; }
  function posLabel(l) { return l.position != null ? String(l.position).padStart(2, '0') : '··'; }

  let isDraft = $derived(item.status !== 'published');
  let isLooseLeaf = $derived(item.topicId == null && item.domainId == null);
  let isCur = $derived(player.current && player.current.id === item.id);
  let isPlayingThis = $derived(player.playing && isCur);

  function open() { go(lessonHref); }
  function onKey(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }
  function playItem(e) {
    e.stopPropagation();
    const el = player.audioEl;
    if (isCur && player.playing) el.pause();
    else if (isCur) el.play();
    else { loadItemIntoPlayer(item); el.play().catch(() => {}); }
  }
  async function toggleStar(e) {
    e.stopPropagation();
    item.starred = !item.starred;
    await dbUpdateItem(item);
    player.lessonsBump++;
  }
</script>

<div class="lesson-row" class:playing-this={isCur} class:is-unfiled={isLooseLeaf}>
  {#if showPosition}<div class="lesson-row-pos">{posLabel(item)}</div>{/if}
  {#if isDraft}
    <button class="lesson-row-btn draft" title="Open to render audio" aria-label="Draft — open to render" onclick={(e) => { e.stopPropagation(); open(); }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0l2.4 7.6L22 10l-7.6 2.4L12 20l-2.4-7.6L2 10l7.6-2.4L12 0z"/></svg>
    </button>
  {:else}
    <button class="lesson-row-btn play" class:playing={isPlayingThis} title={isPlayingThis ? 'Pause' : 'Play'} aria-label={isPlayingThis ? 'Pause' : 'Play'} onclick={playItem}>
      {#if isPlayingThis}<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h4v12H6zm8 0h4v12h-4z"/></svg>{:else}<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="margin-left:1px"><path d="M8 5v14l11-7z"/></svg>{/if}
    </button>
  {/if}
  <div class="lesson-row-body" role="button" tabindex="0" onclick={open} onkeydown={onKey}>
    <div class="lesson-row-title">
      {item.title || 'Untitled'}
      {#if isDraft}<span class="draft-badge">Draft</span>{:else if item.audioIsStale}<span class="draft-badge">stale</span>{/if}
    </div>
    <div class="lesson-row-meta">
      {#if filingLabel}
        <span class={`lesson-row-filing zone-${filingPlate}`}>{filingLabel}</span><span class="sep">·</span>
      {/if}
      {#if isDraft}
        <span>~{wordCount(item.text)} words</span><span class="sep">·</span><span>not yet rendered</span>
      {:else}
        <span class="played-indicator" class:played={item.lastPlayedAt}></span>
        <span>{formatTime(item.durationSeconds)}</span><span class="sep">·</span>
        <span>{item.voice}</span><span class="sep">·</span><span>{new Date(item.createdAt).toLocaleDateString()}</span>
      {/if}
    </div>
  </div>
  <button class="lesson-row-star" class:starred={item.starred} title="Toggle favorite" aria-label="Toggle favorite" onclick={toggleStar}>★</button>
  <button class="lesson-row-open" title="Open lesson" aria-label="Open lesson" onclick={(e) => { e.stopPropagation(); open(); }}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>
  </button>
</div>
