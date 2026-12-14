// Assembles the phone app's web files (www/) from mobile/web + the code shared with the Windows app.
const fs = require('fs');
const path = require('path');
const M = path.join(__dirname, '..');
const ROOT = path.join(M, '..');
const www = path.join(M, 'www');
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, 'shared'), { recursive: true });
fs.mkdirSync(path.join(www, 'vendor'), { recursive: true });
fs.cpSync(path.join(M, 'web'), www, { recursive: true });
for (const f of ['sprite.js', 'brain.js', 'examples-he.js', 'attach.js', 'chatui.js', 'chatui.css']) {
  fs.copyFileSync(path.join(ROOT, 'src/renderer/shared', f), path.join(www, 'shared', f));
}
const vendor = path.join(ROOT, 'src/vendor');
if (!fs.existsSync(vendor)) throw new Error('run "npm install" in desktop-pet first (it creates src/vendor)');
for (const f of fs.readdirSync(vendor)) fs.copyFileSync(path.join(vendor, f), path.join(www, 'vendor', f));
fs.copyFileSync(path.join(ROOT, 'assets/pet-256.png'), path.join(www, 'pet-256.png'));
console.log('www ready');
