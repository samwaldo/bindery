// App-level reactive state (Svelte 5 runes). Centralized + serializable so a
// later iteration can persist it (TP-15); no persistence behavior added here.

const VALID_TABS = ['studio', 'library', 'voices', 'settings'];

// view/route: current tab + drilled-in topic id (null when not in a topic)
export const route = $state({ tab: 'studio', topicId: null });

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
  if (!hash) hash = localStorage.getItem('platen_active_tab') || 'studio';
  // topic drill-in route, e.g. #library/topic/{id}
  const m = hash.match(/^library\/topic\/(.+)$/);
  if (m) {
    route.topicId = decodeURIComponent(m[1]);
    route.tab = 'library';
    localStorage.setItem('platen_active_tab', 'library');
    window.scrollTo(0, 0);
    return;
  }
  route.topicId = null;
  route.tab = VALID_TABS.includes(hash) ? hash : 'studio';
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
