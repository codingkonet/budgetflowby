/**
 * AI Chat — UI layer for the AIAgent.
 * Renders the floating chat panel, handles input, and displays
 * messages with lightweight markdown formatting.
 */
const AIChat = (() => {
  const STORAGE_KEY = 'bm_ai_chat_v1';
  let isOpen = false;
  let messages = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-50))); }
    catch {}
  }

  // ─── Lightweight markdown: **bold**, *italic*, `code`, lists, line breaks ───
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function renderMarkdown(text) {
    let html = escapeHtml(text);
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, '<em>$1</em>');
    html = html.replace(/`([^`]+?)`/g, '<code>$1</code>');
    html = html.replace(/\n/g, '<br>');
    return html;
  }

  function formatTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // ─── Rendering ───
  function render() {
    const box = document.getElementById('ai-chat-messages');
    if (!box) return;

    if (messages.length === 0) {
      box.innerHTML = `
        <div class="ai-welcome">
          <div class="ai-welcome-emoji">🤖</div>
          <div class="ai-welcome-title">Hi! I'm your financial assistant.</div>
          <div class="ai-welcome-sub">Ask me anything about your spending, or tap a suggestion below.</div>
        </div>`;
    } else {
      box.innerHTML = messages.map(m => `
        <div class="ai-msg ai-msg-${m.role}">
          <div class="ai-msg-bubble">${renderMarkdown(m.text)}</div>
          <div class="ai-msg-time">${formatTime(m.ts)}</div>
        </div>`).join('');
    }
    box.scrollTop = box.scrollHeight;

    renderSuggestions();
  }

  function renderSuggestions() {
    const wrap = document.getElementById('ai-chat-suggestions');
    if (!wrap) return;
    const suggestions = AIAgent.getSuggestions();
    if (messages.length > 2) {
      wrap.innerHTML = '';
      return;
    }
    wrap.innerHTML = suggestions.map(s =>
      `<button class="ai-suggestion" onclick="AIChat.send(${JSON.stringify(s).replace(/"/g, '&quot;')})">${s}</button>`
    ).join('');
  }

  function addMessage(role, text) {
    messages.push({ role, text, ts: Date.now() });
    persist();
    render();
  }

  async function send(text) {
    if (!text || !text.trim()) return;
    addMessage('user', text);

    // Typing indicator
    const box = document.getElementById('ai-chat-messages');
    if (box) {
      const typing = document.createElement('div');
      typing.id = 'ai-typing';
      typing.className = 'ai-msg ai-msg-assistant';
      typing.innerHTML = `<div class="ai-msg-bubble ai-typing-bubble"><span></span><span></span><span></span></div>`;
      box.appendChild(typing);
      box.scrollTop = box.scrollHeight;
    }

    // Simulate brief "thinking" so the UX feels natural
    await new Promise(r => setTimeout(r, 350));
    const typingEl = document.getElementById('ai-typing');
    if (typingEl) typingEl.remove();

    const response = AIAgent.ask(text);
    addMessage('assistant', response.text);

    // Refresh app view if the agent performed a side-effect
    if (response.action && response.action.type === 'txn-added') {
      if (typeof App !== 'undefined' && App.refresh) App.refresh();
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    const input = document.getElementById('ai-chat-input');
    if (!input) return false;
    const v = input.value;
    input.value = '';
    send(v);
    return false;
  }

  function open() {
    const panel = document.getElementById('ai-chat-panel');
    const fab = document.getElementById('ai-fab');
    if (!panel) return;
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    if (fab) fab.classList.add('hidden');
    isOpen = true;
    render();
    setTimeout(() => {
      const input = document.getElementById('ai-chat-input');
      if (input) input.focus();
    }, 150);
  }

  function close() {
    const panel = document.getElementById('ai-chat-panel');
    const fab = document.getElementById('ai-fab');
    if (!panel) return;
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    if (fab) fab.classList.remove('hidden');
    isOpen = false;
  }

  function toggle() { isOpen ? close() : open(); }

  function clear() {
    messages = [];
    persist();
    render();
  }

  function init() {
    render();
  }

  return { init, open, close, toggle, send, onSubmit, clear };
})();
