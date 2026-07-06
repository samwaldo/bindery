// App-level reactive state (Svelte 5 runes). Centralized + serializable so a
// later iteration can persist it (TP-15); no persistence behavior added here.

const VALID_TABS = ['home', 'studio', 'library', 'more'];

// view/route: current tab + the drilled-in surface within it.
// `view` is the surface shown inside the active tab:
//   home    → 'home' (domain launcher) | 'domain' | 'topic' | 'lesson'
//   library → 'library' (browse)       | 'topic'  | 'lesson'
// domainId/topicId/lessonId hold the id for the matching surface (null otherwise).
export const route = $state({
  tab: 'home', view: 'home',
  domainId: null, topicId: null, lessonId: null,
  morePanel: 'voices',
});

// generation status. `active` drives the recording dot (any TTS generation,
// incl. a library/lesson draft render). `headerShown` + `label` drive the header
// "Generating · 0:00" status, which only the Studio generate paths show.
// progress* drive the active Studio generation button's fill.
export const gen = $state({
  active: false, headerShown: false, label: 'Generating · 0:00',
  progressShown: false, progressIndeterminate: false, progressPct: 0,
});

function clearDrill() { route.domainId = null; route.topicId = null; route.lessonId = null; }

export function applyHash() {
  let hash = window.location.hash.replace(/^#/, '');
  if (!hash) hash = localStorage.getItem('platen_active_tab') || 'home';

  // legacy short links → More panels
  if (hash === 'voices' || hash === 'settings' || hash === 'usage') {
    clearDrill();
    route.tab = 'more';
    route.view = 'more';
    route.morePanel = hash;
    localStorage.setItem('platen_more_panel', hash);
    localStorage.setItem('platen_active_tab', 'more');
    window.scrollTo(0, 0);
    return;
  }
  const more = hash.match(/^more(?:\/(voices|settings|usage))?$/);
  if (more) {
    clearDrill();
    route.tab = 'more';
    route.view = 'more';
    route.morePanel = more[1] || localStorage.getItem('platen_more_panel') || 'voices';
    localStorage.setItem('platen_more_panel', route.morePanel);
    localStorage.setItem('platen_active_tab', 'more');
    window.scrollTo(0, 0);
    return;
  }

  // Drill-in surfaces under Home or Library:
  //   (home|library)/domain/{id} | (home|library)/topic/{id} | (home|library)/lesson/{id}
  const drill = hash.match(/^(home|library)\/(domain|topic|lesson)\/(.+)$/);
  if (drill) {
    const tab = drill[1];
    const kind = drill[2];
    const id = decodeURIComponent(drill[3]);
    clearDrill();
    // Domains live under Home; route them to the Home tab regardless of prefix.
    route.tab = kind === 'domain' ? 'home' : tab;
    route.view = kind;
    if (kind === 'domain') route.domainId = id;
    else if (kind === 'topic') route.topicId = id;
    else route.lessonId = id;
    localStorage.setItem('platen_active_tab', route.tab);
    window.scrollTo(0, 0);
    return;
  }

  // Top-level tabs
  clearDrill();
  route.tab = VALID_TABS.includes(hash) ? hash : 'home';
  route.view = route.tab === 'library' ? 'library' : route.tab === 'home' ? 'home' : route.tab;
  localStorage.setItem('platen_active_tab', route.tab);
  window.scrollTo(0, 0);
}

// Navigate by setting the hash (mirrors the single-file app's nav clicks).
export function go(hash) {
  const target = hash.startsWith('#') ? hash : '#' + hash;
  if (window.location.hash === target) { applyHash(); } // same-hash: apply directly
  else window.location.hash = target;                   // else hashchange → applyHash
}

export function initRouter() {
  window.addEventListener('hashchange', applyHash);
  applyHash();
}
