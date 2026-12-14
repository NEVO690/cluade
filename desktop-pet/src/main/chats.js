// Conversations, kept in chats.json next to the settings (pictures make it too big for settings.json).
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const MAX_MESSAGES = 300;
const KEEP_FULL_MEDIA = 30; // older messages keep only the small preview of their pictures

class Chats {
  constructor() {
    this.file = path.join(app.getPath('userData'), 'chats.json');
    this.data = { chats: [], liked: [], disliked: [] };
    try { this.data = { ...this.data, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; } catch (_) { /* first run */ }
    this.timer = null;
  }

  save(now = false) {
    clearTimeout(this.timer);
    const write = () => {
      try {
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data));
        fs.renameSync(this.file + '.tmp', this.file);
      } catch (e) { console.error('chats save failed', e); }
    };
    if (now) write(); else this.timer = setTimeout(write, 300);
  }

  /** Brings the single chat of older versions over as the first conversation. */
  migrate(history) {
    if (this.data.chats.length || !history || !history.length) return;
    const chat = this.create('השיחה הקודמת');
    chat.messages = history.map((m) => ({ id: uid(), role: m.role, content: m.content, at: Date.now() }));
    this.save(true);
  }

  list() {
    return this.data.chats
      .map((c) => ({ id: c.id, title: c.title, updated: c.updated, count: c.messages.length }))
      .sort((a, b) => b.updated - a.updated);
  }

  get(id) { return this.data.chats.find((c) => c.id === id) || null; }

  create(title = 'שיחה חדשה') {
    const chat = { id: uid(), title, created: Date.now(), updated: Date.now(), messages: [] };
    this.data.chats.push(chat);
    this.save();
    return chat;
  }

  remove(id) {
    this.data.chats = this.data.chats.filter((c) => c.id !== id);
    this.save();
  }

  rename(id, title) {
    const c = this.get(id);
    if (c && title) { c.title = String(title).slice(0, 60); this.save(); }
  }

  /** Adds messages (user + answer) and trims heavy media from old ones. */
  add(id, ...msgs) {
    const c = this.get(id);
    if (!c) return [];
    const added = msgs.map((m) => ({ id: uid(), at: Date.now(), ...m }));
    c.messages.push(...added);
    if (c.messages.length > MAX_MESSAGES) c.messages = c.messages.slice(-MAX_MESSAGES);
    c.messages.slice(0, -KEEP_FULL_MEDIA).forEach((m) => {
      for (const a of m.attachments || []) { delete a.data; delete a.frames; if (a.text) a.text = a.text.slice(0, 2000); }
    });
    c.updated = Date.now();
    this.save();
    return added;
  }

  /** 👍 / 👎 on an answer. Liked answers become examples the brain learns from. */
  rate(chatId, msgId, value) {
    const c = this.get(chatId);
    if (!c) return false;
    const i = c.messages.findIndex((m) => m.id === msgId);
    if (i < 0) return false;
    const m = c.messages[i];
    m.rating = m.rating === value ? 0 : value; // clicking again removes it
    const q = (c.messages.slice(0, i).reverse().find((x) => x.role === 'user') || {}).content || '';
    const pair = { q, a: m.content, at: Date.now() };
    this.data.liked = this.data.liked.filter((p) => !(p.q === q && p.a === m.content));
    this.data.disliked = this.data.disliked.filter((p) => !(p.q === q && p.a === m.content));
    if (q && m.rating === 1) this.data.liked.push(pair);
    if (q && m.rating === -1) this.data.disliked.push(pair);
    this.data.liked = this.data.liked.slice(-300);
    this.data.disliked = this.data.disliked.slice(-300);
    this.save();
    return m.rating;
  }

  liked() { return this.data.liked; }

  /** Training data from the user's ratings (for training/finetune.py). */
  exportFeedback() {
    const lines = [];
    for (const p of this.data.liked) lines.push(JSON.stringify({ type: 'liked', prompt: p.q, answer: p.a }));
    for (const p of this.data.disliked) {
      const good = this.data.liked.find((l) => l.q === p.q);
      lines.push(JSON.stringify(good ? { type: 'pair', prompt: p.q, chosen: good.a, rejected: p.a } : { type: 'disliked', prompt: p.q, answer: p.a }));
    }
    return lines.join('\n') + (lines.length ? '\n' : '');
  }

  clear() { this.data.chats = []; this.save(true); }
}

module.exports = { Chats, uid };
