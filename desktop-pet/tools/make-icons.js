// Renders the pet sprite into the app/tray icons (dev tool, uses Playwright).
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('about:blank');
  await p.addScriptTag({ path: path.join(__dirname, '../src/renderer/shared/sprite.js') });
  const out = await p.evaluate(() => {
    const s = new PetSprite();
    const make = (size, face, pad) => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
      const img = s.render({ face, cursorOn: true });
      const h = size - pad * 2, w = h * 40 / 48;
      ctx.drawImage(img, (size - w) / 2, pad, w, h);
      return c.toDataURL('image/png');
    };
    return { icon: make(512, 'normal', 16), tray: make(32, 'normal', 0), tray2x: make(64, 'normal', 0), og: make(256, 'happy', 8) };
  });
  const fs = require('fs');
  for (const [k, v] of Object.entries(out)) {
    const name = { icon: 'icon.png', tray: 'tray.png', tray2x: 'tray@2x.png', og: 'pet-256.png' }[k];
    fs.writeFileSync(path.join(__dirname, '../assets', name), Buffer.from(v.split(',')[1], 'base64'));
  }
  await b.close();
  console.log('icons written');
})();
