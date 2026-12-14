(function () {
  const api = window.cloudpet || window.cloudpetMock;
  const $ = (id) => document.getElementById(id);
  let settings = {};

  // ---------- little animated pet on the login screen
  const sprite = new PetSprite();
  const hero = $('heroPet').getContext('2d');
  hero.imageSmoothingEnabled = false;
  let heroT = 0;
  setInterval(() => {
    heroT += 1;
    const faces = ['normal', 'normal', 'normal', 'happy', 'normal', 'content'];
    const face = heroT % 20 === 0 ? 'blink' : faces[Math.floor(heroT / 12) % faces.length];
    const img = sprite.render({ face, cursorOn: heroT % 4 < 2, armR: face === 'happy' ? 2.5 + Math.sin(heroT) * 0.4 : 0.15 });
    hero.clearRect(0, 0, 160, 192);
    hero.drawImage(img, 0, 0, 160, 192);
  }, 130);

  // ---------- views
  function showView() {
    const logged = !!settings.user;
    $('login').classList.toggle('hidden', logged);
    $('main').classList.toggle('hidden', !logged);
    if (!logged) return;
    const u = settings.user;
    $('userName').textContent = u.name;
    $('userEmail').textContent = '@' + u.username;
    $('avatar').src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><rect width="44" height="44" fill="#4c6af0"/><text x="22" y="29" font-size="20" text-anchor="middle" fill="#fff">☁</text></svg>');
    fill();
  }

  const bools = ['showPet', 'reactions', 'peekOnNewWindows', 'autoStart', 'speakReplies'];
  const values = ['petName', 'petScale', 'model', 'sttLanguage', 'sttModel'];

  function fill() {
    for (const k of bools) $(k).checked = !!settings[k];
    for (const k of values) {
      const el = $(k);
      if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === String(settings[k]))) {
        const o = document.createElement('option'); o.value = o.textContent = settings[k]; el.appendChild(o);
      }
      if (document.activeElement !== el) el.value = settings[k];
    }
    $('showState').textContent = settings.showPet ? `${settings.petName} מסתובב לך על המסך` : `${settings.petName} נח בצד (מוסתר)`;
  }

  for (const k of bools) $(k).addEventListener('change', (e) => api.setSettings({ [k]: e.target.checked }));
  for (const k of values) {
    const ev = $(k).tagName === 'INPUT' && $(k).type !== 'range' ? 'input' : 'change';
    $(k).addEventListener(ev, (e) => {
      let v = e.target.value;
      if (k === 'petScale') v = Number(v);
      if (k === 'petName' && !v.trim()) return;
      api.setSettings({ [k]: v });
      if (k === 'model') refreshBrain();
    });
  }

  // ---------- account
  let tab = 'signup';
  const ERRORS = {
    NAME_REQUIRED: 'צריך למלא שם',
    BAD_USERNAME: 'שם משתמש: 3-24 תווים, אותיות, מספרים, נקודה או מקף',
    SHORT_PASSWORD: 'הסיסמה צריכה להיות לפחות 6 תווים',
    USERNAME_TAKEN: 'שם המשתמש הזה כבר תפוס. אולי כדאי להיכנס?',
    WRONG_LOGIN: 'שם משתמש או סיסמה שגויים',
  };
  function setTab(t) {
    tab = t;
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    $('nameField').classList.toggle('hidden', t !== 'signup');
    $('authBtn').textContent = t === 'signup' ? 'צור חשבון' : 'היכנס';
    $('fPass').autocomplete = t === 'signup' ? 'new-password' : 'current-password';
    $('loginMsg').textContent = '';
  }
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = { name: $('fName').value, username: $('fUser').value, password: $('fPass').value };
    $('authBtn').disabled = true;
    const r = tab === 'signup' ? await api.signUp(data) : await api.logIn(data);
    $('authBtn').disabled = false;
    if (r.ok) { $('fPass').value = ''; $('loginMsg').textContent = ''; return; }
    $('loginMsg').textContent = ERRORS[r.error] || r.error;
  });
  $('logoutBtn').addEventListener('click', () => api.logout());

  // ---------- brain (Ollama)
  async function refreshBrain() {
    const st = await api.brainStatus();
    const dot = $('ollamaDot'), txt = $('ollamaStatus');
    if (!st.running) {
      dot.className = 'dot bad';
      txt.innerHTML = 'Ollama לא מותקן או לא פועל. <button type="button" id="getOllama" class="primary-btn">התקן את Ollama</button>';
      $('getOllama').onclick = async () => {
        $('getOllama').disabled = true;
        await api.installOllama();
        txt.textContent = 'ההתקנה רצה בחלון PowerShell... כשתסתיים, החיבור יופיע כאן לבד.';
      };
      $('pullBtn').disabled = true;
      return;
    }
    const has = st.models.some((m) => m === settings.model || m === `${settings.model}:latest`);
    dot.className = has ? 'dot ok' : 'dot';
    txt.textContent = has ? `מחובר · ${settings.model} מוכן` : `מחובר · המודל ${settings.model} עוד לא הורד`;
    $('pullBtn').disabled = has;
    $('pullBtn').textContent = has ? 'המודל מותקן ✓' : 'הורד את המודל';
  }

  $('pullBtn').addEventListener('click', async () => {
    $('pullBtn').disabled = true;
    $('pullBar').classList.remove('hidden');
    const off = api.onPullProgress((p) => {
      const pct = p.total ? Math.round((p.completed / p.total) * 100) : 0;
      $('pullBar').firstElementChild.style.width = pct + '%';
      $('pullText').textContent = p.total ? `${pct}%` : (p.status || '');
    });
    const r = await api.pullModel(settings.model);
    off();
    $('pullBar').classList.add('hidden');
    $('pullText').textContent = r.ok ? 'הותקן!' : `שגיאה: ${r.error}`;
    refreshBrain();
  });

  async function refreshLearned() {
    const list = await api.listChats();
    const liked = await api.feedbackStats();
    $('learned').textContent = `${list.length} שיחות · ${liked.liked} תשובות שאהבת · ${liked.disliked} שלא אהבת`;
  }
  $('exportFb').addEventListener('click', async () => {
    const r = await api.exportFeedback();
    if (r.ok) $('exportFb').textContent = 'נשמר ✓';
    setTimeout(() => { $('exportFb').textContent = 'ייצוא נתוני אימון'; }, 2500);
  });

  async function refreshPhone() {
    const p = await api.phoneInfo();
    const addr = p.ips.map((ip) => `http://${ip}:11434`).join('  או  ') || 'לא נמצאה רשת';
    $('phoneBtn').textContent = p.enabled ? 'החיבור מהטלפון מופעל ✓' : 'אפשר חיבור מהטלפון';
    $('phoneInfo').innerHTML = '';
    const t = document.createElement('span');
    t.textContent = p.enabled
      ? `באפליקציה בטלפון: ⚙️ ← "המחשב שלי" ← כתובת המחשב: ${addr}`
      : 'הכפתור מגדיר את Ollama לקבל חיבורים מהרשת הביתית ומפעיל אותו מחדש. ייתכן ש-Windows ישאל אם לאפשר גישה ברשת: לחץ "אפשר" (רשת פרטית בלבד).';
    $('phoneInfo').appendChild(t);
  }
  $('phoneBtn').addEventListener('click', async () => {
    $('phoneBtn').disabled = true;
    $('phoneBtn').textContent = 'מגדיר...';
    await api.phoneEnable();
    setTimeout(async () => { $('phoneBtn').disabled = false; await refreshPhone(); refreshBrain(); }, 6000);
  });

  $('clearMem').addEventListener('click', async () => {
    await api.clearMemory();
    $('clearMem').textContent = 'נמחק ✓';
    setTimeout(() => { $('clearMem').textContent = 'שכח את השיחות והזיכרון'; }, 2000);
  });

  // ---------- boot
  api.onSettings((s) => { const was = !!settings.user; settings = s; if (was !== !!s.user) showView(); else fill(); });
  Promise.all([api.getSettings(), api.appInfo()]).then(([s, info]) => {
    settings = s;
    $('version').textContent = `גרסה ${info.version}`;
    refreshLearned(); refreshPhone();
    if (info.hasAccounts) setTab('login');
    showView();
    refreshBrain();
    setInterval(() => { if (!$('getOllama') || !$('getOllama').disabled) refreshBrain(); }, 8000);
  });
})();
