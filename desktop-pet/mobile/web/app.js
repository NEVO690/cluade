/*
 * ענני for Android: the shared chat screen + a pet in the sky + settings.
 * The brain is Ollama: on the user's own PC over home Wi-Fi, or Ollama's cloud with
 * the user's own API key (the key stays on the phone).
 */
(function () {
  const VERSION = '1.16';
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
  // the pet is either in the app's sky or on the phone screen (PhoneOverlay)
  const Overlay = window.PhoneOverlay || { supported: false, running: false, onChange() {}, say() {}, setState() {}, perform() {}, async start() { return 'unsupported'; }, async stop() {}, async status() { return {}; } };
  const petSay = (text, ms) => (Overlay.running ? Overlay.say(text, ms) : MobilePet.say(text, ms));
  const gear = document.createElement('button');
  gear.type = 'button'; gear.id = 'settingsBtn'; gear.className = 'cu-icon'; gear.title = 'הגדרות'; gear.setAttribute('aria-label', 'הגדרות');
  gear.innerHTML = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.5 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>';

  const host = {
    headerExtra: gear,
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
    onState: (s) => { MobilePet.setState(s); Overlay.setState(s); },
    commands: MobilePet.commands,
    runCommand: (cmd) => {
      if (document.activeElement) document.activeElement.blur();
      if (Overlay.running) { Overlay.perform(cmd); return true; }
      return MobilePet.perform(cmd);
    },
    afterReply: (text) => { if (text) petSay(text.length > 70 ? text.slice(0, 67) + '...' : text, 3500); },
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
    $('sUpdateMsg').textContent = '';
    $('sTestMsg').textContent = '';
    $('sOverlay').checked = !!s.overlay;
    $('sOverlaySize').value = s.overlaySize || '2.5';
    $('sOverlayMsg').textContent = Overlay.supported ? (Overlay.running ? `✅ ${s.petName || 'ענני'} מסתובב על המסך. הקשה כפולה עליו פותחת את הצ'אט.` : '') : 'זמין באפליקציית האנדרואיד.';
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
  gear.onclick = () => { fillSettings(); $('settings').classList.remove('hidden'); };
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
  // ------------------------------------------------------------------ the pet on the phone screen
  async function startOverlay(askPermission) {
    const s = Store.settings;
    const res = await Overlay.start({ scale: Number(s.overlaySize) || 2.5, name: s.petName || 'ענני', askPermission });
    const msg = $('sOverlayMsg');
    if (res === 'on') msg.textContent = `✅ ${s.petName || 'ענני'} על המסך! הקשה כפולה עליו פותחת את הצ'אט.`;
    else if (res === 'need-permission') msg.textContent = 'צריך לאשר "הצגה מעל אפליקציות אחרות" לענני, ואז לחזור לכאן. ⬅️';
    else if (res === 'unsupported') { msg.textContent = 'זמין באפליקציית האנדרואיד.'; $('sOverlay').checked = false; Store.setSettings({ overlay: false }); }
    else msg.textContent = 'משהו השתבש, נסה שוב.';
    return res;
  }
  $('sOverlay').addEventListener('change', async () => {
    const on = $('sOverlay').checked;
    Store.setSettings({ overlay: on });
    if (on) await startOverlay(true);
    else { await Overlay.stop(); $('sOverlayMsg').textContent = 'ענני חזר לגור בתוך האפליקציה ☁️'; }
  });
  $('sOverlaySize').addEventListener('change', () => {
    Store.setSettings({ overlaySize: $('sOverlaySize').value });
    if (Store.settings.overlay && Overlay.running) startOverlay(false);
  });
  Overlay.onChange((on) => {
    document.body.classList.toggle('overlay-on', on);
    window.dispatchEvent(new Event('resize'));
  });
  // back from the permission screen (or the app was reopened): put the pet back on the screen
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !Store.settings.overlay || !Overlay.supported) return;
    const st = await Overlay.status();
    if (!st.running && st.granted) startOverlay(false);
  });

  // ------------------------------------------------------------------ updates
  const RELEASES = 'https://api.github.com/repos/nevo690/cluade/releases/latest';
  const APK_URL = 'https://github.com/nevo690/cluade/releases/latest/download/CloudPet.apk';
  const newer = (a, b) => { // is version a newer than b? ("1.16" vs "1.15.0")
    const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
    return false;
  };
  async function checkUpdate() {
    const r = await nativeFetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const rel = await r.json();
    const latest = String(rel.tag_name || '').replace(/^pet-v/, '').replace(/\.0$/, '');
    const apk = (rel.assets || []).find((a) => /\.apk$/i.test(a.name));
    return { latest, url: (apk && apk.browser_download_url) || APK_URL, isNew: !!latest && newer(latest, VERSION) };
  }
  function showUpdate(u) {
    $('updateText').textContent = `🎉 יש גרסה חדשה של ענני: ${u.latest}`;
    $('updateLink').href = u.url;
    $('updateBar').classList.remove('hidden');
  }
  $('updateClose').onclick = () => { $('updateBar').classList.add('hidden'); Store.setSettings({ skipUpdate: $('updateText').textContent }); };
  $('sUpdate').onclick = async () => {
    const msg = $('sUpdateMsg');
    msg.textContent = 'בודק...';
    try {
      const u = await checkUpdate();
      if (u.isNew) { msg.innerHTML = ''; const a = document.createElement('a'); a.href = u.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `⬇️ הורד את גרסה ${u.latest}`; msg.appendChild(a); showUpdate(u); }
      else msg.textContent = `✅ יש לך את הגרסה האחרונה (${VERSION})`;
    } catch (e) { msg.textContent = 'לא הצלחתי לבדוק עכשיו. בדוק את האינטרנט.'; }
  };
  // quietly on start: a banner if there is a newer version
  setTimeout(() => checkUpdate().then((u) => {
    if (u.isNew && Store.settings.skipUpdate !== `🎉 יש גרסה חדשה של ענני: ${u.latest}`) showUpdate(u);
  }).catch(() => {}), 4000);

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
  if (Store.settings.overlay && Overlay.supported) startOverlay(false);

  function afterWelcome() {
    if (!Overlay.running) MobilePet.greet(Store.settings.userName);
    const s = Store.settings;
    if ((s.mode === 'pc' && !s.ollamaUrl) || (s.mode === 'cloud' && !s.apiKey)) setTimeout(() => petSay('בוא נחבר לי מוח: גלגל השיניים למעלה ⚙️', 4000), 2600);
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
