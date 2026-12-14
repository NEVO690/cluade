/*
 * The pet's chat panel on Windows: places the shared chat screen (ChatUI) next to the
 * pet and connects it to the app (conversations, brain and speech run in the main process).
 */
(function () {
  const api = window.cloudpet || window.cloudpetMock;
  const panel = document.getElementById('chat');
  let open = false;
  let version = '';
  let mood = null, moodUntil = 0; // short reactions: love after 👍, sad after 👎

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'cu-icon';
  closeBtn.title = 'סגור (Esc)';
  closeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/></svg>';
  closeBtn.onclick = () => closePanel();

  let ui = null;
  const host = {
    petName: () => (window.PetCore && PetCore.name) || 'ענני',
    get version() { return version; },
    listChats: () => api.listChats(),
    getChat: (id) => api.getChat(id),
    newChat: () => api.newChat(),
    deleteChat: (id) => api.deleteChat(id),
    rate: (d) => api.rate(d),
    abort: (id) => api.abortChat(id),
    transcribe: (pcm) => api.transcribe(pcm),
    onSttProgress: (cb) => api.onSttProgress(cb),
    headerExtra: closeBtn,
    get commands() { return (window.PetCore && PetCore.commands) || []; },
    runCommand(cmd) {
      // close the panel so the action can be seen; the pet does it after the chat lets go
      closePanel();
      setTimeout(() => PetCore.perform(cmd), 120);
      return true;
    },
    async chat({ id, chatId, text, attachments, voice, onChunk }) {
      const off = api.onChatChunk((c) => { if (c.id === id) onChunk(c.chunk); });
      try {
        return await api.chat({ id, chatId, text, attachments, voice, activity: PetCore.activity() });
      } finally { off(); }
    },
    onState(s) {
      if (s === 'love' || s === 'sad') {
        mood = s; moodUntil = performance.now() + 1800;
        if (s === 'love') PetCore.react('love');
      }
    },
    afterReply(text) {
      if (PetCore.settings.speakReplies && window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}]/gu, ''));
        u.lang = /[֐-׿]/.test(text) ? 'he-IL' : 'en-US';
        u.pitch = 1.3;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      }
      if (!open) PetCore.say(text.length > 120 ? text.slice(0, 117) + '...' : text, 6000);
    },
  };

  function ensureUi() {
    if (!ui) ui = ChatUI.mount(panel, host);
    return ui;
  }

  function openPanel({ listen = false } = {}) {
    ensureUi();
    if (!open) {
      open = true;
      panel.classList.remove('hidden');
      PetCore.enterChat();
      PetCore.hideBubble();
      ui.reload();
      if (api.warmup) api.warmup();
    }
    api.focus();
    position();
    setTimeout(() => ui.focus(), 50);
    if (listen && !ui.recording) ui.startRecording({ auto: true });
  }

  function closePanel() {
    if (!open) return;
    open = false;
    panel.classList.add('hidden');
    if (ui && ui.recording) ui.stopRecording(true);
    PetCore.leaveChat();
    api.blur();
    PetCore.refreshHover();
  }

  function position() {
    if (!open) return;
    const pw = panel.offsetWidth, ph = panel.offsetHeight;
    let x = PetCore.x - pw / 2;
    let y = PetCore.y - PetCore.height - ph - 8;
    if (y < 8) { // not enough room above: put it beside the pet
      y = Math.max(8, PetCore.y - ph);
      x = PetCore.x + PetCore.width * 0.45;
      if (x + pw > innerWidth - 8) x = PetCore.x - PetCore.width * 0.45 - pw;
    }
    x = Math.max(8, Math.min(innerWidth - pw - 8, x));
    y = Math.max(8, Math.min(innerHeight - ph - 8, y));
    panel.style.left = Math.round(x) + 'px';
    panel.style.top = Math.round(y) + 'px';
  }

  function contains(x, y) {
    if (!open) return false;
    const r = panel.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  function face(t) {
    if (mood && performance.now() < moodUntil) return mood === 'love' ? 'love' : 'sad';
    if (!ui) return null;
    if (ui.recording) return 'surprised';
    if (ui.thinking) return 'thinking';
    if (ui.talking) return Math.floor(t * 8) % 2 ? 'talkOpen' : 'talkClosed';
    return null;
  }

  api.onOpenChat((opts) => openPanel(opts || {}));
  if (api.appInfo) api.appInfo().then((i) => { version = (i && i.version) || ''; if (ui) ui.setTitle(); }).catch(() => {});

  window.PetChat = {
    toggle: () => (open ? closePanel() : openPanel()),
    open: openPanel,
    close: closePanel,
    position,
    contains,
    face,
    panelCenterX: () => {
      if (!open) return null;
      const r = panel.getBoundingClientRect();
      return r.left + r.width / 2;
    },
    setTitle: () => { if (ui) ui.setTitle(); },
    get ui() { return ensureUi(); },
  };
})();
