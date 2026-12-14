const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, globalShortcut, session, shell, dialog } = require('electron');
const path = require('path');
const { Store } = require('./store');
const { WindowWatcher } = require('./windowWatcher');
const accounts = require('./accounts');
const { Chats } = require('./chats');
const brain = require('../renderer/shared/brain');

// One copy at a time. If another copy is already running (it lives in the tray even
// with its window closed), tell it our version: an older copy quits so this one,
// freshly installed, can take over a moment later.
const gotLock = app.requestSingleInstanceLock({ version: app.getVersion() });
if (!gotLock) {
  if (process.argv.includes('--handoff')) { app.quit(); process.exit(0); }
  app.whenReady().then(() => setTimeout(() => {
    app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--handoff').concat('--handoff') });
    app.exit(0);
  }, 2500));
}
app.setAppUserModelId('com.cloudpet.app');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, '..', 'assets');
let store;
let chats;
let petWin = null;
let settingsWin = null;
let sttWin = null;
let tray = null;
let quitting = false;
const watcher = new WindowWatcher();
const sttPending = new Map();
const chatAborts = new Map();

// ---------------------------------------------------------------- windows

function petDisplay() { return screen.getPrimaryDisplay(); }

function createPetWindow() {
  const d = petDisplay();
  const b = d.bounds;
  petWin = new BrowserWindow({
    x: b.x, y: b.y, width: b.width,
    height: b.height - 1, // a full-monitor topmost window makes Windows hide the taskbar
    transparent: true, frame: false, resizable: false, movable: false, minimizable: false,
    maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, focusable: true, show: false, backgroundColor: '#00000000',
    title: 'CloudPet',
    webPreferences: {
      preload: path.join(ROOT, 'preload', 'preload.js'),
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  petWin.setAlwaysOnTop(true, 'screen-saver');
  petWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  petWin.setIgnoreMouseEvents(true, { forward: true });
  petWin.loadFile(path.join(ROOT, 'renderer', 'pet', 'index.html'));
  petWin.once('ready-to-show', () => { if (shouldShowPet()) petWin.showInactive(); sendDisplay(); });
  petWin.on('closed', () => { petWin = null; });
}

function createSettingsWindow() {
  if (settingsWin) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 460, height: 720, minWidth: 420, minHeight: 560,
    title: 'CloudPet', autoHideMenuBar: true, backgroundColor: '#0d1230',
    icon: path.join(ASSETS, 'icon.png'),
    webPreferences: { preload: path.join(ROOT, 'preload', 'preload.js'), contextIsolation: true },
  });
  settingsWin.loadFile(path.join(ROOT, 'renderer', 'settings', 'index.html'));
  settingsWin.on('close', (e) => {
    if (!quitting && store.get('user')) { e.preventDefault(); settingsWin.hide(); }
  });
  settingsWin.on('closed', () => { settingsWin = null; if (!store.get('user')) app.quit(); });
}

function createSttWindow() {
  sttWin = new BrowserWindow({
    show: false, width: 200, height: 200, skipTaskbar: true,
    webPreferences: { preload: path.join(ROOT, 'preload', 'preload.js'), backgroundThrottling: false, contextIsolation: true },
  });
  sttWin.loadFile(path.join(ROOT, 'renderer', 'stt', 'stt.html'));
  sttWin.on('closed', () => { sttWin = null; });
}

function shouldShowPet() { return !!store.get('user') && store.get('showPet'); }

function applyPetVisibility() {
  if (!petWin) return;
  if (shouldShowPet()) { if (!petWin.isVisible()) petWin.showInactive(); }
  else petWin.hide();
  rebuildTrayMenu();
}

function broadcast(channel, payload) {
  for (const w of [petWin, settingsWin]) if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
}

// ---------------------------------------------------------------- display + windows feed

function sendDisplay() {
  if (!petWin) return;
  const d = petDisplay();
  const b = d.bounds;
  if (petWin) petWin.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height - 1 });
  petWin.webContents.send('pet:display', {
    width: b.width, height: b.height,
    floor: d.workArea.y + d.workArea.height - b.y,
    left: d.workArea.x - b.x, right: d.workArea.x + d.workArea.width - b.x,
  });
}

function onSnapshot(snap) {
  if (!petWin || petWin.isDestroyed()) return;
  const d = petDisplay();
  const b = d.bounds;
  const toDip = (w) => {
    let r = { x: w.x, y: w.y, width: w.r - w.x, height: w.b - w.y };
    if (process.platform === 'win32') r = screen.screenToDipRect(null, r);
    return { id: String(w.h), x: r.x - b.x, y: r.y - b.y, w: r.width, h: r.height, max: !!w.m };
  };
  const wins = snap.w.map(toDip).filter((w) => w.x + w.w > 0 && w.x < b.width && w.y + w.h > 0 && w.y < b.height);
  const fg = wins.find((w) => w.id === String(snap.fg)) || null;
  const fullscreen = !!fg && fg.x <= 1 && fg.y <= 1 && fg.w >= b.width - 2 && fg.h >= b.height - 2;
  petWin.webContents.send('pet:windows', { wins, fg: fg ? fg.id : null, fullscreen });
}

