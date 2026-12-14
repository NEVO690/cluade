// Renders the Android launcher icons (dev tool, uses Playwright): mobile/res/mipmap-*/ic_launcher.png
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sizes = { 'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96, 'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192 };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('about:blank');
  await p.addScriptTag({ path: path.join(__dirname, '../../src/renderer/shared/sprite.js') });
  const out = await p.evaluate((sizes) => {
    const s = new PetSprite();
    const res = {};
    for (const [k, size] of Object.entries(sizes)) {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const ctx = c.getContext('2d');
      const r = size * 0.22;
      ctx.beginPath(); ctx.roundRect(0, 0, size, size, r); ctx.clip();
      const g = ctx.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#6f8cff'); g.addColorStop(1, '#3b55d6');
      ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = false;
      const img = s.render({ face: 'happy', cursorOn: true });
      const h = size * 0.78, w = h * 40 / 48;
      ctx.drawImage(img, (size - w) / 2, size * 0.12, w, h);
      res[k] = c.toDataURL('image/png');
    }
    return res;
  }, sizes);
  for (const [k, v] of Object.entries(out)) {
    const d = path.join(__dirname, '../res', k);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'ic_launcher.png'), Buffer.from(v.split(',')[1], 'base64'));
  }
  await b.close();
  console.log('android icons written');
})();
