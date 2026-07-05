export const chatUi = $state({
  open: false,
  mode: 'contextual',
  threadId: null,
  requestId: 0,
});

export function openChat(mode = 'contextual') {
  chatUi.mode = mode;
  chatUi.threadId = null;
  chatUi.open = true;
  chatUi.requestId++;
}

export function openChatThread(threadId) {
  chatUi.mode = 'thread';
  chatUi.threadId = threadId || null;
  chatUi.open = true;
  chatUi.requestId++;
}

export function closeChat() {
  chatUi.open = false;
}
