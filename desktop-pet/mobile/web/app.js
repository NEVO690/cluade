/*
 * ענני for Android: the shared chat screen + a pet in the sky + settings.
 * The brain is Ollama: on the user's own PC over home Wi-Fi, or Ollama's cloud with
 * the user's own API key (the key stays on the phone).
 */
(function () {
  const VERSION = '1.14';
  const $ = (id) => document.getElementById(id);
  const Store = window.PetStore;
  CloudAttach.vendorBase = new URL('vendor/', location.href).href;

  // ------------------------------------------------------------------ native HTTP (no CORS limits)
  const Http = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.CapacitorHttp;
  const isNative = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  function nativeFetch(url, opts = {}) {
    if (!Http || !isNative) return fetch(url, opts);
    const req = Http.request({
      url, method: opts.method || 'GET', headers: opts.headers || {},
      data: opts.body ? JSON.parse(opts.body) : undefined,
      responseType: 'text', connectTimeout: 15000, readTimeout: 600000,
    }).then((r) => {
      const text = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
      return { ok: r.status >= 200 && r.status < 300, status: r.status, body: null, text: async () => text, json: async () => JSON.parse(text) };
    }, (e) => { throw new Error('fetch failed: ' + (e && e.message || e)); });
    if (!opts.signal) return req;
    return Promise.race([req, new Promise((_, rej) => opts.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); }, { once: true }))]);
  }
  CloudBrain.setFetch(nativeFetch);

  // ------------------------------------------------------------------ chat
  const aborts = new Map();
  let factsCtrl = null;
  const host = {
    petName: () => Store.settings.petName || 'ענני',
    version: VERSION,
    listChats: () => Store.list(),
    getChat: (id) => Store.get(id),
    newChat: () => Store.create(),
    deleteChat: (id) => Store.remove(id),
    rate: ({ chatId, msgId, value }) => Store.rate(chatId, msgId, value),
    abort: (id) => { const c = aborts.get(id); if (c) c.abort(); },
    transcribe: (pcm) => (window.MobileSTT ? MobileSTT.transcribe(pcm, Store.settings.sttLanguage) : Promise.resolve({ error: 'זיהוי הדיבור עוד נטען, נסה שוב עוד רגע' })),
    onSttProgress: (cb) => { window.__sttProgress = cb; },
    onState: (s) => MobilePet.setState(s),
    commands: MobilePet.commands,
    runCommand: (cmd) => { if (document.activeElement) document.activeElement.blur(); return MobilePet.perform(cmd); },
    afterReply: (text) => { if (text) MobilePet.say(text.length > 70 ? text.slice(0, 67) + '...' : text, 3500); },
    errorText(code) {
      const pc = Store.settings.mode !== 'cloud';
      return {
        SETUP: 'עוד לא חיברנו לי מוח 🧠\nלחץ על גלגל השיניים למעלה ובחר: המחשב שלך (Ollama) או ענן Ollama.',
        NO_KEY: 'כדי להשתמש בענן של Ollama צריך מפתח API משלך.\nצור מפתח ב-ollama.com/settings/keys והדבק אותו בהגדרות.',
        NO_OLLAMA: pc
          ? 'לא הצלחתי להגיע למחשב שלך 🖥️\nבדוק שהמחשב דלוק ומחובר לאותו Wi-Fi, ושבהגדרות של CloudPet במחשב לחצת "אפשר חיבור מהטלפון".'
          : 'לא הצלחתי להגיע לענן של Ollama. בדוק שיש אינטרנט ונסה שוב.',
        NO_MODEL: pc ? `המודל "${Store.brain().model}" לא מותקן במחשב. פתח את CloudPet במחשב, הוא יוריד אותו לבד.` : `המודל "${Store.brain().model}" לא קיים בענן. בדוק את השם בהגדרות.`,
        UNAUTHORIZED: 'מפתח ה-API של Ollama לא תקין או לא פעיל. בדוק אותו בהגדרות.',
      }[code];
    },
    async chat({ id, chatId, text, attachments, voice, onChunk }) {
      const s = Store.settings;
      const b = Store.brain();
      if (s.mode === 'cloud' && !b.apiKey) return { ok: false, code: 'NO_KEY' };
      if (s.mode !== 'cloud' && !s.ollamaUrl.trim()) return { ok: false, code: 'SETUP' };
      if (factsCtrl) { factsCtrl.abort(); factsCtrl = null; }
      const chat = Store.get(chatId);
      const messages = CloudBrain.buildMessages({
        petName: s.petName, userName: s.userName, activity: 'טיילת על המסך של הטלפון', facts: s.facts,
        history: chat.messages, text, attachments, liked: Store.liked(),
      });
      const ctrl = new AbortController();
      aborts.set(id, ctrl);
      let reply = '';
      try {
        for await (const chunk of CloudBrain.chatStream({ url: b.url, model: b.model, apiKey: b.apiKey, messages, signal: ctrl.signal })) {
          reply += chunk;
          onChunk(chunk);
        }
        reply = reply.trim();
        if (!chat.messages.length) Store.rename(chat.id, CloudBrain.chatTitle(text, attachments));
        const [, petMsg] = Store.add(chat.id,
          { role: 'user', content: text || '', ...(attachments && attachments.length ? { attachments } : {}), ...(voice ? { voice } : {}) },
          { role: 'assistant', content: reply, rating: 0 });
        factsCtrl = new AbortController();
        CloudBrain.extractFacts({ url: b.url, model: b.model, apiKey: b.apiKey, userText: text || '', known: s.facts, signal: factsCtrl.signal })
          .then((facts) => { if (facts.length) Store.setSettings({ facts: [...new Set([...Store.settings.facts, ...facts])].slice(-30) }); });
        return { ok: true, reply, chatId: chat.id, msgId: petMsg.id };
      } catch (err) {
        const msg = String(err.message || err);
        let code = 'ERROR';
        if (err.name === 'AbortError') code = 'ABORTED';
        else if (/UNAUTHORIZED/.test(msg)) code = 'UNAUTHORIZED';
        else if (/MODEL_MISSING|not found/i.test(msg)) code = 'NO_MODEL';
        else if (/fetch failed|failed to connect|ECONNREFUSED|timeout|unable to resolve|network/i.test(msg)) code = 'NO_OLLAMA';
        return { ok: false, code, error: msg, partial: reply };
      } finally { aborts.delete(id); }
    },
  };

  // ------------------------------------------------------------------ settings
  const fields = { sName: 'userName', sPetName: 'petName', sUrl: 'ollamaUrl', sModelPc: 'modelPc', sKey: 'apiKey', sModelCloud: 'modelCloud', sLang: 'sttLanguage' };
  function fillSettings() {
    const s = Store.settings;
    for (const [id, k] of Object.entries(fields)) $(id).value = s[k] || '';
    showMode(s.mode);
    const st = Store.stats();
    $('sLearned').textContent = `${st.liked} תשובות שאהבת (ענני לומד מהן) · ${st.disliked} שלא אהבת · ${st.chats} שיחות`;
    $('sVersion').textContent = `ענני לאנדרואיד · גרסה ${VERSION}`;
    $('sTestMsg').textContent = '';
  }
  function showMode(mode) {
    for (const b of $('sMode').querySelectorAll('button')) b.classList.toggle('on', b.dataset.mode === mode);
    $('pcBox').classList.toggle('hidden', mode !== 'pc');
    $('cloudBox').classList.toggle('hidden', mode !== 'cloud');
  }
  function saveSettings() {
    const patch = {};
    for (const [id, k] of Object.entries(fields)) patch[k] = $(id).value.trim();
    if (patch.ollamaUrl && !/^https?:\/\//i.test(patch.ollamaUrl)) patch.ollamaUrl = 'http://' + patch.ollamaUrl;
    if (patch.ollamaUrl && !/:\d+\/?$/.test(patch.ollamaUrl)) patch.ollamaUrl = patch.ollamaUrl.replace(/\/+$/, '') + ':11434';
    patch.petName = patch.petName || 'ענני';
    Store.setSettings(patch);
    $('sUrl').value = Store.settings.ollamaUrl;
  }
  $('sMode').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    Store.setSettings({ mode: b.dataset.mode });
    showMode(b.dataset.mode);
  });
  for (const id of Object.keys(fields)) $(id).addEventListener('change', saveSettings);
  $('settingsBtn').onclick = () => { fillSettings(); $('settings').classList.remove('hidden'); };
  $('sClose').onclick = () => { saveSettings(); $('settings').classList.add('hidden'); ui.setTitle(); };
  $('sTest').onclick = async () => {
    saveSettings();
    const b = Store.brain();
    const msg = $('sTestMsg');
    if (Store.settings.mode === 'cloud' && !b.apiKey) { msg.textContent = 'צריך להדביק מפתח API קודם.'; return; }
    msg.textContent = 'בודק...';
    const st = await CloudBrain.status(b.url, b.apiKey);
    if (!st.running) { msg.textContent = '❌ לא הצלחתי להתחבר. ' + (Store.settings.mode === 'cloud' ? 'בדוק את האינטרנט.' : 'בדוק את הכתובת, שהמחשב דלוק ושאתם באותו Wi-Fi.'); return; }
    const want = b.model.includes(':') ? b.model : b.model + ':latest';
    const has = st.models.some((m) => m === want || m === b.model);
    msg.textContent = has || Store.settings.mode === 'cloud' ? `✅ מחובר! המודל: ${b.model}` : `⚠️ מחובר, אבל המודל "${b.model}" לא מותקן. מותקנים: ${st.models.slice(0, 5).join(', ') || 'אין'}`;
  };
  $('sExport').onclick = async () => {
    const text = Store.exportFeedback();
    if (!text) { $('sTestMsg').textContent = 'עוד אין לייקים לייצא.'; return; }
    try { await navigator.clipboard.writeText(text); $('sTestMsg').textContent = '✅ הועתק! אפשר להדביק בקובץ ולהשתמש בו לאימון.'; } catch (_) { $('sTestMsg').textContent = 'ההעתקה נכשלה'; }
  };
  $('sClear').onclick = () => {
    if (!confirm('למחוק את כל השיחות ואת מה שענני זוכר עליך?')) return;
    Store.clear();
    ui.reload();
    $('settings').classList.add('hidden');
  };

  // ------------------------------------------------------------------ start
  const ui = ChatUI.mount($('chat'), host);
  MobilePet.start();

  function afterWelcome() {
    MobilePet.greet(Store.settings.userName);
    const s = Store.settings;
    if ((s.mode === 'pc' && !s.ollamaUrl) || (s.mode === 'cloud' && !s.apiKey)) setTimeout(() => MobilePet.say('בוא נחבר לי מוח: גלגל השיניים למעלה ⚙️', 4000), 2600);
  }
  if (!Store.settings.userName) {
    $('welcome').classList.remove('hidden');
    $('wGo').onclick = () => {
      const n = $('wName').value.trim();
      if (!n) { $('wName').focus(); return; }
      Store.setSettings({ userName: n });
      $('welcome').classList.add('hidden');
      afterWelcome();
    };
  } else afterWelcome();
})();
