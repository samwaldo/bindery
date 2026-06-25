export const chatUi = $state({
  open: false,
  mode: 'contextual',
  requestId: 0,
});

export function openChat(mode = 'contextual') {
  chatUi.mode = mode;
  chatUi.open = true;
  chatUi.requestId++;
}

export function closeChat() {
  chatUi.open = false;
}
