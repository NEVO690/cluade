/*
 * The chat screen, shared by the Windows pet and the phone app.
 *   const ui = ChatUI.mount(container, host)
 * host (all may return promises):
 *   petName(), version, listChats(), getChat(id|null), newChat(), deleteChat(id),
 *   chat({ id, chatId, text, attachments, voice, onChunk }) -> { ok, reply, chatId, title, msgId, code, error }
 *   abort(id), rate({ chatId, msgId, value }), transcribe(Float32Array 16 kHz) -> { text, error },
 *   onSttProgress(cb)?, onState(state)?, afterReply(text)?, headerExtra? (element), errorText(code)?,
 *   commands? [{ cmd, icon, label }] + runCommand(cmd)? : typing "/" lists the pet's actions to pick from
 */
(function (root) {
  const isHebrew = (s) => /[֐-׿]/.test(s || '');
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const ICON = {
    menu: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
    clip: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16.5 6.5v10a4.5 4.5 0 0 1-9 0V5a3 3 0 0 1 6 0v10.5a1.5 1.5 0 0 1-3 0V6.5H9v9a3 3 0 0 0 6 0V5a4.5 4.5 0 0 0-9 0v11.5a6 6 0 0 0 12 0v-10z"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z"/></svg>',
    send: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z"/></svg>',
    stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4zm-3 6h12l-1 12H7z"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 21h4V9H2zm20-11a2 2 0 0 0-2-2h-6.3l1-4.6v-.3a1.5 1.5 0 0 0-.5-1L13.2 1 6.6 7.6A2 2 0 0 0 6 9v10a2 2 0 0 0 2 2h9a2 2 0 0 0 1.8-1.2l3-7a2 2 0 0 0 .2-.8z"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M22 3h-4v12h4zM2 14a2 2 0 0 0 2 2h6.3l-1 4.6v.3a1.5 1.5 0 0 0 .5 1l1.1 1.1 6.5-6.6A2 2 0 0 0 18 15V5a2 2 0 0 0-2-2H7a2 2 0 0 0-1.8 1.2l-3 7a2 2 0 0 0-.2.8z"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11z"/></svg>',
    speak: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
  };
  const iconBtn = (name, title, cls = '') => {
    const b = el('button', `cu-icon ${cls}`.trim());
    b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = ICON[name];
    return b;
  };
  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function when(ts) {
    const d = new Date(ts), now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'אתמול';
    return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });
  }

  // Light formatting for answers: **bold**, `code`, ```blocks```, lists stay as text.
  function formatInto(node, text) {
    node.textContent = '';
    const parts = String(text).split(/```(?:[a-zA-Z0-9]*\n)?/);
    parts.forEach((part, i) => {
      if (i % 2) { const pre = el('pre', 'cu-pre'); pre.textContent = part.replace(/\n$/, ''); pre.dir = 'ltr'; node.appendChild(pre); return; }
      for (const tok of part.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/)) {
        if (!tok) continue;
        if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) node.appendChild(el('b', null, tok.slice(2, -2)));
        else if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) node.appendChild(el('code', 'cu-code', tok.slice(1, -1)));
        else node.appendChild(document.createTextNode(tok.replace(/^\s*[*-] /gm, '• ').replace(/^#+ /gm, '')));
      }
    });
  }

  // The answer as plain text (no ** or ` marks), for copying, speaking and the pet's bubble.
  const plain = (t) => String(t || '').replace(/```[a-zA-Z0-9]*\n?/g, '').replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/`([^`\n]+)`/g, '$1').replace(/^#+ /gm, '').trim();

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {
      const ta = el('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    }
  }

  function mount(container, host) {
    const st = { chatId: null, chat: null, busy: false, currentId: null, thinking: false, lastChunkAt: 0, pending: [], rec: null, toastT: 0 };
    const setState = (s) => host.onState && host.onState(s);

    // ---------------------------------------------------------------- layout
    container.classList.add('cu');
    container.innerHTML = '';
    const head = el('div', 'cu-head');
    const menuBtn = iconBtn('menu', 'השיחות שלי');
    const title = el('div', 'cu-title');
    const titleName = el('span', 'cu-title-name');
    const titleSub = el('span', 'cu-title-sub');
    title.append(titleName, titleSub);
    const newBtn = iconBtn('plus', 'שיחה חדשה');
    head.append(menuBtn, title, newBtn);
    if (host.headerExtra) head.append(host.headerExtra);

    const drawer = el('div', 'cu-drawer cu-hidden');
    const msgs = el('div', 'cu-msgs');
    const toast = el('div', 'cu-toast cu-hidden');
    const status = el('div', 'cu-status');
    const pendingBox = el('div', 'cu-pending');

    const recBar = el('div', 'cu-rec cu-hidden');
    const recCancel = iconBtn('trash', 'בטל הקלטה', 'cu-rec-cancel');
    const recDot = el('span', 'cu-rec-dot');
    const recTime = el('span', 'cu-rec-time', '0:00');
    const recWave = el('canvas', 'cu-rec-wave');
    const recSend = iconBtn('send', 'שלח הודעה קולית', 'cu-send');
    recBar.append(recCancel, recDot, recTime, recWave, recSend);

    const form = el('form', 'cu-input');
    const attachBtn = iconBtn('clip', 'צרף תמונה, סרטון או מסמך');
    const input = el('textarea', 'cu-text');
    input.rows = 1; input.dir = 'auto'; input.placeholder = host.commands && host.commands.length ? 'כתוב הודעה... (או / לפעולות)' : 'כתוב הודעה...';
    const micBtn = iconBtn('mic', 'הקלט הודעה קולית', 'cu-mic');
    const sendBtn = iconBtn('send', 'שלח', 'cu-send cu-hidden');
    sendBtn.type = 'submit';
    const stopBtn = iconBtn('stop', 'עצור', 'cu-stop cu-hidden');
    form.append(attachBtn, input, micBtn, sendBtn, stopBtn);
    const fileInput = el('input');
    fileInput.type = 'file'; fileInput.multiple = true; fileInput.accept = root.CloudAttach ? CloudAttach.accept : '*/*'; fileInput.hidden = true;

    const cmdBox = el('div', 'cu-cmds cu-hidden');
    cmdBox.setAttribute('role', 'listbox');

    container.append(head, drawer, msgs, toast, status, pendingBox, cmdBox, recBar, form, fileInput);

    const setStatus = (t) => { status.textContent = t || ''; };
    function showToast(t) {
      toast.textContent = t; toast.classList.remove('cu-hidden');
      clearTimeout(st.toastT); st.toastT = setTimeout(() => toast.classList.add('cu-hidden'), 1400);
    }
    function refreshButtons() {
      const hasText = input.value.trim().length > 0 || st.pending.some((p) => p.att);
      sendBtn.classList.toggle('cu-hidden', st.busy || !hasText);
      micBtn.classList.toggle('cu-hidden', st.busy || hasText);
      stopBtn.classList.toggle('cu-hidden', !st.busy);
    }
    function autosize() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; }
    const scrollDown = () => { msgs.scrollTop = msgs.scrollHeight; };

    async function setTitle() {
      st.petName = await host.petName();
      titleName.textContent = (st.chat && st.chat.messages.length && st.chat.title) || st.petName;
      titleSub.textContent = host.version ? `${await host.petName()} · ${host.version}` : '';
      if (!(st.chat && st.chat.messages.length)) titleSub.textContent = host.version ? `גרסה ${host.version}` : '';
    }

    // ---------------------------------------------------------------- messages
    function attachmentsView(list) {
      const box = el('div', 'cu-atts');
      for (const a of list || []) {
        if (a.kind === 'image' || a.kind === 'video') {
          const w = el('div', `cu-att-media ${a.kind}`);
          const img = el('img'); img.src = a.thumb || (a.data ? 'data:image/jpeg;base64,' + a.data : '');
          img.alt = a.name; w.title = a.name; w.appendChild(img);
          if (a.kind === 'video') w.appendChild(el('span', 'cu-badge', `🎬 ${a.duration ? fmtTime(a.duration) : ''}`));
          box.appendChild(w);
        } else {
          const chip = el('div', 'cu-att-doc');
          chip.append(el('span', 'cu-doc-ic', '📄'), el('span', 'cu-doc-name', a.name));
          box.appendChild(chip);
        }
      }
      return box;
    }

    function voiceView(voice, transcript) {
      const box = el('div', 'cu-voice');
      const btn = iconBtn('play', 'נגן');
      const bar = el('div', 'cu-voice-bar');
      const fill = el('div', 'cu-voice-fill');
      bar.appendChild(fill);
      const dur = el('span', 'cu-voice-dur', fmtTime(voice.duration || 0));
      box.append(btn, bar, dur);
      let audio = null;
      btn.onclick = () => {
        if (!voice.audio) return;
        if (!audio) {
          audio = new Audio(voice.audio);
          audio.ontimeupdate = () => { fill.style.width = `${(audio.currentTime / (audio.duration || voice.duration || 1)) * 100}%`; dur.textContent = fmtTime(audio.currentTime); };
          audio.onended = () => { btn.innerHTML = ICON.play; fill.style.width = '0'; dur.textContent = fmtTime(voice.duration || 0); };
        }
        if (audio.paused) { audio.play(); btn.innerHTML = ICON.pause; } else { audio.pause(); btn.innerHTML = ICON.play; }
      };
      const wrap = el('div');
      wrap.appendChild(box);
      const tr = el('div', 'cu-transcript', transcript || '');
      tr.dir = 'auto';
      wrap.appendChild(tr);
      wrap.transcriptEl = tr;
      return wrap;
    }

    function addUser(m) {
      const row = el('div', 'cu-row user');
      const b = el('div', 'cu-msg user');
      if (m.attachments && m.attachments.length) b.appendChild(attachmentsView(m.attachments));
      let tEl = null;
      if (m.voice) { const v = voiceView(m.voice, m.content); b.appendChild(v); tEl = v.transcriptEl; }
      else if (m.content) { const t = el('div', 'cu-text-body', m.content); t.dir = 'auto'; b.appendChild(t); }
      row.appendChild(b);
      msgs.appendChild(row);
      scrollDown();
      return { row, transcriptEl: tEl };
    }

    function addPet(m, opts = {}) {
      const row = el('div', 'cu-row pet');
      const b = el('div', `cu-msg pet ${opts.cls || ''}`.trim());
      const body = el('div', 'cu-text-body');
      body.dir = 'auto';
      formatInto(body, m.content || '');
      b.appendChild(body);
      row.appendChild(b);
      const view = { row, bubble: b, body, msg: m, actions: null };
      if (!opts.noActions) view.actions = actionsFor(view);
      msgs.appendChild(row);
      scrollDown();
      return view;
    }

    function actionsFor(view) {
      const bar = el('div', 'cu-actions');
      const up = iconBtn('up', 'תשובה טובה', 'cu-up');
      const down = iconBtn('down', 'תשובה לא טובה', 'cu-down');
      const copy = iconBtn('copy', 'העתק');
      bar.append(up, down, copy);
      if (root.speechSynthesis) {
        const sp = iconBtn('speak', 'הקרא');
        sp.onclick = () => speak(plain(view.msg.content));
        bar.append(sp);
      }
      const paint = () => {
        up.classList.toggle('on', view.msg.rating === 1);
        down.classList.toggle('on', view.msg.rating === -1);
      };
      const rate = async (value) => {
        if (!view.msg.id || !st.chatId) return;
        const r = await host.rate({ chatId: st.chatId, msgId: view.msg.id, value });
        view.msg.rating = typeof r === 'number' ? r : (view.msg.rating === value ? 0 : value);
        paint();
        if (view.msg.rating === 1) { showToast('תודה! אזכור שזו תשובה טובה 💙'); setState('love'); }
        if (view.msg.rating === -1) { showToast('הבנתי, אשתדל לענות טוב יותר 🙏'); setState('sad'); }
      };
      up.onclick = () => rate(1);
      down.onclick = () => rate(-1);
      copy.onclick = async () => { if (await copyText(plain(view.msg.content))) showToast('הועתק ✓'); };
      paint();
      view.bubble.appendChild(bar);
      return bar;
    }

    function speak(text) {
      if (!root.speechSynthesis || !text) return;
      const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''));
      const lang = isHebrew(text) ? 'he' : 'en';
      const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
      if (voice) u.voice = voice;
      u.lang = lang === 'he' ? 'he-IL' : 'en-US';
      u.pitch = 1.3; u.rate = 1.05;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }

    async function greeting() {
      const name = await host.petName();
      addPet({ content: `היי! אני ${name} ☁️\nאפשר לכתוב לי, לשלוח הודעה קולית 🎤, או לצרף תמונה, סרטון או מסמך 📎 ואני אסתכל עליהם.` }, { noActions: true });
    }

    async function renderChat() {
      msgs.textContent = '';
      const list = (st.chat && st.chat.messages) || [];
      if (!list.length) await greeting();
      for (const m of list) (m.role === 'user' ? addUser(m) : addPet(m));
      await setTitle();
      scrollDown();
    }

    async function openChat(id) {
      st.chat = await host.getChat(id || null);
      st.chatId = st.chat ? st.chat.id : null;
      await renderChat();
    }

    // ---------------------------------------------------------------- chat list
    async function renderDrawer() {
      drawer.textContent = '';
      const top = el('button', 'cu-drawer-new');
      top.type = 'button';
      top.innerHTML = ICON.plus + '<span>שיחה חדשה</span>';
      top.onclick = () => { toggleDrawer(false); newChat(); };
      drawer.appendChild(top);
      const list = await host.listChats();
      if (!list.length) drawer.appendChild(el('div', 'cu-empty', 'אין עדיין שיחות'));
      for (const c of list) {
        const item = el('div', `cu-chat-item ${c.id === st.chatId ? 'active' : ''}`);
        const t = el('div', 'cu-chat-title', c.title || 'שיחה חדשה');
        t.dir = 'auto';
        const meta = el('div', 'cu-chat-meta', when(c.updated));
        const del = iconBtn('trash', 'מחק שיחה', 'cu-chat-del');
        del.onclick = async (e) => {
          e.stopPropagation();
          if (!del.classList.contains('confirm')) { del.classList.add('confirm'); del.title = 'לחץ שוב כדי למחוק'; setTimeout(() => del.classList.remove('confirm'), 2500); return; }
          await host.deleteChat(c.id);
          if (c.id === st.chatId) await openChat(null);
          renderDrawer();
        };
        item.append(t, meta, del);
        item.onclick = async () => { toggleDrawer(false); if (c.id !== st.chatId) await openChat(c.id); };
        drawer.appendChild(item);
      }
    }
    function toggleDrawer(show = drawer.classList.contains('cu-hidden')) {
      drawer.classList.toggle('cu-hidden', !show);
      menuBtn.classList.toggle('on', show);
      if (show) renderDrawer();
    }
    async function newChat() {
      if (st.busy) return;
      if (st.chat && !st.chat.messages.length) { input.focus(); return; }
      st.chat = await host.newChat();
      st.chatId = st.chat.id;
      clearPending();
      await renderChat();
      input.focus();
    }
    menuBtn.onclick = () => toggleDrawer();
    newBtn.onclick = () => { toggleDrawer(false); newChat(); };

    // ---------------------------------------------------------------- attachments
    function clearPending() { st.pending = []; renderPending(); }
    function renderPending() {
      pendingBox.textContent = '';
      for (const p of st.pending) {
        const chip = el('div', `cu-chip ${p.att ? '' : 'loading'}`);
        if (p.att && p.att.thumb) { const img = el('img'); img.src = p.att.thumb; chip.appendChild(img); }
        else chip.appendChild(el('span', null, p.att ? '📄' : '⏳'));
        chip.appendChild(el('span', 'cu-chip-name', p.name));
        const x = iconBtn('x', 'הסר');
        x.onclick = () => { st.pending = st.pending.filter((q) => q !== p); renderPending(); };
        chip.appendChild(x);
        pendingBox.appendChild(chip);
      }
      refreshButtons();
    }
    async function addFiles(files) {
      for (const f of files) {
        if (st.pending.length >= 6) { showToast('אפשר לצרף עד 6 קבצים'); break; }
        const p = { name: f.name, att: null };
        st.pending.push(p);
        renderPending();
        try { p.att = await CloudAttach.read(f); } catch (e) {
          st.pending = st.pending.filter((q) => q !== p);
          showToast(e.message || 'לא הצלחתי לקרוא את הקובץ');
        }
        renderPending();
      }
    }
    attachBtn.onclick = () => fileInput.click();
    fileInput.onchange = () => { addFiles([...fileInput.files]); fileInput.value = ''; };
    container.addEventListener('dragover', (e) => { e.preventDefault(); container.classList.add('drop'); });
    container.addEventListener('dragleave', () => container.classList.remove('drop'));
    container.addEventListener('drop', (e) => { e.preventDefault(); container.classList.remove('drop'); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); });
    input.addEventListener('paste', (e) => {
      const files = [...(e.clipboardData && e.clipboardData.files || [])];
      if (files.length) { e.preventDefault(); addFiles(files); }
    });

    // ---------------------------------------------------------------- sending
    const ERR = {
      NO_OLLAMA: 'אני צריך את Ollama כדי לחשוב 🧠\nהתקן אותו (כפתור "התקן את Ollama" בהגדרות) ונסה שוב.',
      NO_MODEL: 'אני מוריד עכשיו את המוח שלי 🧠 זה לוקח כמה דקות. נסה לשאול אותי שוב עוד קצת.',
      UNAUTHORIZED: 'מפתח ה-API של Ollama לא תקין. בדוק אותו בהגדרות.',
    };

    async function send({ text, voice, userView } = {}) {
      text = (text != null ? text : input.value).trim();
      const ready = st.pending.filter((p) => p.att);
      if (st.pending.some((p) => !p.att)) { showToast('רגע, עוד קורא את הקבצים...'); return; }
      if ((!text && !ready.length) || st.busy) return;
      st.busy = true;
      const attachments = ready.map((p) => p.att);
      clearPending();
      input.value = ''; autosize();
      if (!userView) addUser({ content: text, attachments });
      const view = addPet({ content: '' }, { cls: 'typing', noActions: true });
      const id = Math.random().toString(36).slice(2);
      st.currentId = id;
      st.thinking = true;
      refreshButtons();
      setState('thinking');
      setStatus(attachments.length ? 'מסתכל על מה ששלחת...' : 'חושב...');
      const slow = setTimeout(() => { if (st.thinking) setStatus('טוען את המוח לזיכרון... בפעם הראשונה זה לוקח קצת זמן'); }, 6000);
      let got = '';
      try {
        const res = await host.chat({
          id, chatId: st.chatId, text, attachments, voice,
          onChunk: (chunk) => {
            if (st.thinking) { st.thinking = false; setStatus(''); setState('talking'); }
            got += chunk;
            formatInto(view.body, got);
            st.lastChunkAt = performance.now();
            scrollDown();
          },
        });
        view.bubble.classList.remove('typing');
        if (res.ok) {
          view.msg = { id: res.msgId, content: res.reply || got, rating: 0 };
          formatInto(view.body, view.msg.content);
          view.actions = actionsFor(view);
          st.chatId = res.chatId;
          st.chat = await host.getChat(res.chatId);
          setTitle();
          if (host.afterReply) host.afterReply(plain(view.msg.content));
        } else if (res.code === 'ABORTED') {
          if (got) { view.msg = { content: got }; } else view.row.remove();
        } else {
          view.row.remove();
          addPet({ content: (host.errorText && host.errorText(res.code)) || ERR[res.code] || `אופס, משהו השתבש במוח שלי 😵\n${res.error || ''}`.trim() }, { cls: 'error', noActions: true });
        }
      } catch (e) {
        view.row.remove();
        addPet({ content: 'אופס, משהו השתבש 😵 ' + (e.message || '') }, { cls: 'error', noActions: true });
      } finally {
        clearTimeout(slow);
        st.busy = false; st.thinking = false; st.currentId = null;
        setStatus('');
        setState('idle');
        refreshButtons();
      }
    }

    // ---------------------------------------------------------------- "/" commands: pick an action for the pet
    const cmds = { list: [], sel: 0 };
    const allCommands = () => (host.commands || []);
    function matchCommands(q) {
      q = q.toLowerCase();
      return allCommands().filter((c) => !q || c.cmd.startsWith(q) || c.label.includes(q));
    }
    function refreshCommands() {
      const v = input.value;
      const m = /^\/(\S*)$/.exec(v.trim());
      if (!m || !allCommands().length || st.busy) return hideCommands();
      cmds.list = matchCommands(m[1]);
      if (!cmds.list.length) return hideCommands();
      cmds.sel = Math.min(cmds.sel, cmds.list.length - 1);
      cmdBox.innerHTML = '';
      cmdBox.appendChild(el('div', 'cu-cmds-head', 'מה ' + (st.petName || 'ענני') + ' יעשה?'));
      cmds.list.forEach((c, i) => {
        const row = el('button', 'cu-cmd' + (i === cmds.sel ? ' sel' : ''));
        row.type = 'button';
        row.setAttribute('role', 'option');
        row.append(el('span', 'cu-cmd-icon', c.icon), el('span', 'cu-cmd-label', c.label), el('span', 'cu-cmd-name', '/' + c.cmd));
        row.onmousedown = (e) => e.preventDefault(); // keep the focus in the text box
        row.onclick = () => runCommand(c);
        cmdBox.appendChild(row);
      });
      cmdBox.classList.remove('cu-hidden');
      const selEl = cmdBox.querySelector('.sel');
      if (selEl && selEl.scrollIntoView) selEl.scrollIntoView({ block: 'nearest' });
    }
    function hideCommands() { cmdBox.classList.add('cu-hidden'); cmds.list = []; cmds.sel = 0; }
    function runCommand(c) {
      input.value = ''; autosize(); hideCommands(); refreshButtons();
      showToast(c.icon + ' ' + c.label);
      if (host.runCommand) host.runCommand(c.cmd);
    }
    // a typed "/name" (or "/" + part of the Hebrew label) runs the action instead of asking the brain
    function typedCommand() {
      const m = /^\/(\S+)$/.exec(input.value.trim());
      if (!m || !allCommands().length) return null;
      const q = m[1].toLowerCase();
      return allCommands().find((c) => c.cmd === q) || (cmds.list.length ? cmds.list[cmds.sel] : null) || matchCommands(q)[0] || null;
    }
    function submit() {
      const c = typedCommand();
      if (c) return runCommand(c);
      if (/^\/\S*$/.test(input.value.trim()) && allCommands().length) { refreshCommands(); return; }
      send();
    }

    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    input.addEventListener('keydown', (e) => {
      const menu = !cmdBox.classList.contains('cu-hidden') && cmds.list.length;
      if (menu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        cmds.sel = (cmds.sel + (e.key === 'ArrowDown' ? 1 : -1) + cmds.list.length) % cmds.list.length;
        refreshCommands();
        return;
      }
      if (menu && e.key === 'Tab') { e.preventDefault(); input.value = '/' + cmds.list[cmds.sel].cmd; refreshCommands(); return; }
      if (menu && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hideCommands(); return; }
      if (menu && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); runCommand(cmds.list[cmds.sel]); return; }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
    });
    input.addEventListener('input', () => { autosize(); refreshButtons(); cmds.sel = 0; refreshCommands(); });
    input.addEventListener('blur', () => setTimeout(hideCommands, 150));
    stopBtn.onclick = () => { if (st.currentId) host.abort(st.currentId); };

    // ---------------------------------------------------------------- voice messages
    async function startRecording({ auto = false } = {}) {
      if (st.rec || st.busy) return;
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch (e) {
        showToast('אין גישה למיקרופון 🎤');
        return;
      }
      const chunks = [];
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => root.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
      const ac = new (root.AudioContext || root.webkitAudioContext)();
      const an = ac.createAnalyser();
      an.fftSize = 1024;
      ac.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      const levels = [];
      const rec = st.rec = { mr, stream, ac, cancelled: false, started: performance.now(), heard: false, silentSince: 0, auto };
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => finishRecording(rec, new Blob(chunks, { type: mr.mimeType || mime || 'audio/webm' }));
      mr.start(250);
      recBar.classList.remove('cu-hidden');
      form.classList.add('cu-hidden');
      setState('recording');

      const ctx = recWave.getContext('2d');
      const tick = () => {
        if (st.rec !== rec) return;
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        const rms = Math.sqrt(sum / buf.length);
        const t = performance.now();
        const secs = (t - rec.started) / 1000;
        recTime.textContent = fmtTime(secs);
        // live level bars
        if (!levels.length || t - (levels.lastT || 0) > 70) { levels.push(Math.min(1, rms * 9)); levels.lastT = t; if (levels.length > 60) levels.shift(); }
        const w = recWave.width = recWave.clientWidth * (root.devicePixelRatio || 1);
        const h = recWave.height = recWave.clientHeight * (root.devicePixelRatio || 1);
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#8ef6ff';
        const bw = w / 60;
        levels.forEach((lv, i) => { const bh = Math.max(2, lv * h); ctx.fillRect(w - (levels.length - i) * bw, (h - bh) / 2, bw * 0.6, bh); });
        if (rms > 0.015) { rec.heard = true; rec.silentSince = 0; } else if (rec.heard) rec.silentSince = rec.silentSince || t;
        if (rec.auto && rec.heard && rec.silentSince && t - rec.silentSince > 1600) return stopRecording();
        if (rec.auto && !rec.heard && secs > 8) return stopRecording(true);
        if (secs > 120) return stopRecording();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    function stopRecording(cancel = false) {
      const rec = st.rec;
      if (!rec) return;
      rec.cancelled = cancel;
      if (rec.mr.state !== 'inactive') rec.mr.stop();
    }

    async function finishRecording(rec, blob) {
      st.rec = null;
      rec.stream.getTracks().forEach((t) => t.stop());
      rec.ac.close();
      recBar.classList.add('cu-hidden');
      form.classList.remove('cu-hidden');
      setState('idle');
      const duration = (performance.now() - rec.started) / 1000;
      if (rec.cancelled) return;
      if (duration < 0.6) { showToast('ההקלטה קצרה מדי'); return; }
      const audio = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
      const voice = { audio, duration };
      const view = addUser({ content: '', voice });
      view.transcriptEl.textContent = 'מתמלל...';
      view.transcriptEl.classList.add('pending');
      setState('thinking');
      try {
        const pcm = await toPcm16k(blob);
        const res = await host.transcribe(pcm);
        if (res.error) throw new Error(res.error);
        const text = (res.text || '').trim();
        view.transcriptEl.classList.remove('pending');
        if (!text || /^\[.*\]$|^\(.*\)$/.test(text)) { view.transcriptEl.textContent = 'לא הצלחתי להבין 🤔 נסה שוב'; setState('idle'); return; }
        view.transcriptEl.textContent = text;
        await send({ text, voice, userView: view });
      } catch (e) {
        view.transcriptEl.classList.remove('pending');
        view.transcriptEl.textContent = 'זיהוי הדיבור נכשל: ' + e.message;
        setState('idle');
      }
    }

    async function toPcm16k(blob) {
      const arr = await blob.arrayBuffer();
      const Ctx = root.AudioContext || root.webkitAudioContext;
      const tmp = new Ctx();
      const decoded = await tmp.decodeAudioData(arr);
      tmp.close();
      const frames = Math.ceil(decoded.duration * 16000);
      const off = new OfflineAudioContext(1, frames, 16000);
      const s = off.createBufferSource();
      s.buffer = decoded;
      s.connect(off.destination);
      s.start();
      const out = await off.startRendering();
      // normalise the volume so quiet speech is still recognised
      const data = out.getChannelData(0);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      if (peak > 0.01 && peak < 0.6) { const g = 0.9 / peak; for (let i = 0; i < data.length; i++) data[i] *= g; }
      return data;
    }

    micBtn.onclick = () => startRecording();
    recCancel.onclick = () => stopRecording(true);
    recSend.onclick = () => stopRecording(false);
    if (host.onSttProgress) {
      host.onSttProgress((p) => {
        if (p.pct != null && !p.ready) setStatus(`מוריד מודל זיהוי דיבור (פעם אחת)... ${p.pct}%`);
        else if (p.ready) setStatus('');
      });
    }

    refreshButtons();
    openChat(null);

    return {
      focus: () => input.focus(),
      startRecording,
      stopRecording,
      get recording() { return !!st.rec; },
      get thinking() { return st.thinking; },
      get talking() { return performance.now() - st.lastChunkAt < 350; },
      get busy() { return st.busy; },
      reload: () => openChat(st.chatId),
      setTitle,
      newChat,
    };
  }

  root.ChatUI = { mount, plain };
})(typeof window !== 'undefined' ? window : globalThis);
