<script>
  import { route, gen, go } from './lib/stores/app.svelte.js';
  import Nav from './lib/components/Nav.svelte';
  import Home from './lib/components/Home.svelte';
  import Studio from './lib/components/Studio.svelte';
  import Library from './lib/components/Library.svelte';
  import More from './lib/components/More.svelte';
  import Player from './lib/components/Player.svelte';
  import Modal from './lib/components/Modal.svelte';
  import Toasts from './lib/components/Toasts.svelte';
  import ChatPanel from './lib/components/ChatPanel.svelte';
</script>

<header>
  <div class="dot" id="statusDot" class:recording={gen.active}></div>
  <h1>Platen</h1>
  <span class="tag">text → mp3</span>
  <button type="button" class="header-gen-status" class:shown={gen.headerShown} id="headerGenStatus" title="Tap to jump to Studio" onclick={() => go('#studio')}>{gen.label}</button>
  <span class="badge">TP-16.1</span>
</header>

<Nav />

<main>
  <div class="tab-content" class:active={route.tab === 'home'} id="tab-home"><Home /></div>
  <div class="tab-content" class:active={route.tab === 'studio'} id="tab-studio"><Studio /></div>
  <div class="tab-content" class:active={route.tab === 'library'} id="tab-library"><Library /></div>
  <div class="tab-content" class:active={route.tab === 'more'} id="tab-more"><More /></div>

  <div class="footer-stamp">— Platen Magnetics · Test Press 16.1 —</div>
</main>

<Player />
<ChatPanel />
<Toasts />
<Modal />
