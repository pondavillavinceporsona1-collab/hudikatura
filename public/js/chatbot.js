// public/js/chatbot.js
// Hudi — AI HR Assistant floating chatbot widget

(function() {
  // ── Inject the chatbot HTML ──────────────────────────────────────────────
  const chatHTML = `
    <div id="hudi-chat" class="hudi-chat">
      <button id="hudi-toggle" class="hudi-toggle" title="AI HR Assistant">
        <svg class="hudi-icon-open" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg>
        <svg class="hudi-icon-close" style="display:none" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        <span class="hudi-pulse"></span>
      </button>
      <div id="hudi-panel" class="hudi-panel">
        <div class="hudi-header">
          <div class="hudi-header-info">
            <div class="hudi-avatar">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg>
            </div>
            <div>
              <div class="hudi-name">Hudi</div>
              <div class="hudi-status">AI HR Assistant</div>
            </div>
          </div>
          <button class="hudi-clear" title="Clear chat" onclick="hudiClearChat()">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
          </button>
        </div>
        <div id="hudi-messages" class="hudi-messages">
          <div class="hudi-msg hudi-bot">
            <div class="hudi-msg-avatar">H</div>
            <div class="hudi-msg-bubble">
              Hi! I'm <strong>Hudi</strong>, your AI HR Assistant. 👋<br><br>
              I can help you with questions about employees, attendance, payroll, performance, and HR cases. Try asking me something!
            </div>
          </div>
        </div>
        <div class="hudi-suggestions" id="hudi-suggestions">
          <button onclick="hudiAsk(this.textContent)">How many employees do we have?</button>
          <button onclick="hudiAsk(this.textContent)">Who was absent this month?</button>
          <button onclick="hudiAsk(this.textContent)">Show me recent HR cases</button>
        </div>
        <form id="hudi-form" class="hudi-input-area" onsubmit="hudiSend(event)">
          <input id="hudi-input" type="text" placeholder="Ask me anything about HR…" autocomplete="off"/>
          <button type="submit" id="hudi-send-btn" title="Send">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
          </button>
        </form>
      </div>
    </div>
  `;

  // ── Inject the CSS ───────────────────────────────────────────────────────
  const chatCSS = `
    .hudi-chat { position: fixed; bottom: 1.25rem; right: 1.25rem; z-index: 9999; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }

    .hudi-toggle {
      width: 52px; height: 52px; border-radius: 50%; border: none;
      background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
      color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 15px rgba(99,102,241,0.4);
      transition: all 0.2s ease; position: relative;
    }
    .hudi-toggle:hover { transform: scale(1.08); box-shadow: 0 6px 20px rgba(99,102,241,0.5); }
    .hudi-toggle:active { transform: scale(0.95); }

    .hudi-pulse {
      position: absolute; inset: -3px; border-radius: 50%;
      border: 2px solid rgba(99,102,241,0.5);
      animation: hudiPulse 2s ease-out infinite;
    }
    @keyframes hudiPulse {
      0% { transform: scale(1); opacity: 1; }
      100% { transform: scale(1.4); opacity: 0; }
    }
    .hudi-chat.open .hudi-pulse { display: none; }

    .hudi-panel {
      position: absolute; bottom: 64px; right: 0;
      width: 380px; max-height: 520px; background: #fff;
      border-radius: 16px; overflow: hidden;
      box-shadow: 0 12px 40px rgba(0,0,0,0.15), 0 0 0 1px rgba(0,0,0,0.05);
      display: flex; flex-direction: column;
      transform: scale(0.9) translateY(10px); opacity: 0; pointer-events: none;
      transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
      transform-origin: bottom right;
    }
    .hudi-chat.open .hudi-panel {
      transform: scale(1) translateY(0); opacity: 1; pointer-events: all;
    }

    .hudi-header {
      padding: 0.875rem 1rem; display: flex; align-items: center; justify-content: space-between;
      background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); color: #fff;
    }
    .hudi-header-info { display: flex; align-items: center; gap: 0.625rem; }
    .hudi-avatar {
      width: 34px; height: 34px; border-radius: 10px; background: rgba(255,255,255,0.2);
      display: flex; align-items: center; justify-content: center;
    }
    .hudi-name { font-weight: 600; font-size: 0.9rem; letter-spacing: -0.2px; }
    .hudi-status { font-size: 0.68rem; opacity: 0.7; }
    .hudi-clear {
      background: rgba(255,255,255,0.15); border: none; color: #fff; cursor: pointer;
      width: 30px; height: 30px; border-radius: 8px; display: flex; align-items: center;
      justify-content: center; transition: background 0.15s;
    }
    .hudi-clear:hover { background: rgba(255,255,255,0.25); }

    .hudi-messages {
      flex: 1; overflow-y: auto; padding: 1rem; display: flex; flex-direction: column; gap: 0.75rem;
      max-height: 320px; min-height: 200px;
      scrollbar-width: thin; scrollbar-color: #e2e8f0 transparent;
    }
    .hudi-messages::-webkit-scrollbar { width: 4px; }
    .hudi-messages::-webkit-scrollbar-track { background: transparent; }
    .hudi-messages::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 4px; }

    .hudi-msg { display: flex; gap: 0.5rem; animation: hudiSlideIn 0.3s ease; }
    .hudi-msg.hudi-user { flex-direction: row-reverse; }
    @keyframes hudiSlideIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .hudi-msg-avatar {
      width: 26px; height: 26px; border-radius: 50%;
      font-size: 0.65rem; font-weight: 700; display: flex;
      align-items: center; justify-content: center; flex-shrink: 0; margin-top: 2px;
    }
    .hudi-bot .hudi-msg-avatar { background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff; }
    .hudi-user .hudi-msg-avatar { background: #0f172a; color: #fff; }

    .hudi-msg-bubble {
      padding: 0.625rem 0.875rem; border-radius: 12px; font-size: 0.82rem;
      line-height: 1.55; max-width: 85%; word-wrap: break-word;
    }
    .hudi-bot .hudi-msg-bubble {
      background: #f1f5f9; color: #1e293b;
      border-bottom-left-radius: 4px;
    }
    .hudi-user .hudi-msg-bubble {
      background: #6366f1; color: #fff;
      border-bottom-right-radius: 4px;
    }

    .hudi-msg-bubble strong { font-weight: 600; }
    .hudi-msg-bubble ul, .hudi-msg-bubble ol { margin: 0.3rem 0; padding-left: 1.1rem; }
    .hudi-msg-bubble li { margin-bottom: 0.15rem; }
    .hudi-msg-bubble code {
      background: rgba(0,0,0,0.06); padding: 1px 4px; border-radius: 3px;
      font-family: 'Consolas', monospace; font-size: 0.78rem;
    }

    .hudi-typing { display: flex; gap: 4px; padding: 0.5rem 0.875rem; }
    .hudi-typing span {
      width: 6px; height: 6px; border-radius: 50%; background: #94a3b8;
      animation: hudiBounce 1.4s infinite ease-in-out;
    }
    .hudi-typing span:nth-child(2) { animation-delay: 0.2s; }
    .hudi-typing span:nth-child(3) { animation-delay: 0.4s; }
    @keyframes hudiBounce {
      0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
      40% { transform: scale(1); opacity: 1; }
    }

    .hudi-suggestions {
      padding: 0 1rem 0.5rem; display: flex; flex-wrap: wrap; gap: 0.3rem;
    }
    .hudi-suggestions button {
      padding: 0.3rem 0.625rem; background: #f1f5f9; border: 1px solid #e2e8f0;
      border-radius: 999px; font-family: inherit; font-size: 0.7rem; color: #475569;
      cursor: pointer; transition: all 0.15s; white-space: nowrap;
    }
    .hudi-suggestions button:hover { background: #6366f1; color: #fff; border-color: #6366f1; }

    .hudi-input-area {
      display: flex; gap: 0.375rem; padding: 0.75rem 1rem;
      border-top: 1px solid #f1f5f9; background: #fafbfc;
    }
    .hudi-input-area input {
      flex: 1; border: 1px solid #e2e8f0; border-radius: 10px;
      padding: 0.5rem 0.875rem; font-family: inherit; font-size: 0.82rem;
      color: #1e293b; outline: none; transition: border-color 0.15s;
      background: #fff;
    }
    .hudi-input-area input:focus { border-color: #6366f1; }
    .hudi-input-area input::placeholder { color: #94a3b8; }

    .hudi-input-area button[type="submit"] {
      width: 36px; height: 36px; border: none; border-radius: 10px;
      background: #6366f1; color: #fff; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      transition: all 0.15s; flex-shrink: 0;
    }
    .hudi-input-area button[type="submit"]:hover { background: #4f46e5; }
    .hudi-input-area button[type="submit"]:disabled { opacity: 0.5; cursor: not-allowed; }

    @media (max-width: 480px) {
      .hudi-panel { width: calc(100vw - 1.5rem); right: -0.375rem; bottom: 60px; }
      .hudi-chat { bottom: 0.75rem; right: 0.75rem; }
    }
  `;

  // ── Inject into page ───────────────────────────────────────────────────
  const style = document.createElement('style');
  style.textContent = chatCSS;
  document.head.appendChild(style);

  const wrapper = document.createElement('div');
  wrapper.innerHTML = chatHTML;
  document.body.appendChild(wrapper.firstElementChild);

  // ── Chat state ───────────────────────────────────────────────────────────
  let chatHistory = [];
  let isOpen = false;

  // ── Toggle panel ─────────────────────────────────────────────────────────
  document.getElementById('hudi-toggle').addEventListener('click', () => {
    isOpen = !isOpen;
    document.getElementById('hudi-chat').classList.toggle('open', isOpen);
    document.querySelector('.hudi-icon-open').style.display = isOpen ? 'none' : '';
    document.querySelector('.hudi-icon-close').style.display = isOpen ? '' : 'none';
    if (isOpen) document.getElementById('hudi-input').focus();
  });

  // ── Send message ─────────────────────────────────────────────────────────
  window.hudiSend = async function(e) {
    e.preventDefault();
    const input = document.getElementById('hudi-input');
    const msg = input.value.trim();
    if (!msg) return;
    input.value = '';

    // Hide suggestions after first message
    const suggestions = document.getElementById('hudi-suggestions');
    if (suggestions) suggestions.style.display = 'none';

    addMessage(msg, 'user');
    chatHistory.push({ role: 'user', content: msg });

    // Show typing indicator
    const typing = showTyping();

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg, history: chatHistory })
      });
      const data = await res.json();
      removeTyping(typing);

      if (data.success) {
        const reply = formatReply(data.reply);
        addMessage(reply, 'bot', true);
        chatHistory.push({ role: 'assistant', content: data.reply });
      } else {
        addMessage(data.message || 'Sorry, I couldn\'t process that. Please try again.', 'bot', true);
      }
    } catch (err) {
      removeTyping(typing);
      addMessage('Connection error. Is the server running?', 'bot', true);
    }
  };

  // ── Quick ask from suggestions ───────────────────────────────────────────
  window.hudiAsk = function(text) {
    document.getElementById('hudi-input').value = text;
    hudiSend(new Event('submit'));
  };

  // ── Clear chat ───────────────────────────────────────────────────────────
  window.hudiClearChat = function() {
    chatHistory = [];
    const messages = document.getElementById('hudi-messages');
    messages.innerHTML = `
      <div class="hudi-msg hudi-bot">
        <div class="hudi-msg-avatar">H</div>
        <div class="hudi-msg-bubble">
          Chat cleared! How can I help you? 😊
        </div>
      </div>
    `;
    const suggestions = document.getElementById('hudi-suggestions');
    if (suggestions) suggestions.style.display = '';
  };

  // ── Helpers ──────────────────────────────────────────────────────────────
  function addMessage(content, role, isHTML = false) {
    const messages = document.getElementById('hudi-messages');
    const initials = role === 'bot' ? 'H' : (window._hudiUserInitials || 'U');
    const div = document.createElement('div');
    div.className = `hudi-msg hudi-${role}`;
    div.innerHTML = `
      <div class="hudi-msg-avatar">${initials}</div>
      <div class="hudi-msg-bubble">${isHTML ? content : escapeHTML(content)}</div>
    `;
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
  }

  function showTyping() {
    const messages = document.getElementById('hudi-messages');
    const div = document.createElement('div');
    div.className = 'hudi-msg hudi-bot';
    div.id = 'hudi-typing';
    div.innerHTML = `
      <div class="hudi-msg-avatar">H</div>
      <div class="hudi-typing"><span></span><span></span><span></span></div>
    `;
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
    document.getElementById('hudi-send-btn').disabled = true;
    return div;
  }

  function removeTyping(el) {
    if (el && el.parentNode) el.parentNode.removeChild(el);
    document.getElementById('hudi-send-btn').disabled = false;
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function formatReply(text) {
    // Convert markdown-style formatting to HTML
    let html = escapeHTML(text);

    // Bold: **text**
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

    // Italic: *text*
    html = html.replace(/(?<!\*)\*(?!\*)(.*?)(?<!\*)\*(?!\*)/g, '<em>$1</em>');

    // Bullet lists: lines starting with - or *
    html = html.replace(/^[\-\*]\s+(.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');

    // Numbered lists: lines starting with 1. 2. etc
    html = html.replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>');

    // Inline code: `text`
    html = html.replace(/`(.*?)`/g, '<code>$1</code>');

    // Line breaks
    html = html.replace(/\n/g, '<br>');

    // Clean up double <br> after lists
    html = html.replace(/<\/ul><br>/g, '</ul>');
    html = html.replace(/<\/li><br>/g, '</li>');

    return html;
  }

  // ── Set user initials for avatar ─────────────────────────────────────────
  fetch('/api/me').then(r => r.json()).then(data => {
    if (data.success && data.user) {
      window._hudiUserInitials = (data.user.full_name || data.user.email || 'U').slice(0, 2).toUpperCase();
    }
  }).catch(() => {});

})();
