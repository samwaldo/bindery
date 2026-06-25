<script>
  import { route, go } from '../stores/app.svelte.js';
  import { chatUi, openChat, closeChat } from '../stores/chat.svelte.js';
  import { studio } from '../stores/studio.svelte.js';
  import { dbGetTopic, dbGetDomain, dbGetItem, dbGetOne, normalizeDomainPlate } from '../db.js';
  import {
    getRecentThreadForAttachment, getMessagesForThread, sendChatMessage, topicAttachment, listThreadsForAttachment, promoteMessageToLesson,
  } from '../chat.js';
  import { getAnthropicKey } from '../keys.js';
  import { showToast } from '../stores/ui.svelte.js';

  let topic = $state(null);
  let domain = $state(null);
  let activeThread = $state(null);
  let contextThreads = $state([]);
  let messages = $state([]);
  let draft = $state('');
  let sending = $state(false);
  let err = $state('');
  let loading = $state(false);
  let promotingId = $state(null);
  let loadTicket = 0;

  let zoneClass = $derived(domain ? `zone-${normalizeDomainPlate(domain.plate)}` : 'zone-yellow');
  let contextLabel = $derived(topic ? topic.name : 'Clean context');
  let panelTitle = $derived(topic ? `Ask about ${topic.name}` : 'Ask anything');
  let panelKicker = $derived(topic ? (domain ? `Topic · ${domain.name}` : 'Topic') : 'One-off thread');
  let placeholder = $derived(topic ? 'Ask a question inside this topic...' : 'Ask a clean-context question...');

  async function readRouteContext(mode) {
    if (mode === 'oneoff') return { topic: null, domain: null };
    if (route.view === 'topic' && route.topicId) {
      const t = await dbGetTopic(route.topicId);
      const d = t?.domainId ? await dbGetDomain(t.domainId) : null;
      return { topic: t, domain: d };
    }
    if (route.view === 'lesson' && route.lessonId) {
      const item = await dbGetItem(route.lessonId);
      const t = item?.topicId ? await dbGetTopic(item.topicId) : null;
      const d = item?.domainId ? await dbGetDomain(item.domainId) : (t?.domainId ? await dbGetDomain(t.domainId) : null);
      return { topic: t, domain: d };
    }
    return { topic: null, domain: null };
  }

  async function reload() {
    const ticket = ++loadTicket;
    loading = true;
    err = '';
    try {
      if (chatUi.mode === 'thread' && chatUi.threadId) {
        const thread = await dbGetOne('threads', chatUi.threadId);
        if (ticket !== loadTicket) return;
        activeThread = thread;
        if (!thread) {
          topic = null;
          domain = null;
          contextThreads = [];
          messages = [];
          err = 'Conversation not found.';
          return;
        }
        if (thread.attachedTo?.type === 'topic') {
          topic = await dbGetTopic(thread.attachedTo.id);
          domain = topic?.domainId ? await dbGetDomain(topic.domainId) : null;
        } else {
          topic = null;
          domain = null;
        }
        const attachedTo = topic ? topicAttachment(topic.id) : null;
        contextThreads = await listThreadsForAttachment(attachedTo);
        messages = await getMessagesForThread(thread.id);
        return;
      }
      const ctx = await readRouteContext(chatUi.mode);
      if (ticket !== loadTicket) return;
      topic = ctx.topic;
      domain = ctx.domain;
      const attachedTo = topic ? topicAttachment(topic.id) : null;
      contextThreads = await listThreadsForAttachment(attachedTo);
      activeThread = contextThreads[0] || await getRecentThreadForAttachment(attachedTo);
      messages = activeThread ? await getMessagesForThread(activeThread.id) : [];
    } catch (e) {
      err = e.message || 'Could not load chat.';
    } finally {
      if (ticket === loadTicket) loading = false;
    }
  }

  $effect(() => {
    chatUi.requestId; chatUi.open; chatUi.mode; chatUi.threadId; route.view; route.topicId; route.lessonId;
    if (chatUi.open) reload();
  });

  async function chooseThread(thread) {
    activeThread = thread;
    messages = await getMessagesForThread(thread.id);
    err = '';
  }

  function startNewThread() {
    activeThread = null;
    messages = [];
    draft = '';
    err = '';
  }

  function openSettings() {
    closeChat();
    go('#more/settings');
  }

  function errorMessage(e) {
    const msg = e?.message || String(e);
    if (msg === 'NO_ANTHROPIC_KEY') return 'No Anthropic API key set.';
    if (msg.includes('Failed to fetch') || msg.includes('Load failed')) return 'Network error reaching Claude. Check your connection and try again.';
    return msg;
  }

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    if (!getAnthropicKey()) {
      err = 'No Anthropic API key set.';
      return;
    }
    sending = true;
    err = '';
    draft = '';
    const optimisticUser = { id: `pending-${Date.now()}`, role: 'user', content: text, createdAt: new Date().toISOString() };
    messages = [...messages, optimisticUser];
    try {
      const result = await sendChatMessage({
        threadId: activeThread?.id || null,
        topicId: topic?.id || null,
        domainId: domain?.id || null,
        content: text,
      });
      activeThread = result.thread;
      const attachedTo = topic ? topicAttachment(topic.id) : null;
      contextThreads = await listThreadsForAttachment(attachedTo);
      messages = await getMessagesForThread(result.thread.id);
    } catch (e) {
      err = errorMessage(e);
      messages = messages.filter(m => m.id !== optimisticUser.id);
      draft = text;
    } finally {
      sending = false;
    }
  }

  function sendToStudio(message) {
    const text = (message?.content || '').trim();
    if (!text) return;
    studio.text = text;
    studio.title = activeThread?.name || (topic ? `${topic.name} chat` : 'Chat reply');
    studio.pendingSaveToTopic = topic?.id || null;
    closeChat();
    go('#studio');
    showToast(topic ? `Loaded into Studio · Save to ${topic.name}` : 'Loaded into Studio');
  }

  async function promote(message) {
    if (!message?.id || promotingId) return;
    promotingId = message.id;
    err = '';
    try {
      const { lesson } = await promoteMessageToLesson({ messageId: message.id });
      messages = activeThread ? await getMessagesForThread(activeThread.id) : messages;
      showToast('Promoted to draft lesson', {
        action: { label: 'View', onClick: () => go(`#home/lesson/${encodeURIComponent(lesson.id)}`) },
      });
    } catch (e) {
      err = errorMessage(e);
    } finally {
      promotingId = null;
    }
  }

  function jumpToLesson(id) {
    if (!id) return;
    closeChat();
    go(`#home/lesson/${encodeURIComponent(id)}`);
  }
