/*
 * Chat panel: type or speak to the pet, it answers in text (optionally aloud).
 * Voice is recorded here, turned into 16 kHz audio and transcribed by the
 * local Whisper model in the hidden speech window.
 */
(function () {
  const api = window.cloudpet || window.cloudpetMock;
  const $ = (id) => document.getElementById(id);
  const panel = $('chat'), msgs = $('msgs'), input = $('chatInput'), form = $('chatForm');
  const micBtn = $('micBtn'), statusEl = $('chatStatus'), titleEl = $('chatTitle');

  let open = false;
  let loadedHistory = false;
  let busy = false;
  let currentId = null;
  let lastChunkAt = 0;
  let thinking = false;
  let rec = null; // active recording

  const isHebrew = (s) => /[֐-׿]/.test(s);

  function addMsg(role, text, cls = '') {
    const el = document.createElement('div');
    el.className = `msg ${role} ${cls}`.trim();
    el.textContent = text;
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  }

  function setStatus(t) { statusEl.textContent = t || ''; }

  async function loadHistory() {
    if (loadedHistory) return;
    loadedHistory = true;
    try {
      const h = await api.history();
      for (const m of h.slice(-8)) addMsg(m.role === 'user' ? 'user' : 'pet', m.content);
    } catch (_) { /* ignore */ }
    if (!msgs.children.length) addMsg('pet', `היי! אני ${PetCore.name} ☁️ אפשר לשאול אותי כל דבר — בכתב או בקול (כפתור המיקרופון).`);
  }

  function openPanel({ listen = false } = {}) {
    if (!open) {
      open = true;
      panel.classList.remove('hidden');
      PetCore.enterChat();
      PetCore.hideBubble();
      loadHistory();
      if (api.warmup) api.warmup();
    }
    api.focus();
    setTimeout(() => input.focus(), 50);
    position();
    if (listen && !rec) startRecording();
  }

  function closePanel() {
    if (!open) return;
    open = false;
    panel.classList.add('hidden');
    if (rec) stopRecording(true);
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

  // ---------------------------------------------------------------- sending
  async function send(text) {
    text = (text || '').trim();
    if (!text || busy) return;
    busy = true;
    addMsg('user', text);
    input.value = '';
    const el = addMsg('pet', '', 'typing');
    const id = Math.random().toString(36).slice(2);
    currentId = id;
    thinking = true;
    setStatus('חושב...');
    const slow = setTimeout(() => { if (thinking) setStatus('טוען את המוח לזיכרון... בפעם הראשונה זה לוקח קצת זמן'); }, 4000);
    let got = '';
    const off = api.onChatChunk(({ id: cid, chunk }) => {
      if (cid !== id) return;
      if (thinking) { thinking = false; setStatus(''); }
      got += chunk;
      el.textContent = got;
      lastChunkAt = performance.now();
      msgs.scrollTop = msgs.scrollHeight;
    });
    try {
      const res = await api.chat({ id, text, activity: PetCore.activity() });
      el.classList.remove('typing');
      if (res.ok) {
        el.textContent = res.reply || got;
        if (/תודה|אוהב|love|thank/i.test(text)) PetCore.react('love');
        speak(res.reply);
        if (!open) PetCore.say(res.reply.length > 120 ? res.reply.slice(0, 117) + '...' : res.reply, 6000);
      } else if (res.code === 'NO_OLLAMA') {
        el.remove();
        addMsg('pet', 'אני צריך את Ollama כדי לחשוב 🧠\nהתקן אותו מ-ollama.com ואז פתח הגדרות ← "מוח" כדי להוריד מודל.', 'error');
      } else if (res.code === 'NO_MODEL') {
        el.remove();
        addMsg('pet', `אני מוריד עכשיו את המוח שלי ("${PetCore.settings.model}") 🧠\nזה לוקח כמה דקות. נסה לשאול אותי שוב עוד קצת.`, 'error');
      } else if (res.code !== 'ABORTED') {
        el.textContent = got || 'אופס, משהו השתבש במוח שלי 😵';
        if (!got) el.classList.add('error');
      }
    } finally {
      clearTimeout(slow);
      off();
      busy = false; thinking = false; currentId = null;
      setStatus('');
    }
  }

  function speak(text) {
    if (!PetCore.settings.speakReplies || !text || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}]/gu, ''));
    const lang = isHebrew(text) ? 'he' : 'en';
    const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    if (voice) u.voice = voice;
    u.lang = lang === 'he' ? 'he-IL' : 'en-US';
    u.pitch = 1.4; u.rate = 1.05;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });
  $('chatClose').addEventListener('click', closePanel);

  // ---------------------------------------------------------------- voice
  async function startRecording() {
    if (rec || busy) return;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      setStatus('אין גישה למיקרופון 🎤');
      return;
    }
    const chunks = [];
    const mr = new MediaRecorder(stream);
    const ac = new AudioContext();
    const src = ac.createMediaStreamSource(stream);
    const an = ac.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    rec = { mr, stream, ac, cancelled: false, started: performance.now(), heard: false, silentSince: 0 };
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = async () => {
      const r = rec; rec = null;
      stream.getTracks().forEach((t) => t.stop());
      ac.close();
      micBtn.classList.remove('recording');
      if (r.cancelled || !r.heard) { setStatus(r.cancelled ? '' : 'לא שמעתי כלום 🤔'); return; }
      try {
        micBtn.classList.add('busy');
        setStatus('מתמלל...');
        const audio = await toPcm16k(new Blob(chunks, { type: mr.mimeType }));
        const res = await api.transcribe(audio);
        if (res.error) throw new Error(res.error);
        setStatus('');
        if (res.text) { input.value = res.text; send(res.text); } else setStatus('לא הצלחתי להבין 🤔 נסה שוב');
      } catch (e) {
        setStatus('זיהוי הדיבור נכשל: ' + e.message);
      } finally {
        micBtn.classList.remove('busy');
      }
    };
    mr.start(250);
    micBtn.classList.add('recording');
    setStatus('מקשיב... 🎧 (לחץ שוב לסיום)');

    // auto-stop after a pause in speech, or after 20 s
    const tick = () => {
      if (!rec || rec.mr !== mr) return;
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      const t = performance.now();
      if (rms > 0.02) { rec.heard = true; rec.silentSince = 0; }
      else if (rec.heard) { rec.silentSince = rec.silentSince || t; if (t - rec.silentSince > 1400) return stopRecording(); }
      if (t - rec.started > 20000) return stopRecording();
      if (!rec.heard && t - rec.started > 7000) return stopRecording();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function stopRecording(cancel = false) {
    if (!rec) return;
    rec.cancelled = cancel;
    if (rec.mr.state !== 'inactive') rec.mr.stop();
  }

  async function toPcm16k(blob) {
    const arr = await blob.arrayBuffer();
    const tmp = new AudioContext();
    const decoded = await tmp.decodeAudioData(arr);
    tmp.close();
    const frames = Math.ceil(decoded.duration * 16000);
    const off = new OfflineAudioContext(1, frames, 16000);
    const s = off.createBufferSource();
    s.buffer = decoded;
    s.connect(off.destination);
    s.start();
    const out = await off.startRendering();
    return out.getChannelData(0);
  }

  micBtn.addEventListener('click', () => (rec ? stopRecording() : startRecording()));

  api.onSttProgress((p) => {
    if (p.ready) setStatus('מתמלל...');
    else if (p.pct != null) setStatus(`מוריד מודל זיהוי דיבור (פעם אחת)... ${p.pct}%`);
  });

  api.onOpenChat((opts) => openPanel(opts || {}));

  // ---------------------------------------------------------------- face while chatting
  function face(t) {
    if (rec) return 'surprised';
    if (thinking) return 'thinking';
    if (performance.now() - lastChunkAt < 350) return Math.floor(t * 8) % 2 ? 'talkOpen' : 'talkClosed';
    return null;
  }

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
    setTitle: (n) => { petTitle = n || 'ענני'; renderTitle(); },
  };

  // Show the running version next to the name, so it is easy to see which build is running.
  let petTitle = 'ענני', version = '';
  function renderTitle() { titleEl.textContent = version ? `${petTitle} · ${version}` : petTitle; }
  if (api.appInfo) api.appInfo().then((i) => { version = (i && i.version) || ''; renderTitle(); }).catch(() => {});
})();
