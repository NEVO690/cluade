/*
 * The pet in the phone app: lives in the sky strip above the chat.
 * Walks, sits, dances, falls asleep when ignored, waves when tapped, gets scared when
 * dragged and falls back down, gets dizzy and sick when shaken, and shows what the chat is
 * doing (thinking, talking, listening). MobilePet.perform(cmd) runs an action picked with "/".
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
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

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
  function stars(n = 1) { for (let i = 0; i < n; i++) particles.push({ k: '⭐', x: pet.x + rand(-26, 26), y: pet.y - H * S * 0.95, vy: -rand(10, 30), life: 0.8, age: 0 }); }
  function pains(n = 3) { for (let i = 0; i < n; i++) particles.push({ k: '💢', x: pet.x + rand(-34, 34), y: pet.y - rand(10, H * S * 0.8), vy: -rand(40, 80), life: 0.8, age: 0 }); }
  function zz() { particles.push({ k: 'z', x: pet.x + 20 * pet.facing, y: pet.y - H * S * 0.85, vy: -18, life: 2, age: 0 }); }

  // ------------------------------------------------------------------ touch
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (Math.abs(x - pet.x) > W * S * 0.55 || y < pet.y - H * S || y > pet.y + 6) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, sx: x, sy: y, ox: pet.x, oy: pet.y, moved: false, at: now(), hist: [], shake: { px: x, py: y, dx: 0, dy: 0, flips: [], level: 0, said: 0, saidAt: 0, last: 0 } };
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
      shakeCheck(drag.shake, x, y);
    }
  });
  // Shaking = the finger keeps flipping direction quickly.
  function shakeCheck(sh, x, y) {
    const t = now();
    for (const [k, v, pk] of [['dx', x - sh.px, 'px'], ['dy', y - sh.py, 'py']]) {
      if (Math.abs(v) > 6) {
        const dir = Math.sign(v);
        if (sh[k] && dir !== sh[k]) sh.flips.push(t);
        sh[k] = dir; sh[pk] = k === 'dx' ? x : y;
      }
    }
    sh.flips = sh.flips.filter((f) => t - f < 1.2);
    if (sh.flips.length < 4) return;
    sh.level = Math.min(12, sh.level + 0.1);
    sh.last = t;
    if (Math.random() < 0.3) stars(1);
    const lines = [
      [0.3, ['היי! מה אתה מטלטל אותי?! 😵', 'וואו וואו וואו!', 'תפסיק לנער!!']],
      [3, ['אני מרגיש בחילה... 🤢', 'הכל מסתובב לי! 😵‍💫', 'די!! אני לא שייק!']],
      [7, ['אני הולך להקיא!!! 🤮', 'הצילווו! המוח שלי מתערבב!', 'מספיק!!! 😭']],
    ];
    let stage = -1;
    lines.forEach(([min], i) => { if (sh.level >= min) stage = i; });
    if (stage >= sh.said && t - sh.saidAt > 0.9) { sh.said = stage + 1; sh.saidAt = t; say(pick(lines[stage][1]), 1600); }
  }

  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.moved) {
      const h = d.hist;
      if (h.length > 1) { const a = h[0], b = h[h.length - 1]; const dt = Math.max(0.016, b.t - a.t); pet.vx = (b.x - a.x) / dt * 0.5; pet.vy = (b.y - a.y) / dt * 0.5; }
      setMode('fall', 9);
      pet.shaken = d.shake.level;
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
      case 'drag': {
        const sh = drag && drag.shake;
        const shaking = sh && now() - sh.last < 0.35;
        face = shaking ? 'dizzy' : sh && sh.level > 3 ? 'sad' : Math.floor(t * 6) % 2 ? 'scared' : 'scared2';
        if (shaking) pet.facing = Math.floor(t * 14) % 2 ? 1 : -1;
        pet.legMode = 'flail'; pet.legPhase += dt * 20;
        pet.armL = pet.armR = 2.6 + Math.sin(t * 20) * 0.3;
        break;
      }
      case 'fall':
        face = 'scared';
        pet.legMode = 'flail'; pet.legPhase += dt * 20;
        pet.vy += 1400 * dt;
        pet.x += pet.vx * dt; pet.y += pet.vy * dt;
        pet.vx *= 0.98;
        if (pet.x < W * S / 2 || pet.x > vw - W * S / 2) { pet.vx *= -0.6; pet.x = clamp(pet.x, W * S / 2, vw - W * S / 2); }
        if (pet.y >= ground) {
          pet.y = ground;
          if (pet.hurtOnLand) {
            pet.hurtOnLand = false; pet.vy = 0; pet.vx = 0;
            setMode('hurt', 3); pains(6);
            say(pick(['אייייי! הרגליים שלי! 😭', 'אאוץ׳!! זה היה גבוה מדי!', 'אני חושב ששברתי משהו 🤕']), 2400);
          } else if (pet.vy > 500) { pet.vy *= -0.35; } else {
            pet.vy = 0; pet.vx = 0;
            const shaken = pet.shaken || 0; pet.shaken = 0;
            if (shaken >= 1) {
              setMode('dizzy', Math.min(6, 2 + shaken * 0.5));
              say(shaken > 6 ? pick(['אני לא מרגיש טוב בכלל... 🤢', 'למה עשית את זה?! 😵‍💫']) : pick(['העולם עוד מסתובב... 😵', 'וואו, איזה סחרחורת', 'אל תעשה את זה שוב!']), 2400);
            } else setMode(Math.random() < 0.5 ? 'dizzy' : 'idle', 1.6);
          }
        }
        break;
      case 'dizzy':
        face = 'dizzy';
        if (Math.random() < dt * 3) stars(1);
        if (pet.tremble && t < pet.tremble) { pet.facing = Math.floor(t * 16) % 2 ? 1 : -1; pet.legMode = 'flail'; pet.legPhase += dt * 20; }
        if (t > pet.dur) { pet.tremble = 0; setMode('idle', 1); }
        break;
      case 'hurt':
        face = Math.floor(t * 3) % 2 ? 'pain' : 'pain2';
        pet.legMode = 'sit'; pet.armL = pet.armR = 0.6;
        if (Math.random() < dt * 1.5) pains(1);
        if (t > pet.dur) setMode('idle', 1.5);
        break;
      case 'scared':
        face = Math.floor(t * 8) % 2 ? 'scared' : 'surprised';
        pet.armL = pet.armR = 2.8; pet.bob = Math.floor(t * 20) % 2;
        if (t > pet.dur) setMode('idle', 1);
        break;
      case 'mood':
        face = pet.moodFace; pet.bob = pet.moodFace === 'love' ? Math.floor(t * 6) % 2 : 0;
        if (pet.moodFace === 'love' && Math.random() < dt * 2) hearts(1);
        if (t > pet.dur) setMode('idle', 1);
        break;
      case 'stretch':
        face = t < 1.4 ? 'content' : 'normal';
        pet.armL = pet.armR = Math.min(3, t * 3);
        if (t > pet.dur) setMode('idle', 1);
        break;
      case 'peek': {
        // hide behind the side of the screen, peek out, wave, then come back
        const edge = pet.peekSide < 0 ? 0 : vw;
        const hidden = edge - pet.peekSide * -W * S * 0.7, out = edge - pet.peekSide * W * S * 0.15;
        pet.facing = -pet.peekSide;
        if (t < 0.6) { pet.x = hidden; face = 'normal'; }
        else if (t < 1.2) { pet.x = hidden + (out - hidden) * (t - 0.6) / 0.6; face = 'surprised'; }
        else if (t < 3.2) { pet.x = out; face = 'happy'; if (t > 2) pet.armR = 2.4 + Math.sin(t * 14) * 0.5; if (!pet.peekSaid) { pet.peekSaid = true; say(pick(['קוקו! 👀', 'מציץ... 👀', 'מצאת אותי! 🙈'])); } }
        else { pet.x = clamp(out - pet.peekSide * (t - 3.2) * 60, W * S / 2, vw - W * S / 2); pet.legMode = 'walk'; pet.legPhase += dt * 9; }
        if (t > 4.4) setMode('idle', 1.5);
        break;
      }
    }

    // the chat decides the face while it is busy
    if (!['drag', 'fall', 'hurt', 'peek', 'scared'].includes(pet.mode)) {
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
    get state() { return { x: pet.x, y: pet.y, h: H * S, mode: pet.mode, face: pet.face }; },
    greet(name) { setMode('wave', 2); say(name ? `היי ${name}! 👋` : 'היי! 👋', 2500); },
    commands: [
      ['wave', '👋', 'מנופף לשלום'], ['dance', '💃', 'רוקד'], ['jump', '🦘', 'קופץ'], ['peek', '👀', 'מציץ מהצד'],
      ['fall', '🪂', 'נופל מגובה (כואב!)'], ['hurt', '🤕', 'כואב לו'], ['shake', '🫨', 'מטולטל'], ['dizzy', '😵', 'מסוחרר'],
      ['scared', '😱', 'נבהל'], ['love', '💙', 'מתאהב'], ['sad', '😢', 'עצוב'], ['sit', '🪑', 'יושב'],
      ['sleep', '😴', 'נרדם'], ['stretch', '🙆', 'מתמתח'], ['walk', '🚶', 'הולך לטייל'],
    ].map(([cmd, icon, label]) => ({ cmd, icon, label })),
    perform(cmd) {
      lastTouch = now();
      external = 'idle';
      pet.tremble = 0;
      switch (cmd) {
        case 'wave': setMode('wave', 2); say(pick(['היי! 👋', 'שלום שלום!'])); break;
        case 'dance': setMode('dance', 5); say(pick(['🎶 לה לה לה 🎶', 'תסתכל על המהלכים! 💃'])); break;
        case 'jump': pet.vy = -420; setMode('fall', 9); say(pick(['יאהו!', 'וווי! ✨']), 1400); break;
        case 'peek': pet.peekSide = pet.x < vw / 2 ? -1 : 1; pet.peekSaid = false; setMode('peek', 5); break;
        case 'fall': pet.y = H * S * 0.9; pet.vy = 200; pet.vx = 0; pet.hurtOnLand = true; setMode('fall', 9); say('אוי לא... אני נופל!! 😱', 1300); break;
        case 'hurt': setMode('hurt', 3); pains(4); say(pick(['איייי! כואב לי! 😭', 'אאוץ׳! הרגל! 🤕', 'אוי אוי אוי...']), 2200); break;
        case 'shake': pet.tremble = 1.4; setMode('dizzy', 3.5); say(pick(['מישהו טלטל אותי! 😵‍💫', 'הכל מסתובב! 🫨']), 2000); break;
        case 'dizzy': setMode('dizzy', 3); say('אוי הראש שלי... 😵'); break;
        case 'scared': setMode('scared', 1.6); say(pick(['אההה! 😱', 'בהלה!! מה זה היה?!'])); break;
        case 'love': pet.moodFace = 'love'; setMode('mood', 3); hearts(6); say(pick(['אני אוהב אותך! 💙', 'לבבות בשבילך 🥰'])); break;
        case 'sad': pet.moodFace = 'sad'; setMode('mood', 3); say(pick(['אני קצת עצוב... 😢', 'מישהו יכול לחבק אותי? 🥺'])); break;
        case 'sit': setMode('sit', 8); break;
        case 'sleep': setMode('sleep', 999); say('לילה טוב... 😴', 1500); lastTouch = now() - 60; break;
        case 'stretch': setMode('stretch', 2.4); say('אהההה... 🙆', 1400); break;
        case 'walk': setMode('walk', 9); break;
        default: return false;
      }
      return true;
    },
  };
})();
