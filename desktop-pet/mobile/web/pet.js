/*
 * The pet in the phone app: lives in the sky strip above the chat.
 * Walks, sits, dances, falls asleep when ignored, waves when tapped, gets scared when
 * dragged and falls back down, and shows what the chat is doing (thinking, talking, listening).
 */
(function () {
  const sky = document.getElementById('sky');
  const canvas = document.getElementById('petCanvas');
  const ctx = canvas.getContext('2d');
  const bubble = document.getElementById('petBubble');
  const sprite = new PetSprite();
  const W = PetSprite.WIDTH, H = PetSprite.HEIGHT;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const now = () => performance.now() / 1000;

  let S = 3, vw = 0, vh = 0, dpr = 1, ground = 0;
  const pet = { x: 80, y: 0, vx: 0, vy: 0, facing: 1, mode: 'idle', t: 0, dur: 2, target: 0, face: 'normal', armL: 0.15, armR: 0.15, legMode: 'stand', legPhase: 0, bob: 0 };
  let external = 'idle', externalUntil = 0; // from the chat: thinking, talking, recording, love, sad
  let lastTouch = now();
  const particles = [];
  const clouds = Array.from({ length: 4 }, (_, i) => ({ x: rand(0, 400), y: rand(10, 60), s: rand(0.6, 1.3), v: rand(4, 10) * (i % 2 ? 1 : 0.7) }));

  function resize() {
    dpr = window.devicePixelRatio || 1;
    vw = sky.clientWidth; vh = sky.clientHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
    S = vh < 150 ? 2.5 : 3;
    ground = vh - 8;
    if (!pet.y) pet.y = ground;
    pet.x = clamp(pet.x, W * S / 2, vw - W * S / 2);
  }
  window.addEventListener('resize', resize);

  function setMode(mode, dur = 2) {
    pet.mode = mode; pet.t = 0; pet.dur = dur;
    if (mode === 'walk') { pet.target = rand(W * S / 2 + 6, vw - W * S / 2 - 50); pet.facing = pet.target > pet.x ? 1 : -1; }
  }

  // ------------------------------------------------------------------ speech bubble
  let bubbleUntil = 0;
  function say(text, ms = 2600) {
    bubble.textContent = text;
    bubble.classList.remove('hidden');
    placeBubble();
    bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = '';
    bubbleUntil = performance.now() + ms;
  }
  function placeBubble() {
    if (bubble.classList.contains('hidden')) return;
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    const headTop = pet.y - H * S + 6;
    let x = pet.x + (pet.x < vw / 2 ? W * S * 0.45 : -W * S * 0.45 - bw);
    let y = Math.max(4, headTop - bh * 0.2);
    x = clamp(x, 4, vw - bw - 4);
    bubble.style.left = Math.round(x) + 'px';
    bubble.style.top = Math.round(y) + 'px';
  }

  function hearts(n = 3) { for (let i = 0; i < n; i++) particles.push({ k: '💙', x: pet.x + rand(-30, 30), y: pet.y - H * S * 0.8, vy: -rand(30, 60), life: 1.4, age: 0 }); }
  function zz() { particles.push({ k: 'z', x: pet.x + 20 * pet.facing, y: pet.y - H * S * 0.85, vy: -18, life: 2, age: 0 }); }

  // ------------------------------------------------------------------ touch
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (Math.abs(x - pet.x) > W * S * 0.55 || y < pet.y - H * S || y > pet.y + 6) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, sx: x, sy: y, ox: pet.x, oy: pet.y, moved: false, at: now(), hist: [] };
    lastTouch = now();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) > 8) { drag.moved = true; setMode('drag', 99); say(['איי! תוריד אותי! 😱', 'אני מפחד גבהים!', 'וואו וואו וואו'][Math.floor(rand(0, 3))], 1500); }
    if (drag.moved) {
      pet.x = clamp(drag.ox + x - drag.sx, W * S / 2, vw - W * S / 2);
      pet.y = clamp(drag.oy + y - drag.sy, H * S * 0.9, ground);
      drag.hist.push({ t: now(), x: pet.x, y: pet.y });
      drag.hist = drag.hist.filter((p) => now() - p.t < 0.1);
    }
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.moved) {
      const h = d.hist;
      if (h.length > 1) { const a = h[0], b = h[h.length - 1]; const dt = Math.max(0.016, b.t - a.t); pet.vx = (b.x - a.x) / dt * 0.5; pet.vy = (b.y - a.y) / dt * 0.5; }
      setMode('fall', 9);
    } else tapped();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  let taps = 0, tapT = 0;
  function tapped() {
    const t = now();
    taps = t - tapT < 0.45 ? taps + 1 : 1;
    tapT = t;
    if (pet.mode === 'sleep') { setMode('wake', 1.2); say('אה? מה? הייתי ער! 😳'); return; }
    if (taps >= 2) { pet.vy = -380; setMode('fall', 9); hearts(2); say('יששש! 🎉', 1400); return; }
    setMode('wave', 1.6);
    say(['היי! 👋', 'מה נשמע? 😊', 'אני פה!', 'דגדגת אותי 🙈', 'רוצה לשאול אותי משהו?'][Math.floor(rand(0, 5))]);
  }

  // ------------------------------------------------------------------ behaviour
  function think(dt) {
    pet.t += dt;
    const t = pet.t;
    pet.armL = pet.armR = 0.15; pet.legMode = 'stand'; pet.bob = 0;
    let face = Math.sin(now() * 0.9) > 0.985 ? 'blink' : 'normal';

    switch (pet.mode) {
      case 'idle':
        pet.bob = Math.floor(now() * 2) % 2;
        if (t > pet.dur && external === 'idle') {
          if (now() - lastTouch > 50) { setMode('sleep', 999); break; }
          const r = Math.random();
          if (r < 0.5) setMode('walk', 9); else if (r < 0.7) setMode('sit', rand(3, 6)); else if (r < 0.82) setMode('dance', 3); else setMode('idle', rand(1.5, 3));
        }
        break;
      case 'walk': {
        const dir = Math.sign(pet.target - pet.x);
        pet.facing = dir || pet.facing;
        pet.x += dir * 55 * dt;
        pet.legMode = 'walk'; pet.legPhase += dt * 9; pet.bob = Math.floor(pet.legPhase / Math.PI) % 2;
        pet.armL = 0.2 + Math.sin(pet.legPhase) * 0.25; pet.armR = 0.2 - Math.sin(pet.legPhase) * 0.25;
        if (Math.abs(pet.target - pet.x) < 3 || t > pet.dur) setMode('idle', rand(1, 3));
        break;
      }
      case 'sit':
        pet.legMode = 'sit'; face = 'content';
        if (t > pet.dur) setMode('idle', 1);
        break;
      case 'dance':
        pet.bob = Math.floor(t * 6) % 2; face = 'happy';
        pet.armL = 1.6 + Math.sin(t * 12) * 0.6; pet.armR = 1.6 - Math.sin(t * 12) * 0.6;
        pet.facing = Math.floor(t * 3) % 2 ? 1 : -1;
        if (t > pet.dur) setMode('idle', 2);
        break;
      case 'wave':
        face = 'happy';
        pet.armR = 2.4 + Math.sin(t * 14) * 0.5;
        if (t > pet.dur) setMode('idle', 2);
        break;
      case 'sleep':
        pet.legMode = 'sit'; face = 'sleep';
        if (Math.random() < dt * 0.7) zz();
        if (external !== 'idle') setMode('wake', 1);
        break;
      case 'wake':
        face = 'surprised';
        if (t > pet.dur) setMode('idle', 1);
        break;
      case 'drag':
        face = Math.floor(t * 6) % 2 ? 'scared' : 'scared2';
        pet.legMode = 'flail'; pet.legPhase += dt * 20;
        pet.armL = pet.armR = 2.6 + Math.sin(t * 20) * 0.3;
        break;
      case 'fall':
        face = 'scared';
        pet.legMode = 'flail'; pet.legPhase += dt * 20;
        pet.vy += 1400 * dt;
        pet.x += pet.vx * dt; pet.y += pet.vy * dt;
        pet.vx *= 0.98;
        if (pet.x < W * S / 2 || pet.x > vw - W * S / 2) { pet.vx *= -0.6; pet.x = clamp(pet.x, W * S / 2, vw - W * S / 2); }
        if (pet.y >= ground) {
          pet.y = ground;
          if (pet.vy > 500) { pet.vy *= -0.35; } else { pet.vy = 0; pet.vx = 0; setMode(Math.random() < 0.5 ? 'dizzy' : 'idle', 1.6); }
        }
        break;
      case 'dizzy':
        face = 'dizzy';
        if (t > pet.dur) setMode('idle', 1);
        break;
    }

    // the chat decides the face while it is busy
    if (!['drag', 'fall'].includes(pet.mode)) {
      if (external === 'thinking') { face = 'thinking'; pet.armR = 2.0; }
      else if (external === 'talking') face = Math.floor(now() * 8) % 2 ? 'talkOpen' : 'talkClosed';
      else if (external === 'recording') { face = 'surprised'; pet.armL = pet.armR = 0.9; }
      else if (external === 'love' && now() < externalUntil) { face = 'love'; pet.bob = Math.floor(now() * 6) % 2; }
      else if (external === 'sad' && now() < externalUntil) face = 'sad';
      else if ((external === 'love' || external === 'sad') && now() >= externalUntil) external = 'idle';
      if (external !== 'idle' && ['walk', 'dance'].includes(pet.mode)) setMode('idle', 2);
    }
    pet.face = face;
  }

  // ------------------------------------------------------------------ drawing
  function drawCloud(x, y, s) {
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    for (const [dx, dy, r] of [[0, 0, 16], [18, -6, 20], [38, 0, 15], [20, 6, 16]]) { ctx.beginPath(); ctx.arc((x + dx * s) * dpr, (y + dy * s) * dpr, r * s * dpr, 0, Math.PI * 2); ctx.fill(); }
  }

  function draw(dt) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const c of clouds) { c.x += c.v * dt; if (c.x > vw + 60) c.x = -80; drawCloud(c.x, c.y, c.s); }

    const img = sprite.render({ face: pet.face, armL: pet.armL, armR: pet.armR, legMode: pet.legMode, legPhase: pet.legPhase, bob: pet.bob, cursorOn: Math.floor(now() * 2) % 2 === 0 });
    const w = W * S, h = H * S;
    // shadow
    const lift = clamp((ground - pet.y) / 120, 0, 1);
    ctx.fillStyle = `rgba(0,0,30,${0.25 * (1 - lift)})`;
    ctx.beginPath(); ctx.ellipse(pet.x * dpr, (ground + 2) * dpr, (w * 0.32) * (1 - lift * 0.5) * dpr, 5 * dpr, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(pet.x * dpr, pet.y * dpr);
    ctx.scale(pet.facing * dpr, dpr);
    ctx.drawImage(img, -w / 2, -h, w, h);
    ctx.restore();

    ctx.font = `${18 * dpr}px sans-serif`;
    ctx.textAlign = 'center';
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt; p.y += p.vy * dt;
      if (p.age > p.life) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = '#e8f0ff';
      ctx.fillText(p.k, p.x * dpr, p.y * dpr);
    }
    ctx.globalAlpha = 1;
  }

  let last = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    think(dt);
    draw(dt);
    if (!bubble.classList.contains('hidden')) { placeBubble(); if (performance.now() > bubbleUntil) bubble.classList.add('hidden'); }
    requestAnimationFrame(frame);
  }

  window.MobilePet = {
    start() { resize(); setMode('idle', 1); requestAnimationFrame(frame); },
    say,
    setState(s) {
      lastTouch = now();
      if (s === 'love' || s === 'sad') { external = s; externalUntil = now() + 2; if (s === 'love') hearts(4); return; }
      external = s || 'idle';
    },
    greet(name) { setMode('wave', 2); say(name ? `היי ${name}! 👋` : 'היי! 👋', 2500); },
  };
})();
