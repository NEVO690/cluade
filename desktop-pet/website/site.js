// A mini version of the pet that lives in the page: walks, gets scared when dragged, falls and gets dizzy.
(function () {
  const canvas = document.getElementById('petCanvas');
  const stage = document.getElementById('stage');
  const speech = document.getElementById('speech');
  const ctx = canvas.getContext('2d');
  const sprite = new PetSprite();
  const S = 3, PW = 40 * S, PH = 48 * S, G = 2400;
  let W = 0, H = 0, floor = 0;
  const pet = { x: 120, y: 0, vx: 0, vy: 0, facing: 1, mode: 'idle', t: 0, tx: 0, phase: 0, thrown: false };
  let drag = null, sayUntil = 0;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  function resize() {
    const r = stage.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    W = r.width; H = r.height; floor = H - 44;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!pet.y || pet.mode !== 'air') pet.y = floor;
    pet.x = Math.min(Math.max(pet.x, 50), W - 50);
  }
  addEventListener('resize', resize); resize();

  function say(t, ms = 1800) { speech.textContent = t; speech.classList.remove('hidden'); sayUntil = performance.now() + ms; }
  function set(mode) { pet.mode = mode; pet.t = 0; }

  function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hit(p) { return Math.abs(p.x - pet.x) < PW * 0.4 && p.y < pet.y && p.y > pet.y - PH * 0.95; }

  canvas.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    if (!hit(p)) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { ox: pet.x - p.x, oy: pet.y - p.y, samples: [{ ...p, t: performance.now() }], moved: false, sx: p.x, sy: p.y };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pos(e);
    canvas.style.cursor = drag ? 'grabbing' : hit(p) ? 'grab' : 'default';
    if (!drag) return;
    if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) > 5) { drag.moved = true; set('drag'); say(pick(['אההה! תוריד אותי!', 'גבוה מדי! 😱', 'הצילו!!'])); }
    if (drag.moved) { pet.x = p.x + drag.ox; pet.y = p.y + drag.oy; }
    drag.samples.push({ ...p, t: performance.now() });
    if (drag.samples.length > 6) drag.samples.shift();
  });
  canvas.addEventListener('pointerup', () => {
    if (!drag) return;
    if (drag.moved) {
      const s = drag.samples, a = s[0], b = s[s.length - 1];
      const dt = Math.max(16, b.t - a.t) / 1000;
      pet.vx = Math.max(-2000, Math.min(2000, (b.x - a.x) / dt));
      pet.vy = Math.max(-2000, Math.min(2000, (b.y - a.y) / dt));
      pet.thrown = true; set('air');
    } else { set('wave'); say(pick(['היי! 👋', 'הורד אותי למחשב שלך! ☁️', 'לחץ על "הורד ל-Windows" 😄'])); }
    drag = null;
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    pet.t += dt;
    let face = 'normal', armL = 0.15, armR = 0.15, legMode = 'stand', lean = 0;
    switch (pet.mode) {
      case 'idle':
        if (pet.t > 2.5) { pet.tx = 60 + Math.random() * (W - 120); set('walk'); }
        if (Math.floor(now / 3000) % 4 === 0 && now % 3000 < 150) face = 'blink';
        break;
      case 'walk': {
        const d = Math.sign(pet.tx - pet.x); pet.facing = d || 1;
        pet.x += d * 90 * dt; legMode = 'walk'; pet.phase += dt * 11;
        if (Math.abs(pet.tx - pet.x) < 3) set(Math.random() < 0.3 ? 'wave' : 'idle');
        break;
      }
      case 'wave': face = 'happy'; armR = 2.1 + Math.sin(pet.t * 16) * 0.5; if (pet.t > 1.6) set('idle'); break;
      case 'drag':
        face = pet.t % 0.34 < 0.17 ? 'scared' : 'scared2'; legMode = 'flail'; pet.phase += dt * 24;
        armL = armR = 2.7 + Math.sin(pet.t * 22) * 0.3; lean = Math.sin(pet.t * 30) * 0.06; break;
      case 'air':
        pet.vy += G * dt; pet.x += pet.vx * dt; pet.y += pet.vy * dt;
        if (pet.x < 50) { pet.x = 50; pet.vx = Math.abs(pet.vx) * 0.5; }
        if (pet.x > W - 50) { pet.x = W - 50; pet.vx = -Math.abs(pet.vx) * 0.5; }
        face = 'scared'; legMode = 'flail'; pet.phase += dt * 20; armL = armR = 2.6;
        if (pet.y >= floor) {
          pet.y = floor;
          const hard = pet.vy > 1300;
          set(hard ? 'dizzy' : 'idle');
          if (hard) say(pick(['מסתובב לי הכל 😵', 'אוי הראש שלי...']));
        }
        break;
      case 'dizzy': face = 'dizzy'; lean = Math.sin(pet.t * 5) * 0.12; if (pet.t > 2.2) set('idle'); break;
    }
    ctx.clearRect(0, 0, W, H);
    if (pet.mode !== 'air' && pet.mode !== 'drag') {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(pet.x, floor, PW * 0.3, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
    const img = sprite.render({ face, armL, armR, legMode, legPhase: pet.phase, cursorOn: Math.floor(now / 530) % 2 === 0, bob: pet.mode === 'idle' && Math.floor(now / 600) % 2 ? 1 : 0 });
    ctx.save(); ctx.translate(pet.x, pet.y); ctx.rotate(lean); ctx.scale(pet.facing, 1);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(img, -PW / 2, -PH + 2 * S, PW, PH); ctx.restore();
    if (sayUntil) {
      if (now > sayUntil) { speech.classList.add('hidden'); sayUntil = 0; }
      speech.style.left = Math.min(Math.max(pet.x, 90), W - 90) + 'px'; speech.style.top = (pet.y - PH - 6) + 'px';
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setTimeout(() => say('היי! אני ענני ☁️', 2500), 600);
})();

// copy button for the Ollama install command
document.getElementById('copyCmd').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  try { await navigator.clipboard.writeText(document.getElementById('ollamaCmd').textContent); btn.textContent = 'הועתק ✓'; }
  catch (_) { getSelection().selectAllChildren(document.getElementById('ollamaCmd')); btn.textContent = 'סמן והעתק'; }
  setTimeout(() => { btn.textContent = 'העתק'; }, 1800);
});

// Show the newest released version next to the download button.
fetch('https://api.github.com/repos/nevo690/cluade/releases/latest')
  .then((r) => r.json())
  .then((j) => {
    const v = String(j.tag_name || '').replace(/^pet-v/, '').replace(/\.0$/, '');
    const el = document.getElementById('ver');
    if (v && el) el.textContent = `גרסה ${v} · Windows ו-Android`;
  })
  .catch(() => {});
