/*
 * End-to-end check on a real Windows machine (runs in GitHub Actions after the build).
 * Starts the packaged app, signs up, opens Notepad and records what the pet does,
 * where speech bubbles first appear, and what the chat answers in Hebrew.
 * Results are printed as GitHub annotations (::notice / ::warning).
 *
 *   node tools/e2e-win.js dist/win-unpacked/CloudPet.exe [model]
 */
const { _electron } = require(process.env.PW_CORE || 'playwright-core');
const { spawn, execSync } = require('child_process');

const exe = process.argv[2];
const model = process.argv[3] || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const enc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
function note(level, title, msg) { console.log(`::${level} title=${title}::${enc(msg)}`); }

async function findWin(app, part, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const w = app.windows().find((p) => p.url().includes(part));
    if (w) return w;
    await sleep(300);
  }
  throw new Error(`window ${part} not found`);
}

async function main() {
  const app = await _electron.launch({ executablePath: exe, env: { ...process.env, CLOUDPET_DEBUG: '1' }, timeout: 90000 });
  app.process().stdout.on('data', (d) => process.stdout.write(`[app] ${d}`));
  app.process().stderr.on('data', (d) => process.stdout.write(`[app:err] ${d}`));

  const settings = await findWin(app, '/settings/');
  await settings.waitForLoadState('domcontentloaded');
  const info = await settings.evaluate(() => window.cloudpet.appInfo());
  const signup = await settings.evaluate(() => window.cloudpet.signUp({ name: 'נבו', username: 'tester', password: 'secret123' }));
  note(signup.ok ? 'notice' : 'warning', 'Sign up', `version ${info.version}: ${JSON.stringify(signup)}`);
  if (model) await settings.evaluate((m) => window.cloudpet.setSettings({ model: m }), model);

  const pet = await findWin(app, '/pet/');
  await pet.waitForFunction(() => window.PetCore && window.PetCore.debug, null, { timeout: 30000 });

  // Record every mode change and the first frame of every bubble.
  await pet.evaluate(() => {
    const rec = (window.__rec = { modes: [], bubbles: [] });
    let lastMode = null, lastText = null;
    const t0 = performance.now();
    const loop = () => {
      const d = PetCore.debug();
      const t = Math.round(performance.now() - t0);
      if (d.mode !== lastMode) { rec.modes.push(`${t}ms ${d.mode} x=${Math.round(d.x)} y=${Math.round(d.y)}${d.clip ? ' clip=' + JSON.stringify(d.clip) : ''}`); lastMode = d.mode; }
      const text = d.bubble ? d.bubble.text : null;
      if (text && text !== lastText) {
        const dx = Math.round(d.bubble.x - d.x), dy = Math.round(d.y - d.h - d.bubble.y);
        rec.bubbles.push({ t, text, bx: Math.round(d.bubble.x), by: Math.round(d.bubble.y), px: Math.round(d.x), headY: Math.round(d.y - d.h), dx, dy });
      }
      lastText = text;
      requestAnimationFrame(loop);
    };
    loop();
  });

  await sleep(8000);
  let d = await pet.evaluate(() => PetCore.debug());
  note('notice', 'Before Notepad', `mode=${d.mode} x=${Math.round(d.x)} y=${Math.round(d.y)} snapshots=${d.snapshots} windows=${d.wins}`);

  // ---- open a new window and see whether the pet goes to peek at it
  const before = await pet.evaluate(() => window.__rec.modes.length);
  const np = spawn('notepad.exe', [], { detached: true, stdio: 'ignore' });
  np.unref();
  await sleep(15000);
  const modes = await pet.evaluate((n) => window.__rec.modes.slice(n), before);
  d = await pet.evaluate(() => PetCore.debug());
  const peeked = modes.some((m) => / peek /.test(m));
  note(peeked ? 'notice' : 'warning', peeked ? 'Peek: OK' : 'Peek: did NOT peek',
    `snapshots=${d.snapshots} windows=${d.wins}\n${modes.join('\n') || '(no mode changes)'}`);
  try { execSync('taskkill /F /IM notepad.exe', { stdio: 'ignore' }); } catch (_) { /* ignore */ }

  // ---- a bubble on demand, to check it starts at the pet
  await pet.evaluate(() => PetCore.say('בדיקה 123', 3000));
  await sleep(1500);
  const bubbles = await pet.evaluate(() => window.__rec.bubbles);
  const bad = bubbles.filter((b) => Math.abs(b.dx) > 200 || b.dy < -10 || b.dy > 220);
  note(bad.length ? 'warning' : 'notice', bad.length ? 'Bubbles: some start away from the pet' : 'Bubbles: all start at the pet',
    bubbles.map((b) => `${b.t}ms "${b.text}" bubble=(${b.bx},${b.by}) pet=(${b.px},${b.headY}) dx=${b.dx} gapY=${b.dy}`).join('\n') || '(no bubbles)');

  // ---- chat in Hebrew through the real app
  if (model) {
    await pet.evaluate(() => PetChat.open());
    await sleep(1000);
    const title = await pet.evaluate(() => document.querySelector('#chat .cu-title').textContent);
    note('notice', 'Chat title', title);
    for (const q of ['היי, מה שלומך היום?', 'ספר לי בדיחה קצרה', 'מה אתה יודע לעשות?']) {
      const n = await pet.evaluate(() => document.querySelectorAll('#chat .cu-msg').length);
      const t0 = Date.now();
      await pet.fill('#chat .cu-text', q);
      await pet.press('#chat .cu-text', 'Enter');
      // wait until the answer stops growing
      let last = '', stable = 0;
      while (Date.now() - t0 < 240000 && stable < 4) {
        await sleep(1000);
        const cur = await pet.evaluate((k) => [...document.querySelectorAll('#chat .cu-msg.pet .cu-text-body')].slice(-1).map((e) => e.textContent).join(' | '), n);
        const typing = await pet.evaluate(() => !!document.querySelector('#chat .cu-msg.typing'));
        stable = cur && cur === last && !typing ? stable + 1 : 0;
        last = cur;
      }
      const heb = (last.match(/[֐-׿]/g) || []).length, lat = (last.match(/[A-Za-z]/g) || []).length;
      await pet.locator('#chat .cu-msg.pet').last().locator('.cu-up').click().catch(() => {});
      note(heb > lat * 3 ? 'notice' : 'warning', `Chat (${model})`, `Q: ${q}\nA (${Math.round((Date.now() - t0) / 1000)}s, hebrew=${heb} latin=${lat}): ${last}`);
    }
  }

  if (model) {
    const chats = await pet.evaluate(() => window.cloudpet.listChats());
    note('notice', 'Chats', chats.map((c) => `${c.title} (${c.count})`).join('\n'));
  }
  await app.close().catch(() => {});
}

main().catch((e) => { note('warning', 'E2E failed', e.stack || String(e)); process.exit(0); });
