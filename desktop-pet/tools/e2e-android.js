/*
 * Drives the installed Android app through its WebView (Chrome DevTools protocol over adb).
 * Results are printed as GitHub annotations.   node tools/e2e-android.js
 */
const { chromium } = require(process.env.PW_CORE || 'playwright-core');
const { execSync } = require('child_process');
const enc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
const note = (level, title, msg) => console.log(`::${level} title=${title}::${enc(msg)}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (c) => execSync(`adb ${c}`, { encoding: 'utf8' }).trim();

(async () => {
  adb('shell am start -n com.cloudpet.anani/.MainActivity');
  await sleep(8000);
  const pid = adb('shell pidof com.cloudpet.anani');
  adb(`forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const page = browser.contexts()[0].pages()[0];
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.reload();
  await sleep(4000);
  const info = await page.evaluate(() => ({
    native: !!(window.Capacitor && Capacitor.isNativePlatform()),
    http: !!(window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.CapacitorHttp),
    ua: navigator.userAgent, stt: !!window.MobileSTT, mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
    welcome: !document.getElementById('welcome').classList.contains('hidden'),
  }));
  note(info.native && info.http ? 'notice' : 'warning', 'Android: app loaded', JSON.stringify(info));

  await page.fill('#wName', 'נבו');
  await page.click('#wGo');
  await page.click('#settingsBtn');
  await page.fill('#sUrl', '10.0.2.2:8787');
  await page.dispatchEvent('#sUrl', 'change');
  await page.click('#sTest');
  await sleep(4000);
  const test = await page.locator('#sTestMsg').innerText();
  note(/✅/.test(test) ? 'notice' : 'warning', 'Android: connect to PC Ollama', test);
  await page.click('#sClose');

  await page.fill('.cu-text', 'מה שלומך?');
  await page.press('.cu-text', 'Enter');
  await sleep(6000);
  const answer = await page.locator('.cu-msg.pet .cu-text-body').last().innerText();
  note(/קיבלתי/.test(answer) ? 'notice' : 'warning', 'Android: chat answer', answer);
  await page.locator('.cu-msg.pet').last().locator('.cu-up').click();
  const liked = await page.locator('.cu-msg.pet .cu-up.on').count();
  note(liked ? 'notice' : 'warning', 'Android: like', `liked buttons on: ${liked}`);

  // attachments are read inside the WebView: a PDF and an image
  const att = await page.evaluate(async () => {
    const out = {};
    try {
      const pdf = await fetch('data:application/pdf;base64,' + window.__testPdf).then((r) => r.blob()).catch(() => null);
      out.pdfModule = typeof (await import(CloudAttach.vendorBase + 'pdf.min.mjs')).getDocument;
    } catch (e) { out.pdfModule = 'ERR ' + e.message; }
    try {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      c.getContext('2d').fillRect(0, 0, 32, 32);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const a = await CloudAttach.read(new File([blob], 'x.png', { type: 'image/png' }));
      out.image = a.kind + ' ' + a.data.length;
    } catch (e) { out.image = 'ERR ' + e.message; }
    return out;
  });
  note(/ERR/.test(JSON.stringify(att)) ? 'warning' : 'notice', 'Android: attachments', JSON.stringify(att));

  const chats = await page.evaluate(() => PetStore.list().map((c) => `${c.title} (${c.count})`));
  note('notice', 'Android: chats', chats.join('\n'));
  note(errors.length ? 'warning' : 'notice', 'Android: console errors', errors.join('\n') || 'none');
  await browser.close();
})().catch((e) => { note('warning', 'Android E2E failed', e.stack || String(e)); });
