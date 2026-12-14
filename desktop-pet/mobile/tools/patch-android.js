// After "npx cap add android": permissions, version, app icon.
const fs = require('fs');
const path = require('path');
const M = path.join(__dirname, '..');
const A = path.join(M, 'android/app');
const version = require('../package.json').version; // e.g. 1.13.0
const [maj, min] = version.split('.').map(Number);

// microphone for voice messages; plain http for the PC on the home network
const mf = path.join(A, 'src/main/AndroidManifest.xml');
let x = fs.readFileSync(mf, 'utf8');
for (const p of ['android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS']) {
  if (!x.includes(p)) x = x.replace('</manifest>', `    <uses-permission android:name="${p}" />\n</manifest>`);
}
if (!x.includes('usesCleartextTraffic')) x = x.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
fs.writeFileSync(mf, x);

// version shown in Android's app info
const gradle = path.join(A, 'build.gradle');
let g = fs.readFileSync(gradle, 'utf8');
g = g.replace(/versionCode \d+/, `versionCode ${maj * 1000 + min}`).replace(/versionName "[^"]*"/, `versionName "${maj}.${min}"`);
fs.writeFileSync(gradle, g);

// app icon: the pet (plain PNG icons instead of the default adaptive Capacitor icon)
const res = path.join(A, 'src/main/res');
fs.rmSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true, force: true });
for (const d of fs.readdirSync(path.join(M, 'res'))) {
  const src = path.join(M, 'res', d, 'ic_launcher.png');
  const dst = path.join(res, d);
  fs.mkdirSync(dst, { recursive: true });
  for (const n of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) fs.copyFileSync(src, path.join(dst, n));
}
console.log(`android patched: version ${maj}.${min}`);
