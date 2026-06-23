// App-level reactive state (Svelte 5 runes). Centralized + serializable so a
// later iteration can persist it (TP-15); no persistence behavior added here.

const VALID_TABS = ['home', 'studio', 'library', 'more'];
const MORE_PANELS = ['voices', 'settings'];

// view/route: current tab + drilled-in ids (null when not in that scope)
export const route = $state({ tab: 'home', topicId: null, domainId: null, morePanel: 'voices' });

// generation status. `active` drives the recording dot (any TTS generation,
// incl. a library draft render). `headerShown` + `label` drive the header
// "Generating · 0:00" status, which only the Studio generate paths show.
// progress* drive the Studio progress bar.
export const gen = $state({
  active: false, headerShown: false, label: 'Generating · 0:00',
  progressShown: false, progressIndeterminate: false, progressPct: 0,
});

export function applyHash() {
  let hash = window.location.hash.replace(/^#/, '');
  if (!hash) hash = localStorage.getItem('platen_active_tab') || 'home';

  if (hash === 'voices' || hash === 'settings') {
    route.topicId = null;
    route.domainId = null;
    route.tab = 'more';
    route.morePanel = hash;
    localStorage.setItem('platen_more_panel', hash);
    localStorage.setItem('platen_active_tab', 'more');
    window.scrollTo(0, 0);
    return;
  }
  const more = hash.match(/^more(?:\/(voices|settings))?$/);
  if (more) {
    route.topicId = null;
    route.domainId = null;
    route.tab = 'more';
    route.morePanel = more[1] || localStorage.getItem('platen_more_panel') || 'voices';
    localStorage.setItem('platen_more_panel', route.morePanel);
    localStorage.setItem('platen_active_tab', 'more');
    window.scrollTo(0, 0);
    return;
  }
  // topic drill-in route, e.g. #library/topic/{id}
  const m = hash.match(/^library\/topic\/(.+)$/);
  if (m) {
    route.topicId = decodeURIComponent(m[1]);
    route.domainId = null;
    route.tab = 'library';
    localStorage.setItem('platen_active_tab', 'library');
    window.scrollTo(0, 0);
    return;
  }
  const d = hash.match(/^library\/domain\/(.+)$/);
  if (d) {
    route.topicId = null;
    route.domainId = decodeURIComponent(d[1]);
    route.tab = 'library';
    localStorage.setItem('platen_active_tab', 'library');
    window.scrollTo(0, 0);
    return;
  }
  route.topicId = null;
  route.domainId = null;
  route.tab = VALID_TABS.includes(hash) ? hash : 'home';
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
