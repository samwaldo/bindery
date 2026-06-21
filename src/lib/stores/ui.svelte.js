// Shared UI state: transient toasts + the confirm modal. Mirrors the
// single-file showToast()/showModal() behavior.

let _seq = 0;
export const toasts = $state([]); // { id, message, action, fading }

export function showToast(message, opts = {}) {
  const id = ++_seq;
  toasts.push({ id, message: String(message), action: opts.action || null, fading: false });
  setTimeout(() => {
    const i = toasts.findIndex(t => t.id === id);
    if (i >= 0) toasts[i].fading = true;
    setTimeout(() => {
      const j = toasts.findIndex(t => t.id === id);
      if (j >= 0) toasts.splice(j, 1);
    }, 300);
  }, opts.duration || 4000);
}

export const modal = $state({ open: false, title: '', body: '', confirmText: 'Confirm', danger: true, onConfirm: null });

export function showModal({ title, body, confirmText = 'Confirm', danger = true, onConfirm }) {
  modal.title = title;
  modal.body = body;
  modal.confirmText = confirmText;
  modal.danger = danger;
  modal.onConfirm = onConfirm || null;
  modal.open = true;
}
export function closeModal() {
  modal.open = false;
  modal.onConfirm = null;
}
