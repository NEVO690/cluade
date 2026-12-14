/*
 * Drives the installed Android app through its WebView (Chrome DevTools protocol over adb).
 * Results are printed as GitHub annotations.   node tools/e2e-android.js
 */
const { _android } = require(process.env.PW_CORE || 'playwright-core');
const { execSync } = require('child_process');
const enc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
const note = (level, title, msg) => console.log(`::${level} title=${title}::${enc(msg)}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (c) => execSync(`adb ${c}`, { encoding: 'utf8' }).trim();

(async () => {
  const [device] = await _android.devices();
  await device.shell('am start -n com.cloudpet.anani/.MainActivity');
  const webview = await device.webView({ pkg: 'com.cloudpet.anani' }, { timeout: 60000 });
  const page = await webview.page();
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

  // 1.15: the pet on the phone screen (over other apps)
  try {
    adb('shell appops set com.cloudpet.anani SYSTEM_ALERT_WINDOW allow');
    await page.click('#settingsBtn');
    await page.locator('#sOverlay').scrollIntoViewIfNeeded();
    await page.click('#sOverlay');
    await sleep(3500);
    const msg = await page.locator('#sOverlayMsg').innerText();
    const st0 = await page.evaluate(() => PhoneOverlay.status());
    const win = adb('shell dumpsys window windows').split('\n').filter((l) => /CloudPet (overlay|bubble)/.test(l)).map((l) => l.trim()).slice(0, 4);
    note(st0.running && win.length ? 'notice' : 'warning', 'Android: pet on the phone screen', `${msg}\nstatus ${JSON.stringify(st0)}\nwindows:\n${win.join('\n')}\nsky hidden: ${await page.evaluate(() => document.body.classList.contains('overlay-on'))}`);
    await page.click('#sClose');

    const trace = [];
    for (let i = 0; i < 8; i++) { const s = await page.evaluate(() => PhoneOverlay.status()); trace.push(`${s.mode} ${s.x},${s.y}`); await sleep(1000); }
    note('notice', 'Android overlay: moves on its own', trace.join('\n'));

    // pick it up and shake it, then let go
    // bring it out from behind the edge first (it may be peeking), then grab its middle
    await page.evaluate(() => PhoneOverlay.perform('sit'));
    await sleep(800);
    let s = await page.evaluate(() => PhoneOverlay.status());
    const cx = Math.max(5, s.x) + 30, cy = s.y + 45;
    adb(`shell input motionevent DOWN ${cx} ${cy}`);
    for (let i = 0; i < 26; i++) adb(`shell input motionevent MOVE ${cx + (i % 2 ? 140 : -140)} ${cy - 500 - (i % 3) * 20}`);
    const held = await page.evaluate(() => PhoneOverlay.status());
    adb(`shell input motionevent UP ${cx} ${cy - 500}`);
    await sleep(1500);
    const after = await page.evaluate(() => PhoneOverlay.status());
    note(held.mode === 'drag' && /dizzy|hurt|fall/.test(after.mode) ? 'notice' : 'warning', 'Android overlay: shaken', `while held: ${held.mode} ${held.x},${held.y}\nafter: ${after.mode} ${after.x},${after.y}`);

    // "/" command goes to the pet on the screen
    await sleep(5000);
    await page.fill('.cu-text', '/');
    await page.locator('.cu-cmd', { hasText: 'כואב' }).first().click();
    await sleep(600);
    const cmd = await page.evaluate(() => PhoneOverlay.status());
    note(cmd.mode === 'hurt' ? 'notice' : 'warning', 'Android overlay: / command', `mode after /hurt: ${cmd.mode}`);

    // stays on the screen when you leave the app
    adb('shell input keyevent 3');
    await sleep(3000);
    const homeWin = adb('shell dumpsys window windows').split('\n').filter((l) => /CloudPet overlay/.test(l)).length;
    const svc = /PetOverlayService/.test(adb('shell dumpsys activity services com.cloudpet.anani'));
    execSync('adb exec-out screencap -p > overlay-home.png');
    note(homeWin && svc ? 'notice' : 'warning', 'Android overlay: on the home screen', `overlay window: ${homeWin}, service running: ${svc}`);
    adb('shell am start -n com.cloudpet.anani/.MainActivity');
    await sleep(2500);

    // and goes away when turned off
    await page.click('#settingsBtn');
    await page.locator('#sOverlay').scrollIntoViewIfNeeded();
    await page.click('#sOverlay');
    await sleep(1500);
    const off = await page.evaluate(() => PhoneOverlay.status());
    const offWin = adb('shell dumpsys window windows').split('\n').filter((l) => /CloudPet overlay/.test(l)).length;
    note(!off.running && !offWin ? 'notice' : 'warning', 'Android overlay: turned off', `running: ${off.running}, windows: ${offWin}, sky back: ${!(await page.evaluate(() => document.body.classList.contains('overlay-on')))}`);
    await page.click('#sClose');
  } catch (e) { note('warning', 'Android overlay test failed', e.stack || String(e)); }

  const chats = await page.evaluate(() => PetStore.list().map((c) => `${c.title} (${c.count})`));
  note('notice', 'Android: chats', chats.join('\n'));
  note(errors.length ? 'warning' : 'notice', 'Android: console errors', errors.join('\n') || 'none');
  await device.screenshot({ path: 'android-screen.png' }).catch(() => {});
  await device.close();
})().catch((e) => { note('warning', 'Android E2E failed', e.stack || String(e)); });
