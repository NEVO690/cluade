/*
 * Local accounts: sign up with a name, username and password.
 * Accounts live in the user's AppData folder; passwords are never stored,
 * only a salted scrypt hash.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');

const file = () => path.join(app.getPath('userData'), 'accounts.json');

function load() {
  try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (_) { return { users: {} }; }
}
function save(db) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(db, null, 2));
}
const norm = (u) => String(u || '').trim().toLowerCase();
const hash = (password, salt) => crypto.scryptSync(String(password), salt, 64).toString('hex');

function publicUser(u) { return { username: u.username, name: u.name, createdAt: u.createdAt }; }

function signUp({ name, username, password }) {
  const key = norm(username);
  name = String(name || '').trim();
  if (!name) throw new Error('NAME_REQUIRED');
  if (!/^[a-z0-9._֐-׿-]{3,24}$/i.test(key)) throw new Error('BAD_USERNAME');
  if (String(password || '').length < 6) throw new Error('SHORT_PASSWORD');
  const db = load();
  if (db.users[key]) throw new Error('USERNAME_TAKEN');
  const salt = crypto.randomBytes(16).toString('hex');
  db.users[key] = { username: String(username).trim(), name, salt, hash: hash(password, salt), createdAt: new Date().toISOString() };
  save(db);
  return publicUser(db.users[key]);
}

function signIn({ username, password }) {
  const u = load().users[norm(username)];
  if (!u) throw new Error('WRONG_LOGIN');
  const a = Buffer.from(hash(password, u.salt), 'hex');
  const b = Buffer.from(u.hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('WRONG_LOGIN');
  return publicUser(u);
}

function hasAccounts() { return Object.keys(load().users).length > 0; }

module.exports = { signUp, signIn, hasAccounts };
