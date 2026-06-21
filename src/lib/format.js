// Pure UI helpers, ported verbatim from platen-tp13_1.html.

export function formatTime(s) {
  if (!s || isNaN(s) || !isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}
export function formatElapsed(seconds) {
  if (seconds < 60) return `0:${Math.floor(seconds).toString().padStart(2, '0')}`;
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
}
export function formatCost(dollars) {
  if (!dollars || dollars <= 0) return '—';
  if (dollars < 0.001) return '< $0.001';
  if (dollars < 0.01) return `$${dollars.toFixed(4)}`;
  if (dollars < 1) return `$${dollars.toFixed(3)}`;
  return `$${dollars.toFixed(2)}`;
}
export function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}
export function escapeHtml(s) {
  return (s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
// log-scale mapping for the speed slider (0.25x–4.0x); 1.0 at midpoint (0.5)
export function speedToPos(speed) { return Math.log(speed / 0.25) / Math.log(16); }
export function posToSpeed(pos) { return Math.round((0.25 * Math.pow(16, pos)) / 0.05) * 0.05; }

// estimate label (Listening) — distinct from formatTime (player clock)
export function formatDuration(seconds) {
  if (!seconds || seconds < 0) return '—';
  if (seconds < 1) return '< 1 sec';
  if (seconds < 60) return `~${Math.round(seconds)} sec`;
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    if (s === 0) return `~${m} min`;
    if (s === 60) return `~${m + 1} min`;
    return `~${m}m ${s}s`;
  }
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return `~${h}h ${m}m`;
}
export function slugify(text, maxLen = 50) {
  if (!text) return '';
  let slug = text.toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (slug.length > maxLen) {
    slug = slug.slice(0, maxLen);
    const lastDash = slug.lastIndexOf('-');
    if (lastDash > maxLen / 2) slug = slug.slice(0, lastDash);
  }
  return slug;
}

export function extractTitle(text) {
  if (!text || !text.trim()) return '';
  text = text.trim();
  const labelStrip = text.match(/^(?:title|subject)[:\-]\s*(.+?)(?:\n|$)/i);
  if (labelStrip) text = labelStrip[1].trim();
  const mdMatch = text.match(/^#+\s+(.+?)(?:\n|$)/);
  if (mdMatch) text = mdMatch[1].trim();
  const firstSentence = text.match(/^[^.!?\n]+/);
  let title = firstSentence ? firstSentence[0].trim() : text.slice(0, 80).trim();
  if (title.length > 70) {
    const splitMatch = title.match(/^(.+?)\s*[—–:]\s*(.+)$/);
    if (splitMatch) {
      const left = splitMatch[1].trim();
      const right = splitMatch[2].trim();
      if (right.length >= 12 && right.length <= 70) title = right;
      else if (left.length >= 12 && left.length <= 70) title = left;
    }
  }
  if (title.length > 80) {
    const truncated = title.slice(0, 80);
    const lastSpace = truncated.lastIndexOf(' ');
    title = lastSpace > 40 ? truncated.slice(0, lastSpace) : truncated;
  }
  return title;
}

// Filesystem-safe filename fragment (verbatim from source).
export function sanitizeForFilesystem(s) {
  return (s || '').replace(/[\/\\:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
}