</script>

<button
  type="button"
  class="chat-edge-handle"
  class:open={chatUi.open}
  aria-label={chatUi.open ? 'Close chat' : `Open chat for ${contextLabel}`}
  onclick={() => chatUi.open ? closeChat() : openChat('contextual')}
>
  <span>Chat</span>
</button>

<aside class={`chat-panel ${zoneClass}`} class:open={chatUi.open} aria-hidden={!chatUi.open}>
  <div class="chat-panel-head press-sheet">
    <div>
      <div class="cap">{panelKicker}</div>
      <h2 class="bleed-title" data-title={panelTitle}>{panelTitle}</h2>
    </div>
    <button type="button" class="surface-icon-btn" aria-label="Close chat" onclick={closeChat}>×</button>
  </div>

  <div class="chat-thread-strip" aria-label="Recent threads">
    {#if contextThreads.length > 0}
      {#each contextThreads.slice(0, 4) as thread (thread.id)}
        <button type="button" class:active={activeThread?.id === thread.id} onclick={() => chooseThread(thread)}>
          {thread.name || 'Conversation'}
        </button>
      {/each}
    {/if}
    <button type="button" class="new-thread" onclick={startNewThread}>+ New</button>
  </div>

  <div class="chat-body">
    {#if loading}
      <div class="chat-empty">Loading conversation...</div>
    {:else if messages.length === 0}
      <div class="chat-empty">
        <strong>{topic ? 'Start with this topic in view.' : 'Start from a clean slate.'}</strong>
        <span>{topic ? 'Replies will use topic, domain, thread, and recent-message context.' : 'This one-off thread has no topic or domain memory attached.'}</span>
      </div>
    {:else}
      {#each messages as message (message.id)}
        <div class={`chat-message ${message.role === 'assistant' ? 'assistant' : 'user'}`}>
          <div class="chat-message-role">{message.role === 'assistant' ? 'Assistant' : 'You'}</div>
          <div class="chat-message-text">{message.content}</div>
          {#if message.role === 'assistant'}
            <div class="chat-message-actions">
              {#if message.generatedLessonId}
                <button type="button" class="primary" onclick={() => jumpToLesson(message.generatedLessonId)}>→ lesson</button>
              {:else}
                <button type="button" class="primary" disabled={promotingId === message.id} onclick={() => promote(message)}>
                  {promotingId === message.id ? 'Promoting...' : 'Promote'}
                </button>
                <button type="button" onclick={() => sendToStudio(message)}>Send to Studio</button>
              {/if}
            </div>
          {/if}
        </div>
      {/each}
    {/if}
  </div>

  {#if err}
    <div class="chat-error">
      <span>{err}</span>
      {#if err === 'No Anthropic API key set.'}
        <button type="button" class="text-link" onclick={openSettings}>Add one in Settings</button>
      {/if}
    </div>
  {/if}

  <div class="chat-composer">
    <textarea
      rows="3"
      bind:value={draft}
      placeholder={placeholder}
      disabled={sending}
      onkeydown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          send();
        }
      }}
    ></textarea>
    <button type="button" class="gen-btn primary" disabled={sending || !draft.trim()} onclick={send}>
      {sending ? 'Sending...' : 'Send'}
    </button>
  </div>
</aside>