// ---------------------------------------------------------------- tray

function rebuildTrayMenu() {
  if (!tray) return;
  const loggedIn = !!store.get('user');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `${store.get('petName')} ☁️`, enabled: false },
    { type: 'separator' },
    { label: 'הצג חיית מחמד', type: 'checkbox', checked: store.get('showPet'), enabled: loggedIn,
      click: (i) => store.set({ showPet: i.checked }) },
    { label: 'דבר איתי', enabled: loggedIn && store.get('showPet'), click: () => petWin && petWin.webContents.send('pet:openChat', { listen: false }) },
    { label: 'הגדרות', click: () => createSettingsWindow() },
    { type: 'separator' },
    { label: 'יציאה', click: () => { quitting = true; app.quit(); } },
  ]));
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(ASSETS, 'tray.png'));
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('CloudPet');
  tray.on('click', () => createSettingsWindow());
  rebuildTrayMenu();
}

function registerHotkey() {
  globalShortcut.unregisterAll();
  const key = store.get('hotkey');
  if (!key) return;
  try {
    globalShortcut.register(key, () => {
      if (shouldShowPet() && petWin) petWin.webContents.send('pet:openChat', { listen: true });
    });
  } catch (e) { console.warn('hotkey failed', e.message); }
}

function applyAutoStart() {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: !!store.get('autoStart'), args: ['--hidden'] });
}

// ---------------------------------------------------------------- IPC

