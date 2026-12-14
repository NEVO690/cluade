// Tiny JSON settings store kept in the user's AppData folder.
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULTS = {
  // account
  user: null, // { username, name, createdAt }
  // pet
  showPet: true,
  petName: 'ענני',
  petScale: 3,
  reactions: true, // react to windows / cursor on its own
  peekOnNewWindows: true,
  autoStart: true,
  // brain
  ollamaUrl: 'http://127.0.0.1:11434',
  heMigrated: false,
  model: 'gemma4:e2b', // best Hebrew of the small open models
  speakReplies: false,
  // voice
  sttModel: 'onnx-community/whisper-small',
  sttLanguage: 'he',
  sttUpgraded: false,
  hotkey: 'CommandOrControl+Shift+Space',
  // memory
  history: [],
  facts: [],
};

class Store {
  constructor() {
    this.file = path.join(app.getPath('userData'), 'settings.json');
    this.data = { ...DEFAULTS };
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = { ...DEFAULTS, ...raw };
    } catch (_) { /* first run */ }
    this.listeners = new Set();
  }

  get(key) { return key ? this.data[key] : { ...this.data }; }

  set(patch) {
    Object.assign(this.data, patch);
    this.save();
    for (const fn of this.listeners) fn(patch, this.data);
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    } catch (e) { console.error('settings save failed', e); }
  }

  // Settings that are safe to hand to renderers (history is sent separately).
  publicView() {
    const { history, ...rest } = this.data;
    return rest;
  }
}

module.exports = { Store, DEFAULTS };
