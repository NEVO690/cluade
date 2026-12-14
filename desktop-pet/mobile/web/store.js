/*
 * Phone storage: settings + conversations in the WebView's localStorage.
 * Pictures are large, so only the newest messages keep them in full.
 */
(function () {
  const KEY_S = 'cloudpet.settings', KEY_C = 'cloudpet.chats';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const DEFAULTS = {
    overlay: false, overlaySize: '2.5',
    userName: '', petName: 'ענני',
    mode: 'pc', ollamaUrl: '', modelPc: 'gemma4:e2b',
    apiKey: '', modelCloud: 'gemma4:31b',
    sttLanguage: 'he', facts: [],
  };

  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } };
  let settings = { ...DEFAULTS, ...load(KEY_S, {}) };
  let data = load(KEY_C, { chats: [], liked: [], disliked: [] });

  function saveChats() {
    for (let keep = 20; keep >= 0; keep -= 5) {
      try { localStorage.setItem(KEY_C, JSON.stringify(data)); return; } catch (_) {
        // storage full: drop pictures from older messages and try again
        const all = data.chats.flatMap((c) => c.messages).sort((a, b) => a.at - b.at);
        all.slice(0, Math.max(0, all.length - keep)).forEach((m) => {
          for (const a of m.attachments || []) { delete a.data; delete a.frames; if (a.text) a.text = a.text.slice(0, 1000); }
          if (m.voice) delete m.voice.audio;
        });
      }
    }
  }

  const Store = {
    get settings() { return settings; },
    setSettings(patch) { settings = { ...settings, ...patch }; localStorage.setItem(KEY_S, JSON.stringify(settings)); },
    brain() {
      return settings.mode === 'cloud'
        ? { url: 'https://ollama.com', apiKey: settings.apiKey.trim(), model: settings.modelCloud.trim() || 'gemma4:31b' }
        : { url: (settings.ollamaUrl.trim() || 'http://192.168.1.20:11434').replace(/\/+$/, ''), apiKey: '', model: settings.modelPc.trim() || 'gemma4:e2b' };
    },
    list() {
      return data.chats.map((c) => ({ id: c.id, title: c.title, updated: c.updated, count: c.messages.length })).sort((a, b) => b.updated - a.updated);
    },
    get(id) {
      const c = data.chats.find((x) => x.id === id) || (id ? null : data.chats.slice().sort((a, b) => b.updated - a.updated)[0]);
      return c || this.create();
    },
    find(id) { return data.chats.find((x) => x.id === id) || null; },
    create() {
      const empty = data.chats.find((c) => !c.messages.length);
      if (empty) return empty;
      const c = { id: uid(), title: 'שיחה חדשה', created: Date.now(), updated: Date.now(), messages: [] };
      data.chats.push(c);
      saveChats();
      return c;
    },
    remove(id) { data.chats = data.chats.filter((c) => c.id !== id); saveChats(); },
    add(id, ...msgs) {
      const c = this.find(id);
      const added = msgs.map((m) => ({ id: uid(), at: Date.now(), ...m }));
      c.messages.push(...added);
      c.messages = c.messages.slice(-200);
      c.updated = Date.now();
      saveChats();
      return added;
    },
    rename(id, title) { const c = this.find(id); if (c) { c.title = title; saveChats(); } },
    rate(chatId, msgId, value) {
      const c = this.find(chatId);
      if (!c) return 0;
      const i = c.messages.findIndex((m) => m.id === msgId);
      if (i < 0) return 0;
      const m = c.messages[i];
      m.rating = m.rating === value ? 0 : value;
      const q = (c.messages.slice(0, i).reverse().find((x) => x.role === 'user') || {}).content || '';
      const same = (p) => p.q === q && p.a === m.content;
      data.liked = data.liked.filter((p) => !same(p));
      data.disliked = data.disliked.filter((p) => !same(p));
      if (q && m.rating === 1) data.liked.push({ q, a: m.content, at: Date.now() });
      if (q && m.rating === -1) data.disliked.push({ q, a: m.content, at: Date.now() });
      data.liked = data.liked.slice(-300);
      data.disliked = data.disliked.slice(-300);
      saveChats();
      return m.rating;
    },
    liked() { return data.liked; },
    exportFeedback() {
      const lines = data.liked.map((p) => JSON.stringify({ type: 'liked', prompt: p.q, answer: p.a }));
      for (const p of data.disliked) {
        const good = data.liked.find((l) => l.q === p.q);
        lines.push(JSON.stringify(good ? { type: 'pair', prompt: p.q, chosen: good.a, rejected: p.a } : { type: 'disliked', prompt: p.q, answer: p.a }));
      }
      return lines.join('\n');
    },
    stats() { return { liked: data.liked.length, disliked: data.disliked.length, chats: data.chats.length }; },
    clear() { data = { chats: [], liked: data.liked, disliked: data.disliked }; this.setSettings({ facts: [] }); saveChats(); },
  };

  window.PetStore = Store;
})();