function registerIpc() {
  // pet overlay
  ipcMain.on('pet:ignoreMouse', (_e, ignore) => {
    if (petWin) petWin.setIgnoreMouseEvents(!!ignore, { forward: true });
  });
  ipcMain.on('pet:focus', () => { if (petWin) { petWin.focus(); petWin.webContents.focus(); } });
  ipcMain.on('pet:blur', () => { if (petWin) petWin.blur(); });
  ipcMain.handle('pet:requestDisplay', () => sendDisplay());

  // settings
  ipcMain.handle('settings:get', () => store.publicView());
  ipcMain.handle('settings:set', (_e, patch) => {
    const allowed = ['showPet', 'petName', 'petScale', 'reactions', 'peekOnNewWindows', 'autoStart', 'ollamaUrl',
      'model', 'speakReplies', 'sttModel', 'sttLanguage', 'hotkey'];
    const clean = {};
    for (const k of allowed) if (k in patch) clean[k] = patch[k];
    store.set(clean);
    return store.publicView();
  });
  ipcMain.handle('memory:clear', () => { store.set({ history: [], facts: [] }); chats.clear(); return true; });
  ipcMain.handle('app:info', () => ({ version: app.getVersion().replace(/\.0$/, ''), hasAccounts: accounts.hasAccounts(), platform: process.platform }));
  ipcMain.handle('app:openExternal', (_e, url) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });

  // accounts (local)
  const authResult = (fn) => (_e, data) => {
    try {
      const user = fn(data || {});
      store.set({ user });
      return { ok: true, user };
    } catch (e) { return { ok: false, error: e.message }; }
  };
  ipcMain.handle('auth:signup', authResult(accounts.signUp));
  ipcMain.handle('auth:login', authResult(accounts.signIn));
  ipcMain.handle('auth:logout', () => { store.set({ user: null }); return true; });

  // brain
  ipcMain.handle('brain:status', () => brain.status(store.get('ollamaUrl')));
  // Runs Ollama's official Windows installer in a visible PowerShell window (user clicks the button).
  ipcMain.handle('brain:installOllama', () => {
    if (process.platform !== 'win32') { shell.openExternal('https://ollama.com/download'); return { ok: true, external: true }; }
    const { spawn } = require('child_process');
    spawn('cmd.exe', ['/c', 'start', 'CloudPet - Ollama', 'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-NoExit',
      '-Command', 'irm https://ollama.com/install.ps1 | iex'], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    return { ok: true };
  });
  ipcMain.handle('brain:pull', async (e, model) => {
    try {
      await brain.pull(store.get('ollamaUrl'), model || store.get('model'), (p) => e.sender.send('brain:pullProgress', p));
      return { ok: true };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  // conversations
  const latestChat = () => chats.list()[0] || chats.create();
  ipcMain.handle('chats:list', () => chats.list());
  ipcMain.handle('chats:get', (_e, id) => chats.get(id) || chats.get(latestChat().id));
  ipcMain.handle('chats:new', () => chats.create());
  ipcMain.handle('chats:delete', (_e, id) => { chats.remove(id); return chats.list(); });
  ipcMain.handle('chats:rate', (_e, { chatId, msgId, value }) => chats.rate(chatId, msgId, value));
  ipcMain.handle('feedback:stats', () => ({ liked: chats.data.liked.length, disliked: chats.data.disliked.length }));
  // Let the phone app use this PC's Ollama over the home network.
  const lanIps = () => Object.values(require('os').networkInterfaces()).flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address)).map((n) => n.address);
  const phoneEnabled = () => {
    if (/^0\.0\.0\.0/.test(process.env.OLLAMA_HOST || '')) return true;
    if (process.platform !== 'win32') return false;
    try { return /0\.0\.0\.0/.test(require('child_process').execSync('reg query HKCU\\Environment /v OLLAMA_HOST', { encoding: 'utf8', windowsHide: true })); } catch (_) { return false; }
  };
  ipcMain.handle('phone:info', () => ({ ips: lanIps(), enabled: phoneEnabled() }));
  ipcMain.handle('phone:enable', () => {
    if (process.platform !== 'win32') return { ok: false };
    const ps = [
      "[Environment]::SetEnvironmentVariable('OLLAMA_HOST','0.0.0.0:11434','User')",
      "Get-Process 'ollama*' -ErrorAction SilentlyContinue | Stop-Process -Force",
      'Start-Sleep 1',
      "$app = Join-Path $env:LOCALAPPDATA 'Programs\\Ollama\\ollama app.exe'",
      "if (Test-Path $app) { $env:OLLAMA_HOST='0.0.0.0:11434'; Start-Process $app } else { $env:OLLAMA_HOST='0.0.0.0:11434'; Start-Process ollama -ArgumentList serve -WindowStyle Hidden }",
    ].join('; ');
    require('child_process').spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    return { ok: true };
  });
  ipcMain.handle('feedback:export', async () => {
    const r = await dialog.showSaveDialog({ defaultPath: path.join(app.getPath('documents'), 'cloudpet-feedback.jsonl'), filters: [{ name: 'JSONL', extensions: ['jsonl'] }] });
    if (r.canceled || !r.filePath) return { ok: false };
    require('fs').writeFileSync(r.filePath, chats.exportFeedback());
    return { ok: true, path: r.filePath, liked: chats.liked().length };
  });
  ipcMain.on('brain:abort', (_e, id) => { const c = chatAborts.get(id); if (c) c.abort(); });
  // background fact-learning must never make the next question wait for the model
  let factsCtrl = null;
  let lastWarm = 0;
  // Download the chosen model by itself when Ollama is running but the model is missing.
  let pulling = null;
  const ensureModel = async () => {
    if (pulling) return pulling;
    const url = store.get('ollamaUrl'), model = store.get('model');
    const st = await brain.status(url);
    const want = model.includes(':') ? model : `${model}:latest`;
    if (!st.running || st.models.includes(want)) return true;
    pulling = brain.pull(url, model, () => {}).then(() => true, () => false).finally(() => { pulling = null; lastWarm = 0; warm(); });
    return pulling;
  };
  const warm = async () => {
    if (Date.now() - lastWarm < 5 * 60 * 1000 || !store.get('user')) return;
    lastWarm = Date.now();
    await ensureModel();
    if (!pulling) brain.warmup(store.get('ollamaUrl'), store.get('model'));
  };
  ipcMain.on('brain:warmup', warm);
  setTimeout(warm, 4000);
  store.onChange((patch) => { if ('model' in patch || 'user' in patch) { lastWarm = 0; warm(); } });

  ipcMain.handle('brain:chat', async (e, { id, chatId, text, attachments, voice, activity }) => {
    if (factsCtrl) { factsCtrl.abort(); factsCtrl = null; }
    lastWarm = Date.now();
    const s = store.get();
    const user = s.user || {};
    let chat = chats.get(chatId) || chats.create();
    const messages = brain.buildMessages({
      petName: s.petName, userName: (user.name || '').split(' ')[0], activity, facts: s.facts,
      history: chat.messages, text, attachments, liked: chats.liked(),
    });
    const ctrl = new AbortController();
    chatAborts.set(id, ctrl);
    let reply = '';
    try {
      for await (const chunk of brain.chatStream({ url: s.ollamaUrl, model: s.model, messages, signal: ctrl.signal })) {
        reply += chunk;
        e.sender.send('brain:chunk', { id, chunk });
      }
      reply = reply.trim();
      if (!chat.messages.length) chats.rename(chat.id, brain.chatTitle(text, attachments));
      const [userMsg, petMsg] = chats.add(chat.id,
        { role: 'user', content: text || '', ...(attachments && attachments.length ? { attachments } : {}), ...(voice ? { voice } : {}) },
        { role: 'assistant', content: reply, rating: 0 });
      // learn about the user in the background
      factsCtrl = new AbortController();
      brain.extractFacts({ url: s.ollamaUrl, model: s.model, userText: text || '', known: s.facts, signal: factsCtrl.signal }).then((facts) => {
        const merged = [...new Set([...store.get('facts'), ...facts])].slice(-30);
        if (merged.length !== store.get('facts').length) store.set({ facts: merged });
      });
      return { ok: true, reply, chatId: chat.id, title: chats.get(chat.id).title, userMsgId: userMsg.id, msgId: petMsg.id };
    } catch (err) {
      const msg = String(err.message || err);
      let code = 'ERROR';
      if (/fetch failed|ECONNREFUSED/i.test(msg)) code = 'NO_OLLAMA';
      else if (/MODEL_MISSING|not found/i.test(msg)) { code = 'NO_MODEL'; ensureModel(); }
      else if (err.name === 'AbortError') code = 'ABORTED';
      return { ok: false, code, error: msg, partial: reply };
    } finally {
      chatAborts.delete(id);
    }
  });

  // speech-to-text (runs Whisper in a hidden window so the pet never stutters)
  ipcMain.handle('stt:transcribe', (_e, audio) => new Promise((resolve) => {
    if (!sttWin) createSttWindow();
    const id = Math.random().toString(36).slice(2);
    sttPending.set(id, resolve);
    const s = store.get();
    const go = () => sttWin.webContents.send('stt:job', { id, audio, model: s.sttModel, language: s.sttLanguage });
    if (sttWin.webContents.isLoading()) sttWin.webContents.once('did-finish-load', go); else go();
  }));
  ipcMain.on('stt:result', (_e, { id, text, error }) => {
    const r = sttPending.get(id);
    if (r) { sttPending.delete(id); r({ text: text || '', error }); }
  });
  ipcMain.on('stt:progress', (_e, p) => { if (petWin) petWin.webContents.send('stt:progress', p); });
}

// ---------------------------------------------------------------- lifecycle

app.whenReady().then(() => {
  if (!gotLock) return;
  store = new Store();
  chats = new Chats();
  chats.migrate(store.get('history'));
  // better voice messages in Hebrew: the larger Whisper model and Hebrew instead of guessing
  if (!store.get('sttUpgraded')) store.set({ sttUpgraded: true, sttModel: 'onnx-community/whisper-small', ...(store.get('sttLanguage') === 'auto' ? { sttLanguage: 'he' } : {}) });
  // Qwen keeps "thinking out loud" in English; move existing users to Gemma 4 once (better Hebrew).
  if (!store.get('heMigrated')) store.set({ heMigrated: true, ...(/^qwen/i.test(store.get('model')) ? { model: 'gemma4:e2b' } : {}) });

  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'media'));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media');

  registerIpc();
  createPetWindow();
  createSttWindow();
  createTray();
  registerHotkey();
  applyAutoStart();

  watcher.on('snapshot', onSnapshot);
  watcher.start();

  screen.on('display-metrics-changed', sendDisplay);
  screen.on('display-added', sendDisplay);
  screen.on('display-removed', sendDisplay);

  // Keep the overlay above the taskbar after the user clicks it.
  setInterval(() => { if (petWin && petWin.isVisible()) petWin.setAlwaysOnTop(true, 'screen-saver'); }, 4000);

  store.onChange((patch) => {
    if ('user' in patch || 'showPet' in patch) applyPetVisibility();
    if ('hotkey' in patch) registerHotkey();
    if ('autoStart' in patch) applyAutoStart();
    if ('petName' in patch) rebuildTrayMenu();
    broadcast('settings:changed', store.publicView());
  });

  const startedHidden = process.argv.includes('--hidden');
  if (!store.get('user') || !startedHidden) createSettingsWindow();
});

if (process.env.CLOUDPET_DEBUG) {
  app.on('web-contents-created', (_e, wc) => {
    wc.on('console-message', (_ev, level, message, line, source) => console.log(`[renderer:${level}] ${message} (${source}:${line})`));
    wc.on('preload-error', (_ev, p, err) => console.log('[preload-error]', p, err));
  });
}

app.on('second-instance', (_e, _argv, _cwd, data) => {
  if (data && data.version && data.version !== app.getVersion()) { quitting = true; watcher.stop(); app.quit(); return; }
  if (store) createSettingsWindow();
});
app.on('before-quit', () => { quitting = true; watcher.stop(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', (e) => { if (!quitting) e.preventDefault(); });
