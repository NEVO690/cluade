/*
 * The living pet: physics, moods, reactions and the behaviour state machine.
 * Runs inside a transparent, click-through window that covers the screen.
 */
(function () {
  const api = window.cloudpet || window.cloudpetMock;
  const sprite = new PetSprite();
  const SW = PetSprite.WIDTH, SH = PetSprite.HEIGHT;
  const GRAVITY = 2600;

  const petCanvas = document.getElementById('pet');
  const petCtx = petCanvas.getContext('2d', { willReadFrequently: true });
  const fxCanvas = document.getElementById('fx');
  const fxCtx = fxCanvas.getContext('2d');
  const bubbleEl = document.getElementById('bubble');

  // ------------------------------------------------------------------ state
  let settings = { petName: 'ענני', petScale: 3, reactions: true, peekOnNewWindows: true, user: null };
  let S = 3; // pixel scale
  const view = { width: innerWidth, height: innerHeight, floor: innerHeight - 48, left: 0, right: innerWidth };
  let wins = [];
  let fullscreen = false;
  let knownWins = null;
  const newcomers = new Map(); // window id -> first time seen
  let lastPeekAt = -1e9;

  const mouse = { x: -999, y: -999, vx: 0, vy: 0, lastMove: performance.now(), samples: [] };
  let hovered = false, hoverTime = 0;
  let pressing = null; // pointer down on pet
  let lastClickAt = 0;
  let clickTimer = null;
  let lastInteraction = performance.now();

  const pet = {
    x: 260, y: 0, vx: 0, vy: 0, facing: 1,
    surface: { kind: 'floor' },
    mode: 'idle', t: 0, dur: 2,
    target: null, thrown: false,
    face: null, armL: 0.15, armR: 0.15, legMode: 'stand', legPhase: 0,
    lean: 0, alpha: 1, clip: null, squash: 1, squashV: 0,
    blinkAt: 2, blinking: 0,
    fallTop: 0, limp: 0, // fall damage: highest point of the current fall, seconds of limping left
    data: {},
  };

  const particles = [];
  let ignoring = true;

  // ------------------------------------------------------------------ helpers
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const petW = () => SW * S;
  const petH = () => SH * S;
  const halfBody = () => 15 * S;
  const now = () => performance.now();
  const firstName = () => {
    const u = settings.user;
    if (!u) return '';
    return (u.name || '').split(' ')[0];
  };
  const isNight = () => { const h = new Date().getHours(); return h >= 23 || h < 6; };

  function setMode(mode, dur = 0, data = {}) {
    pet.mode = mode; pet.t = 0; pet.dur = dur; pet.data = data;
    pet.face = null; pet.legMode = 'stand'; pet.armL = 0.15; pet.armR = 0.15;
    if (mode !== 'peek') { pet.clip = null; pet.lean = 0; }
  }

  function surfaceRange() {
    const hb = halfBody();
    if (pet.surface.kind === 'win') {
      const w = winById(pet.surface.id);
      if (w) return [w.x + hb * 0.7, w.x + w.w - hb * 0.7];
    }
    return [view.left + hb, view.right - hb];
  }

  function winById(id) { return wins.find((w) => w.id === id) || null; }

  // Is the top edge of window `w` at x visible (not covered by a window above it)?
  function topVisible(w, x) {
    const idx = wins.indexOf(w);
    for (let i = 0; i < idx; i++) {
      const o = wins[i];
      if (x >= o.x && x <= o.x + o.w && w.y + 4 >= o.y && w.y + 4 <= o.y + o.h) return false;
    }
    return true;
  }

  function isPlatform(w) {
    return !w.max && w.w >= 160 && w.y > 60 && w.y < view.floor - petH() * 0.6;
  }

  function onFloor() { return pet.surface.kind === 'floor'; }

  // ------------------------------------------------------------------ bubbles + particles
  let bubbleUntil = 0;
  function say(text, ms = 2200) {
    if (!text) return;
    bubbleEl.textContent = text;
    bubbleEl.classList.remove('hidden');
    bubbleUntil = now() + ms;
    positionBubble(); // place it at the pet before it is drawn, so it never flashes in the corner
    bubbleEl.style.animation = 'none'; void bubbleEl.offsetWidth; bubbleEl.style.animation = '';
  }
  function hideBubble() { bubbleEl.classList.add('hidden'); bubbleUntil = 0; }

  function spawn(type, x, y, extra = {}) {
    particles.push(Object.assign({ type, x, y, vx: 0, vy: 0, life: 1.2, age: 0 }, extra));
  }
  const headPos = () => ({ x: pet.x + Math.sin(pet.lean) * petH() * 0.7, y: pet.y - petH() * 0.75 });

  // ------------------------------------------------------------------ physics
  function startFall(vx = 0, vy = 0, thrown = false) {
    setMode('air');
    pet.vx = vx; pet.vy = vy; pet.thrown = thrown;
    pet.surface = { kind: 'air' };
    pet.fallTop = pet.y;
    pet.throwSpeed = thrown ? Math.hypot(vx, vy) : 0;
  }

  function planJump(tx, ty) {
    const h = pet.y - ty;
    const apex = Math.max(h, 0) + 70;
    const vy = -Math.sqrt(2 * GRAVITY * apex);
    const tUp = -vy / GRAVITY;
    const tDown = Math.sqrt((2 * Math.max(apex - h, 1)) / GRAVITY);
    return { vx: (tx - pet.x) / (tUp + tDown), vy };
  }

  function jumpTo(tx, ty) {
    setMode('crouch', 0.22, { tx, ty });
  }

  function findLanding(prevY, newY, x) {
    let best = null;
    if (settings.reactions) {
      for (const w of wins) {
        if (!isPlatform(w)) continue;
        if (x < w.x + 10 || x > w.x + w.w - 10) continue;
        if (prevY <= w.y + 1 && newY >= w.y && topVisible(w, x)) {
          if (!best || w.y < best.y) best = { kind: 'win', id: w.id, y: w.y };
        }
      }
    }
    if (!best && newY >= view.floor) best = { kind: 'floor', y: view.floor };
    return best;
  }

  function land(surf, impact) {
    pet.y = surf.y;
    pet.surface = surf.kind === 'win' ? { kind: 'win', id: surf.id } : { kind: 'floor' };
    pet.vx = 0; pet.vy = 0;
    pet.squashV = -Math.min(impact / 2500, 0.5) * 6;
    const wasThrown = pet.thrown;
    pet.thrown = false;
    // Fall damage: measured from the highest point of the fall, in pet heights,
    // so it feels the same at every pet size. Short hops never hurt.
    const drop = (surf.y - pet.fallTop) / petH();
    const severity = drop < 3 ? 0 : drop < 5 ? 1 : 2;
    if (severity) {
      pet.limp = Math.min(30, pet.limp + (severity === 1 ? rand(5, 8) : rand(12, 18)));
      pet.squashV = -6 - severity * 2;
      const h = headPos();
      for (let i = 0; i < 3 + severity * 2; i++) spawn('pain', pet.x + rand(-45, 45), pet.y - rand(5, 30), { vx: rand(-120, 120), vy: rand(-260, -120), life: 0.7 });
      spawn('pain', h.x + 30, h.y - 30, { life: 0.9, big: true });
    }
    const shaken = pet.shaken || 0;
    pet.shaken = 0;
    if (shaken >= 1 && !severity) {
      setMode('dizzy', Math.min(6, 2 + shaken * 0.5));
      say(shaken > 6 ? pick(['אני לא מרגיש טוב בכלל... 🤢', 'למה עשית את זה?! 😵‍💫']) : pick(['העולם עוד מסתובב... 😵', 'וואו, איזה סחרחורת', 'אל תעשה את זה שוב!']), 2400);
    } else if (wasThrown && impact > 1500 && pet.throwSpeed > 1200) {
      setMode('dizzy', 2.6);
      say(severity ? pick(['אוי הראש... וגם הרגליים! 😵', 'הכל כואב לי 🤕']) : pick(['אוי הראש שלי...', 'מסתובב לי הכל 😵', 'עוד פעם? לא!']));
    } else if (severity) {
      setMode('hurt', severity === 2 ? 3.2 : 2, { severity });
      say(severity === 2
        ? pick(['אייייי! הרגליים שלי! 😭', 'אאוץ׳!! זה היה גבוה מדי!', 'אני חושב ששברתי משהו 🤕'])
        : pick(['איי! הרגליים 😣', 'אאוץ׳... נחיתה כואבת', 'אוי אוי אוי 🦵']), 2400);
    } else if (wasThrown && impact > 700) {
      setMode('idle', 1.2);
      pet.face = 'sad';
      say(pick(['אאוץ׳!', 'היי! זה כאב 😤', 'פיו...']));
    } else {
      setMode('idle', rand(0.6, 1.5));
    }
  }

  // ------------------------------------------------------------------ behaviour choice
  function chooseNext() {
    const idleFor = (now() - lastInteraction) / 1000;
    if (settings.reactions && (idleFor > 240 || (isNight() && idleFor > 90)) && Math.random() < 0.6) {
      setMode('sleep', rand(30, 90));
      return;
    }
    const options = [
      ['walk', 34], ['idle', 18], ['look', 8], ['sit', 9],
    ];
    if (settings.reactions) {
      options.push(['stretch', 5], ['wave', 3]);
      if (pet.limp <= 0) options.push(['dance', 4]);
      else options.push(['sit', 14]); // rests the sore leg
      if (onFloor() && jumpCandidate() && pet.limp <= 0) options.push(['climb', 10]);
      if (pet.surface.kind === 'win') options.push(['hopDown', 9]);
      if (now() - mouse.lastMove < 10000) options.push(['visitCursor', 5]);
    }
    const total = options.reduce((s, o) => s + o[1], 0);
    let r = Math.random() * total;
    let choice = 'idle';
    for (const [name, w] of options) { if ((r -= w) <= 0) { choice = name; break; } }

    const [lo, hi] = surfaceRange();
    switch (choice) {
      case 'walk': {
        let tx = clamp(pet.x + rand(120, 420) * (Math.random() < 0.5 ? -1 : 1), lo, hi);
        if (Math.abs(tx - pet.x) < 40) tx = lo + Math.random() * (hi - lo);
        setMode('walk', 12, { tx });
        break;
      }
      case 'look': setMode('look', 2.4); break;
      case 'sit': setMode('sit', rand(4, 9)); break;
      case 'dance': setMode('dance', 4); break;
      case 'stretch': setMode('stretch', 2.2); break;
      case 'wave': setMode('wave', 1.6); if (Math.random() < 0.5) say(pick(['👋', 'היי!', `היי ${firstName()}!`.trim()])); break;
      case 'climb': {
        const w = jumpCandidate();
        if (!w) { setMode('idle', 1); break; }
        const tx = clamp(pet.x, w.x + 60, w.x + w.w - 60);
        if (Math.abs(tx - pet.x) > 260) setMode('walk', 10, { tx: clamp(tx + (pet.x < tx ? -180 : 180), lo, hi), then: 'climb' });
        else jumpTo(tx + rand(-30, 30), w.y);
        break;
      }
      case 'hopDown': {
        const w = winById(pet.surface.id);
        if (!w) { startFall(); break; }
        const toLeft = pet.x - w.x < w.x + w.w - pet.x;
        const edge = toLeft ? w.x - 40 : w.x + w.w + 40;
        setMode('walk', 10, { tx: clamp(edge, view.left + halfBody(), view.right - halfBody()), offEdge: true });
        break;
      }
      case 'visitCursor': {
        const tx = clamp(mouse.x, lo, hi);
        setMode('walk', 10, { tx, then: 'waveCursor' });
        break;
      }
      default: setMode('idle', rand(1.5, 4));
    }
  }

  function jumpCandidate() {
    const cands = wins.filter((w) => isPlatform(w) && view.floor - w.y < 650 && view.floor - w.y > 120 && topVisible(w, w.x + w.w / 2));
    if (!cands.length) return null;
    cands.sort((a, b) => Math.abs(a.x + a.w / 2 - pet.x) - Math.abs(b.x + b.w / 2 - pet.x));
    return cands[0];
  }

  // ------------------------------------------------------------------ window events
  let snapshotCount = 0;
  let fgId = null;
  function onWindowsUpdate(data) {
    snapshotCount++;
    fgId = data.fg;
    wins = data.wins || [];
    const wasFull = fullscreen;
    fullscreen = !!data.fullscreen;
    if (fullscreen !== wasFull) {
      document.body.classList.toggle('hidden-all', fullscreen);
      if (fullscreen) setIgnore(true);
    }

    // follow the window we are standing on
    if (pet.surface.kind === 'win' && pet.mode !== 'drag') {
      const w = winById(pet.surface.id);
      if (!w || !isPlatform(w)) {
        startFall(0, -150);
        if (!w) say(pick(['וואו! לאן החלון נעלם?!', 'אההה!', 'היי, הייתי שם!']), 1800);
      } else {
        const off = pet.surface.offX;
        if (off != null) pet.x = w.x + off;
        pet.y = w.y;
        if (pet.x < w.x - 5 || pet.x > w.x + w.w + 5) startFall();
      }
    }

    // detect windows that just appeared
    // Windows often shows a new window a moment before giving it focus, so remember
    // newcomers for 3 s and react once one of them is the focused window.
    const ids = new Set(wins.map((w) => w.id));
    const t = now();
    if (knownWins) for (const w of wins) if (!knownWins.has(w.id)) newcomers.set(w.id, t);
    for (const [id, seen] of newcomers) {
      if (t - seen > 3000 || !ids.has(id)) { newcomers.delete(id); continue; }
      if (id === data.fg) { newcomers.delete(id); onWindowOpened(id); break; }
    }
    knownWins = ids;
  }

  function onWindowOpened(id) {
    if (!settings.reactions || !settings.peekOnNewWindows || fullscreen) return;
    if (now() - lastPeekAt < 20000) return;
    if (['drag', 'chat', 'peek', 'air', 'crouch', 'dizzy'].includes(pet.mode)) return;
    lastPeekAt = now();
    // wait for the opening animation to settle, then use the final rectangle
    setTimeout(() => {
      const w = winById(id);
      if (!w || ['drag', 'chat', 'air', 'crouch'].includes(pet.mode)) return;
      startPeek(w);
    }, 700);
  }

  function startPeek(w) {
    const pw = petW();
    // A maximized window fills the screen, so the pet peeks in from behind the screen's edge instead.
    if (w.max || (w.x <= view.left + 4 && w.x + w.w >= view.right - 4)) {
      const side = pet.x < (view.left + view.right) / 2 ? 'left' : 'right';
      setMode('peek', 0, { id: w.id, side, phase: 'hide', pt: 0, screen: true });
      spawn('poof', pet.x, pet.y - petH() * 0.4, { life: 0.5 });
      for (let i = 0; i < 6; i++) spawn('poof', pet.x + rand(-30, 30), pet.y - rand(10, petH() * 0.6), { life: rand(0.3, 0.6), vx: rand(-80, 80), vy: rand(-80, 20) });
      return;
    }
    const roomLeft = w.x - view.left, roomRight = view.right - (w.x + w.w);
    let side = pet.x < w.x + w.w / 2 ? 'left' : 'right';
    if (side === 'left' && roomLeft < pw * 0.7) side = 'right';
    if (side === 'right' && roomRight < pw * 0.7) side = roomLeft >= pw * 0.7 ? 'left' : null;
    const tallEnough = Math.min(w.y + w.h, view.floor) - w.y > petH() * 0.95;
    if (!side || !tallEnough) {
      setMode('wave', 1.8);
      say(pick(['אה! חלון חדש 👀', 'מה פתחת שם?', 'וואו, מה זה?']));
      return;
    }
    setMode('peek', 0, { id: w.id, side, phase: 'hide', pt: 0 });
    spawn('poof', pet.x, pet.y - petH() * 0.4, { life: 0.5 });
    for (let i = 0; i < 6; i++) spawn('poof', pet.x + rand(-30, 30), pet.y - rand(10, petH() * 0.6), { life: rand(0.3, 0.6), vx: rand(-80, 80), vy: rand(-80, 20) });
  }

  function updatePeek(dt) {
    const d = pet.data;
    const w = winById(d.id);
    if (!d.screen && (!w || w.max)) { pet.alpha = 1; pet.clip = null; pet.lean = 0; startFall(); return; }
    d.pt += dt;
    const pw = petW();
    let edgeX, out, feetY;
    if (d.screen) {
      // hiding just past the screen edge, leaning in toward the middle
      edgeX = d.side === 'left' ? view.left : view.right;
      out = d.side === 'left' ? 1 : -1;
      feetY = view.floor;
    } else {
      edgeX = d.side === 'left' ? w.x : w.x + w.w;
      out = d.side === 'left' ? -1 : 1; // outward direction
      feetY = Math.min(w.y + w.h - 6, view.floor);
    }
    const insideX = edgeX - out * pw * 0.22;
    pet.facing = out;
    pet.clip = { side: out < 0 ? 'left' : 'right', x: edgeX }; // only the part past the edge shows

    switch (d.phase) {
      case 'hide':
        pet.alpha = 1 - ease(d.pt / 0.3);
        pet.squash = 1 - 0.3 * ease(d.pt / 0.3);
        if (d.pt > 0.35) { d.phase = 'lean'; d.pt = 0; pet.alpha = 1; pet.squash = 1; pet.surface = { kind: 'peek' }; }
        break;
      case 'lean':
        pet.x = insideX; pet.y = feetY;
        pet.lean = out * 0.5 * ease(d.pt / 0.9);
        pet.face = 'surprised';
        if (d.pt > 0.9) { d.phase = 'look'; d.pt = 0; }
        break;
      case 'look':
        pet.x = insideX; pet.y = feetY; pet.lean = out * 0.5;
        pet.face = d.pt < 0.5 ? 'normal' : 'happy';
        if (d.pt > 0.7) {
          d.phase = 'wave'; d.pt = 0;
          const n = firstName();
          say(pick(['היי! 👋', n ? `היי ${n}! 👋` : 'שלום! 👋', 'מה פתחת פה? 👀', 'אפשר להציץ? 😄']), 1900);
        }
        break;
      case 'wave':
        pet.x = insideX; pet.y = feetY; pet.lean = out * 0.5;
        pet.face = 'happy';
        pet.armR = 2.65 + Math.sin(d.pt * 16) * 0.4;
        if (d.pt > 1.7) { d.phase = 'out'; d.pt = 0; }
        break;
      case 'out': {
        const k = ease(d.pt / 0.8);
        pet.lean = out * 0.5 * (1 - k);
        pet.x = insideX + out * pw * 0.85 * k;
        pet.y = feetY;
        pet.legMode = 'walk'; pet.legPhase += dt * 12;
        pet.face = 'happy';
        if (d.pt > 0.8) {
          pet.clip = null; pet.lean = 0;
          const canHopUp = !d.screen && w && isPlatform(w) && w.y > 80 && Math.random() < 0.55;
          if (canHopUp) {
            pet.surface = { kind: 'air' };
            jumpTo(edgeX - out * rand(70, 140), w.y);
          } else if (pet.y < view.floor - 2) {
            startFall(out * 60, -200);
          } else {
            pet.surface = { kind: 'floor' };
            setMode('idle', 1.5);
          }
        }
        break;
      }
    }
  }

  // ------------------------------------------------------------------ main update
  function update(dt) {
    pet.t += dt;
    const t = pet.t;

    // blink timer
    pet.blinkAt -= dt;
    if (pet.blinkAt <= 0) { pet.blinking = 0.12; pet.blinkAt = rand(2, 5); }
    if (pet.blinking > 0) pet.blinking -= dt;

    // hover / petting
    if (hovered && !pressing) { hoverTime += dt; lastInteraction = now(); } else hoverTime = 0;
    const petted = hoverTime > 0.5 && ['idle', 'sit', 'walk', 'look'].includes(pet.mode);

    // injuries heal over time; petting makes them heal three times faster
    if (pet.limp > 0) {
      pet.limp = Math.max(0, pet.limp - dt * (petted ? 3 : 1));
      if (pet.limp === 0 && ['idle', 'walk', 'sit'].includes(pet.mode)) say(pick(['הרגל כבר לא כואבת! 💪', 'החלמתי! 😄']), 1600);
    }
    if (petted && pet.mode === 'walk') setMode('idle', 2);

    switch (pet.mode) {
      case 'idle':
        if (t > pet.dur && !petted) chooseNext();
        break;

      case 'walk': {
        const tx = pet.data.tx;
        const limping = pet.limp > 0;
        const dir = Math.sign(tx - pet.x);
        pet.facing = dir || pet.facing;
        pet.legMode = 'walk'; pet.legPhase += dt * (limping ? 6 : 11);
        // limping: the hurt leg barely carries weight, so the step is uneven
        const step = limping ? (Math.sin(pet.legPhase) > 0 ? 0.75 : 0.2) : 1;
        pet.x += dir * (75 + S * 8) * step * (limping ? 0.6 : 1) * dt;
        if (limping) {
          pet.lean = (Math.sin(pet.legPhase) > 0 ? 0.08 : -0.03) * dir;
          pet.face = Math.sin(pet.legPhase) > 0.9 ? 'pain' : 'sad';
          if (Math.random() < dt * 0.15) say(pick(['איי...', 'אוף, הרגל 😣', 'לאט לאט...']), 1200);
        }
        pet.armL = 0.15 + Math.sin(pet.legPhase) * 0.25; pet.armR = 0.15 - Math.sin(pet.legPhase) * 0.25;
        if (pet.surface.kind === 'win') {
          const w = winById(pet.surface.id);
          if (!w) { startFall(); break; }
          if (pet.x < w.x + 4 || pet.x > w.x + w.w - 4) { startFall(dir * 140, -120); break; }
        }
        if ((dir > 0 && pet.x >= tx) || (dir < 0 && pet.x <= tx) || dir === 0 || t > pet.dur) {
          pet.x = tx;
          const then = pet.data.then;
          if (then === 'climb') { const w = jumpCandidate(); if (w) jumpTo(clamp(pet.x, w.x + 60, w.x + w.w - 60), w.y); else setMode('idle', 1); }
          else if (then === 'waveCursor') { setMode('wave', 1.6); say(pick(['היי! 👋', 'מצאתי אותך 😄', 'מה אתה עושה?'])); }
          else setMode('idle', rand(1, 3.5));
        }
        break;
      }

      case 'look':
        pet.facing = t % 1.2 < 0.6 ? -1 : 1;
        pet.face = 'normal';
        if (t > pet.dur) setMode('idle', 1);
        break;

      case 'sit':
        pet.legMode = 'sit';
        pet.face = petted ? null : (t % 6 > 4.5 ? 'content' : null);
        if (t > pet.dur && !petted) setMode('idle', 0.8);
        break;

      case 'sleep':
        pet.legMode = 'sit'; pet.face = 'sleep';
        pet.data.z = (pet.data.z || 0) - dt;
        if (pet.data.z <= 0) { pet.data.z = 1.3; const h = headPos(); spawn('z', h.x + pet.facing * 30, h.y - 10, { vx: 18 * pet.facing, vy: -30, life: 2.2, size: rand(0.8, 1.3) }); }
        if (t > pet.dur) { setMode('stretch', 2.2); }
        break;

      case 'dance':
        pet.face = 'happy';
        pet.squash = 1 + Math.sin(t * 12) * 0.06;
        pet.armL = 1.8 + Math.sin(t * 10) * 0.9; pet.armR = 1.8 - Math.sin(t * 10) * 0.9;
        pet.facing = Math.sin(t * 5) > 0 ? 1 : -1;
        pet.legMode = 'walk'; pet.legPhase += dt * 9;
        pet.data.n = (pet.data.n || 0) - dt;
        if (pet.data.n <= 0) { pet.data.n = 0.5; const h = headPos(); spawn('note', h.x + rand(-40, 40), h.y - 20, { vy: -50, vx: rand(-20, 20), life: 1.4 }); }
        if (t > pet.dur) setMode('idle', 1);
        break;

      case 'stretch':
        pet.face = t < 1.4 ? 'content' : 'normal';
        pet.armL = pet.armR = 2.9 * ease(t / 0.6) * (t < 1.6 ? 1 : 1 - ease((t - 1.6) / 0.5));
        pet.squash = 1 + 0.08 * Math.sin(Math.min(t / 1.4, 1) * Math.PI);
        if (t > pet.dur) setMode('idle', 1);
        break;

      case 'wave':
        pet.face = 'happy';
        pet.facing = mouse.x < pet.x ? -1 : 1;
        pet.armR = 2.1 + Math.sin(t * 16) * 0.5;
        if (t > pet.dur) setMode('idle', 1.5);
        break;

      case 'startle':
        pet.face = 'surprised';
        pet.armL = pet.armR = 2.2;
        if (t > pet.dur) setMode('idle', 1);
        break;

      case 'crouch': {
        pet.squash = 1 - 0.2 * ease(t / pet.dur);
        pet.face = 'happy';
        if (t >= pet.dur) {
          const { tx, ty } = pet.data;
          const j = planJump(tx, ty);
          pet.squash = 1.15;
          setMode('air');
          pet.vx = j.vx; pet.vy = j.vy; pet.thrown = false;
          pet.fallTop = pet.y;
          pet.facing = Math.sign(j.vx) || pet.facing;
          pet.surface = { kind: 'air' };
        }
        break;
      }

      case 'air': {
        const prevY = pet.y;
        pet.fallTop = Math.min(pet.fallTop, pet.y);
        pet.vy += GRAVITY * dt;
        pet.x += pet.vx * dt;
        pet.y += pet.vy * dt;
        const hb = halfBody();
        if (pet.x < view.left + hb) { pet.x = view.left + hb; pet.vx = Math.abs(pet.vx) * 0.5; }
        if (pet.x > view.right - hb) { pet.x = view.right - hb; pet.vx = -Math.abs(pet.vx) * 0.5; }
        if (pet.y < petH()) { pet.y = petH(); pet.vy = Math.abs(pet.vy) * 0.3; }
        if (pet.thrown) {
          pet.face = t % 0.3 < 0.15 ? 'scared' : 'scared2';
          pet.legMode = 'flail'; pet.legPhase += dt * 20;
          pet.armL = pet.armR = 2.6 + Math.sin(t * 25) * 0.3;
          pet.lean = clamp(pet.vx / 3000, -0.4, 0.4);
        } else {
          pet.face = pet.data.startled ? 'surprised' : pet.vy < 0 ? 'happy' : 'surprised';
          pet.armL = pet.armR = pet.vy < 0 ? 2.4 : 1.6;
        }
        if (pet.vy > 0) {
          const surf = findLanding(prevY, pet.y, pet.x);
          if (surf) { pet.lean = 0; land(surf, pet.vy); }
        }
        break;
      }

      case 'drag': {
        const sh = pet.data.shake;
        const shaking = sh && now() - (sh.lastShake || 0) < 350;
        pet.face = shaking ? 'dizzy' : sh && sh.level > 3 ? 'sad' : t % 0.34 < 0.17 ? 'scared' : 'scared2';
        pet.legMode = 'flail'; pet.legPhase += dt * 24;
        pet.armL = 2.7 + Math.sin(t * 22) * 0.35; pet.armR = 2.7 - Math.sin(t * 22) * 0.35;
        pet.lean = clamp(-mouse.vx / 2500, -0.5, 0.5) + Math.sin(t * 30) * 0.05;
        if (shaking) pet.lean += Math.sin(t * 50) * 0.15;
        if (!pet.data.said && t > 0.6 && !(sh && sh.level > 0)) {
          pet.data.said = true;
          say(pick(['אההה! תוריד אותי!', 'גבוה מדי! 😱', 'אני מפחד גבהים!', 'הצילו!!', 'לאן אתה לוקח אותי?!']), 1800);
        }
        if (t > 4 && !pet.data.said2) { pet.data.said2 = true; say(pick(['נו באמת...', 'אפשר כבר לרדת? 🥺']), 1800); }
        break;
      }

      case 'hurt': {
        // crumpled on the floor holding the legs, shaking
        const k = Math.min(t / pet.dur, 1);
        pet.face = t % 0.4 < 0.2 ? 'pain' : 'pain2';
        pet.legMode = 'sit';
        pet.armL = pet.armR = -0.35; // hands reach in toward the legs
        pet.squash = 0.82 + 0.18 * k * k;
        pet.lean = Math.sin(t * 40) * 0.03 * (1 - k);
        pet.data.p = (pet.data.p || 0) - dt;
        if (pet.data.p <= 0 && k < 0.7) { pet.data.p = 0.45; spawn('pain', pet.x + rand(-30, 30), pet.y - rand(10, 40), { vy: -90, life: 0.6 }); }
        if (t > pet.dur) {
          pet.lean = 0;
          setMode('idle', 1.5);
          pet.face = 'sad';
          if (pet.data.severity === 2) say(pick(['אני אצלע קצת... 🥲', 'צריך פלסטר 🩹']), 1800);
        }
        break;
      }

      case 'dizzy':
        pet.face = 'dizzy';
        pet.lean = Math.sin(t * 5) * 0.12;
        if (pet.data.tremble && t < pet.data.tremble) { pet.lean = Math.sin(t * 45) * 0.3; pet.legMode = 'flail'; pet.legPhase += dt * 20; }
        else if (pet.data.tremble) pet.legMode = 'stand';
        pet.data.s = (pet.data.s || 0) - dt;
        if (pet.data.s <= 0) { pet.data.s = 0.25; const h = headPos(); spawn('star', h.x, h.y - 30, { orbit: rand(0, Math.PI * 2), life: 0.9 }); }
        if (t > pet.dur) { pet.lean = 0; setMode('idle', 1); }
        break;

      case 'peek':
        updatePeek(dt);
        break;

      case 'chat':
        pet.face = window.PetChat ? PetChat.face(t) : 'normal';
        if (window.PetChat && PetChat.panelCenterX() != null) pet.facing = PetChat.panelCenterX() < pet.x ? -1 : 1;
        break;
    }

    // petting overrides the face
    if (petted && pet.mode !== 'sleep') {
      pet.face = hoverTime > 3 ? 'love' : 'content';
      pet.data.h = (pet.data.h || 0) - dt;
      if (pet.data.h <= 0) { pet.data.h = 0.7; const h = headPos(); spawn('heart', h.x + rand(-30, 30), h.y - 20, { vy: -60, life: 1.3 }); }
    }

    // remember position relative to the window we stand on
    if (pet.surface.kind === 'win') {
      const w = winById(pet.surface.id);
      if (w) pet.surface.offX = pet.x - w.x;
    }

    // spring back squash
    if (pet.mode !== 'crouch' && pet.mode !== 'dance' && pet.mode !== 'stretch' && !(pet.mode === 'peek' && pet.data.phase === 'hide')) {
      const k = 180, damp = 14;
      pet.squashV += (-(pet.squash - 1) * k - pet.squashV * damp) * dt;
      pet.squash += pet.squashV * dt;
    }

    // startle when the cursor rushes at the pet
    const speed = Math.hypot(mouse.vx, mouse.vy);
    const dist = Math.hypot(mouse.x - pet.x, mouse.y - (pet.y - petH() / 2));
    if (settings.reactions && speed > 3200 && dist < 170 && ['idle', 'walk', 'sit', 'look'].includes(pet.mode) && !pressing) {
      startFall(0, -560);
      pet.data.startled = true;
      say(pick(['!', 'אה!', 'וואי הבהלת אותי!']), 1000);
    }

    if (bubbleUntil && now() > bubbleUntil) hideBubble();
  }

  // ------------------------------------------------------------------ rendering
  let lastKey = '';
  function render() {
    const pw = petW(), ph = petH();
    const CW = Math.ceil(pw * 2.2), CH = Math.ceil(ph * 1.5);
    const dpr = window.devicePixelRatio || 1;
    if (petCanvas.width !== Math.round(CW * dpr)) {
      petCanvas.width = Math.round(CW * dpr); petCanvas.height = Math.round(CH * dpr);
      petCanvas.style.width = CW + 'px'; petCanvas.style.height = CH + 'px';
      lastKey = '';
    }
    const left = Math.round(pet.x - CW / 2), top = Math.round(pet.y - CH + 6);
    petCanvas.style.transform = `translate(${left}px, ${top}px)`;
    petCanvas.style.opacity = pet.alpha;

    let face = pet.face || (pet.blinking > 0 ? 'blink' : 'normal');
    if (face === 'normal' && pet.blinking > 0) face = 'blink';
    const look = {
      x: pet.mode === 'drag' ? 0 : clamp((mouse.x - pet.x) / 250, -1, 1) * pet.facing,
      y: pet.mode === 'drag' ? 0 : clamp((mouse.y - (pet.y - ph * 0.7)) / 250, -1, 1),
    };
    const cursorOn = Math.floor(now() / 530) % 2 === 0;
    const bob = (pet.mode === 'idle' || pet.mode === 'sit' || pet.mode === 'chat' || pet.mode === 'sleep') && Math.floor(now() / 600) % 2 === 1 ? 1 : 0;
    const opts = {
      face, look, cursorOn, bob,
      armL: +pet.armL.toFixed(2), armR: +pet.armR.toFixed(2),
      legMode: pet.legMode, legPhase: +pet.legPhase.toFixed(1),
    };
    const key = JSON.stringify(opts) + pet.facing + pet.lean.toFixed(3) + pet.squash.toFixed(3) + (pet.clip ? pet.clip.x - left : '') + S;
    if (key === lastKey) return;
    lastKey = key;

    const img = sprite.render(opts);
    const ctx = petCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    ctx.save();
    if (pet.clip) {
      const ex = pet.clip.x - left;
      ctx.beginPath();
      if (pet.clip.side === 'left') ctx.rect(0, 0, ex, CH); else ctx.rect(ex, 0, CW - ex, CH);
      ctx.clip();
    }
    const fx = CW / 2, fy = CH - 6; // feet anchor
    // soft shadow
    if (pet.mode !== 'air' && pet.mode !== 'drag' && !pet.clip) {
      ctx.fillStyle = 'rgba(10, 15, 50, 0.28)';
      ctx.beginPath(); ctx.ellipse(fx, fy - 1, pw * 0.3, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.translate(fx, fy);
    ctx.rotate(pet.lean);
    ctx.scale(pet.facing * (2 - pet.squash), pet.squash);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, -pw / 2, -ph + 2 * S, pw, ph);
    ctx.restore();
  }

  function renderFx(dt) {
    const dpr = window.devicePixelRatio || 1;
    if (fxCanvas.width !== Math.round(innerWidth * dpr)) {
      fxCanvas.width = Math.round(innerWidth * dpr); fxCanvas.height = Math.round(innerHeight * dpr);
      fxCanvas.style.width = innerWidth + 'px'; fxCanvas.style.height = innerHeight + 'px';
    }
    if (!particles.length && !renderFx.dirty) return;
    const ctx = fxCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    renderFx.dirty = particles.length > 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age > p.life) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = a;
      const u = Math.max(2, S - 1);
      if (p.type === 'heart') pixels(ctx, ['.X.X.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'], p.x, p.y, u, '#ff6fa8');
      else if (p.type === 'star') {
        const h = headPos();
        const ang = p.orbit + p.age * 6;
        pixels(ctx, ['.X.', 'XXX', '.X.'], h.x + Math.cos(ang) * 34, h.y - 34 + Math.sin(ang) * 10, u, '#ffe66d');
      } else if (p.type === 'z') {
        ctx.font = `bold ${Math.round(14 * (p.size || 1) * S / 3 + p.age * 6)}px Consolas, monospace`;
        ctx.fillStyle = '#8ef6ff'; ctx.strokeStyle = '#23308f'; ctx.lineWidth = 3;
        ctx.strokeText('Z', p.x, p.y); ctx.fillText('Z', p.x, p.y);
      } else if (p.type === 'note') {
        ctx.font = `bold ${Math.round(18 * S / 3)}px Segoe UI Symbol, sans-serif`;
        ctx.fillStyle = '#8ef6ff'; ctx.strokeStyle = '#23308f'; ctx.lineWidth = 3;
        ctx.strokeText('♪', p.x, p.y); ctx.fillText('♪', p.x, p.y);
      } else if (p.type === 'pain') {
        p.vy += 500 * dt;
        const pu = p.big ? u + 1 : u;
        pixels(ctx, p.big ? ['X.X.X', '.XXX.', 'XXXXX', '.XXX.', 'X.X.X'] : ['X.X', '.X.', 'X.X'], p.x, p.y, pu, p.big ? '#ff5470' : '#ffd166');
      } else if (p.type === 'poof') {
        ctx.fillStyle = '#eaf0ff';
        ctx.beginPath(); ctx.arc(p.x, p.y, 8 + p.age * 40, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  function pixels(ctx, rows, cx, cy, u, color) {
    ctx.fillStyle = color;
    const w = rows[0].length, h = rows.length;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rows[y][x] === 'X') ctx.fillRect(Math.round(cx + (x - w / 2) * u), Math.round(cy + (y - h / 2) * u), u, u);
  }

  function positionBubble() {
    if (bubbleEl.classList.contains('hidden')) return;
    const bw = bubbleEl.offsetWidth, bh = bubbleEl.offsetHeight;
    const h = headPos();
    const x = clamp(h.x - bw / 2, 6, innerWidth - bw - 6);
    const y = Math.max(6, pet.y - petH() - bh - 4);
    bubbleEl.style.left = Math.round(x) + 'px';
    bubbleEl.style.top = Math.round(y) + 'px';
  }

  // ------------------------------------------------------------------ input
  function hitPet(x, y) {
    const r = petCanvas.getBoundingClientRect();
    if (x < r.left || x >= r.right || y < r.top || y >= r.bottom || pet.alpha < 0.3) return false;
    const dpr = window.devicePixelRatio || 1;
    const px = Math.floor((x - r.left) * dpr), py = Math.floor((y - r.top) * dpr);
    // sample a small cross so thin parts are easy to grab
    for (const [dx, dy] of [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]]) {
      const a = petCtx.getImageData(clamp(px + dx, 0, petCanvas.width - 1), clamp(py + dy, 0, petCanvas.height - 1), 1, 1).data[3];
      if (a > 20) return true;
    }
    return false;
  }

  function setIgnore(v) {
    if (v === ignoring) return;
    ignoring = v;
    api.ignoreMouse(v);
  }

  function updateHover() {
    hovered = !fullscreen && hitPet(mouse.x, mouse.y);
    const overChat = window.PetChat && PetChat.contains(mouse.x, mouse.y);
    setIgnore(!(hovered || overChat || pressing || pet.mode === 'drag'));
    petCanvas.classList.toggle('dragging', pet.mode === 'drag');
  }

  window.addEventListener('mousemove', (e) => {
    const t = now();
    const dt = Math.max(1, t - mouse.lastMove) / 1000;
    const nvx = (e.clientX - mouse.x) / dt, nvy = (e.clientY - mouse.y) / dt;
    if (mouse.x > -900) { mouse.vx = mouse.vx * 0.6 + nvx * 0.4; mouse.vy = mouse.vy * 0.6 + nvy * 0.4; }
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.lastMove = t;
    mouse.samples.push({ x: e.clientX, y: e.clientY, t });
    while (mouse.samples.length && t - mouse.samples[0].t > 100) mouse.samples.shift();

    if (pressing && pet.mode !== 'drag' && Math.hypot(e.clientX - pressing.x, e.clientY - pressing.y) > 5) {
      if (window.PetChat) PetChat.close();
      setMode('drag');
      pet.surface = { kind: 'held' };
      hideBubble();
      lastInteraction = t;
    }
    if (pet.mode === 'drag') {
      pet.x = e.clientX + pressing.offX;
      pet.y = e.clientY + pressing.offY;
      detectShake(e.clientX, e.clientY, t);
    }
    updateHover();
  });

  // Shaking = the drag direction flips back and forth quickly.
  function detectShake(x, y, t) {
    const sh = pet.data.shake || (pet.data.shake = { px: x, py: y, dx: 0, dy: 0, flips: [], level: 0, said: 0 });
    for (const [k, v, last] of [['dx', x - sh.px, 'px'], ['dy', y - sh.py, 'py']]) {
      if (Math.abs(v) > 8) {
        const dir = Math.sign(v);
        if (sh[k] && dir !== sh[k]) sh.flips.push(t);
        sh[k] = dir;
        sh[last] = k === 'dx' ? x : y;
      }
    }
    sh.flips = sh.flips.filter((f) => t - f < 1200);
    if (sh.flips.length >= 4) {
      sh.level = Math.min(12, sh.level + 0.08);
      sh.lastShake = t;
      shakeReact(sh, t);
    }
  }
  function shakeReact(sh, t) {
    const lines = [
      [0.3, ['היי! מה אתה מטלטל אותי?! 😵', 'וואו וואו וואו!', 'תפסיק לנער!!']],
      [3, ['אני מרגיש בחילה... 🤢', 'הכל מסתובב לי! 😵‍💫', 'די!! אני לא שייק!']],
      [7, ['אני הולך להקיא!!! 🤮', 'הצילווו! המוח שלי מתערבב!', 'מספיק!!! 😭']],
    ];
    let stage = -1;
    lines.forEach(([min], i) => { if (sh.level >= min) stage = i; });
    if (stage > sh.said - 1 && t - (sh.saidAt || 0) > 900) {
      sh.said = stage + 1; sh.saidAt = t;
      say(pick(lines[stage][1]), 1600);
    }
    if (Math.random() < 0.35) { const h = headPos(); spawn('star', h.x, h.y - 30, { orbit: rand(0, Math.PI * 2), life: 0.7 }); }
  }

  petCanvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !hitPet(e.clientX, e.clientY)) return;
    e.preventDefault();
    pressing = { x: e.clientX, y: e.clientY, offX: pet.x - e.clientX, offY: pet.y - e.clientY };
    if (pet.mode === 'sleep') { setMode('stretch', 2); say(pick(['מה... מה קרה? 😪', 'אהה, התעוררתי!'])); }
  });

  window.addEventListener('mouseup', () => {
    if (!pressing) return;
    const wasDrag = pet.mode === 'drag';
    pressing = null;
    lastInteraction = now();
    if (wasDrag) {
      // only movement from the last 100 ms counts: holding still and letting go is a drop, not a throw
      const s = mouse.samples.filter((m) => now() - m.t < 100);
      let vx = 0, vy = 0;
      if (s.length >= 2) {
        const a = s[0], b = s[s.length - 1];
        const dt = Math.max(16, b.t - a.t) / 1000;
        vx = (b.x - a.x) / dt; vy = (b.y - a.y) / dt;
      }
      const shaken = pet.data.shake ? pet.data.shake.level : 0;
      startFall(clamp(vx, -2600, 2600), clamp(vy, -2600, 2600), true);
      pet.shaken = shaken;
      if (Math.hypot(vx, vy) < 300) say(pick(['פיו... תודה 😮‍💨', 'סוף סוף!']), 1400);
    } else {
      const t = now();
      if (t - lastClickAt < 320) {
        clearTimeout(clickTimer); clickTimer = null;
        if (pet.surface.kind === 'floor' || pet.surface.kind === 'win') { startFall(0, -900); pet.thrown = false; say(pick(['יאהו!', 'וווי! ✨'])); }
      } else {
        clickTimer = setTimeout(() => { clickTimer = null; if (window.PetChat) PetChat.toggle(); }, 260);
      }
      lastClickAt = t;
    }
    updateHover();
  });

  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && window.PetChat) PetChat.close(); });

  // ------------------------------------------------------------------ actions on request (/ in the chat)
  const COMMANDS = [
    ['wave', '👋', 'מנופף לשלום'], ['dance', '💃', 'רוקד'], ['jump', '🦘', 'קופץ'], ['peek', '👀', 'מציץ מאחורי חלון'],
    ['climb', '🧗', 'מטפס על חלון'], ['fall', '🪂', 'נופל מגובה (כואב!)'], ['hurt', '🤕', 'כואב לו'], ['shake', '🫨', 'מטולטל'],
    ['dizzy', '😵', 'מסוחרר'], ['scared', '😱', 'נבהל'], ['love', '💙', 'מתאהב'], ['sad', '😢', 'עצוב'],
    ['sit', '🪑', 'יושב'], ['sleep', '😴', 'נרדם'], ['stretch', '🙆', 'מתמתח'], ['look', '🔍', 'מסתכל מסביב'],
    ['walk', '🚶', 'הולך לטייל'], ['visit', '🖱️', 'בא אל העכבר'],
  ].map(([cmd, icon, label]) => ({ cmd, icon, label }));

  function bestWindow() {
    const ok = (w) => w && !w.max && Math.min(w.y + w.h, view.floor) - w.y > petH() && w.w > petW() * 2;
    const fg = winById(fgId);
    if (ok(fg)) return fg;
    return wins.filter(ok).sort((a, b) => b.w * b.h - a.w * a.h)[0] || null;
  }

  function perform(cmd) {
    lastInteraction = now();
    if (pet.mode === 'peek') { pet.clip = null; pet.alpha = 1; }
    if (['air', 'crouch'].includes(pet.mode) && !['fall'].includes(cmd)) return false;
    const [lo, hi] = surfaceRange();
    switch (cmd) {
      case 'wave': setMode('wave', 2); say(pick(['היי! 👋', `היי ${firstName()}!`.trim(), 'שלום שלום!'])); break;
      case 'dance': setMode('dance', 5); say(pick(['🎶 לה לה לה 🎶', 'תסתכל על המהלכים! 💃'])); break;
      case 'jump': startFall(0, -900); pet.thrown = false; say(pick(['יאהו!', 'וווי! ✨'])); break;
      case 'peek': {
        const w = bestWindow();
        startPeek(w || { id: null, max: true, x: view.left, y: 0, w: view.right - view.left, h: view.floor });
        break;
      }
      case 'climb': {
        const w = jumpCandidate() || bestWindow();
        if (!w || !onFloor()) { setMode('wave', 1.5); say('אין לי על מה לטפס 🤷'); break; }
        jumpTo(clamp(pet.x, w.x + 60, w.x + w.w - 60), w.y);
        break;
      }
      case 'fall': {
        // up to the top of the screen and down: a real fall, with fall damage
        pet.y = Math.max(petH() + 10, view.floor - petH() * 6);
        pet.x = clamp(pet.x, lo, hi);
        startFall(0, 0, false);
        say('אוי לא... אני נופל!! 😱', 1500);
        break;
      }
      case 'hurt':
        pet.limp = Math.min(30, pet.limp + 8);
        setMode('hurt', 3, { severity: 2 });
        say(pick(['איייי! כואב לי! 😭', 'אאוץ׳! הרגל! 🤕', 'אוי אוי אוי...']), 2200);
        break;
      case 'shake': {
        setMode('dizzy', 3.5, { s: 0, tremble: 1.4 });
        say(pick(['מישהו טלטל אותי! 😵‍💫', 'הכל מסתובב! 🫨']), 2000);
        break;
      }
      case 'dizzy': setMode('dizzy', 3); say('אוי הראש שלי... 😵'); break;
      case 'scared': setMode('startle', 1.6); say(pick(['אההה! 😱', 'בהלה!! מה זה היה?!'])); break;
      case 'love': {
        setMode('idle', 3); pet.face = 'love';
        const h = headPos();
        for (let i = 0; i < 8; i++) spawn('heart', h.x + rand(-50, 50), h.y - rand(0, 50), { vy: -rand(50, 90), life: 1.6 });
        say(pick(['אני אוהב אותך! 💙', 'לבבות בשבילך 🥰']));
        break;
      }
      case 'sad': setMode('idle', 3); pet.face = 'sad'; say(pick(['אני קצת עצוב... 😢', 'מישהו יכול לחבק אותי? 🥺'])); break;
      case 'sit': setMode('sit', 8); break;
      case 'sleep': setMode('sleep', 40); say('לילה טוב... 😴', 1500); break;
      case 'stretch': setMode('stretch', 2.4); say('אהההה... 🙆', 1400); break;
      case 'look': setMode('look', 3); break;
      case 'walk': setMode('walk', 12, { tx: clamp(pet.x + rand(200, 500) * (Math.random() < 0.5 ? -1 : 1), lo, hi) }); break;
      case 'visit': setMode('walk', 12, { tx: clamp(mouse.x, lo, hi) }); say('אני בא! 🏃', 1200); break;
      default: return false;
    }
    return true;
  }

  // ------------------------------------------------------------------ public hooks for chat.js
  window.PetCore = {
    get x() { return pet.x; }, get y() { return pet.y; },
    get height() { return petH(); }, get width() { return petW(); },
    get name() { return settings.petName; },
    get settings() { return settings; },
    enterChat() { if (!['air', 'drag', 'crouch'].includes(pet.mode)) { if (pet.mode === 'peek') { pet.clip = null; pet.alpha = 1; } setMode('chat'); } lastInteraction = now(); },
    leaveChat() { if (pet.mode === 'chat') setMode('idle', 2); },
    say, hideBubble,
    react(kind) {
      if (kind === 'love') { const h = headPos(); for (let i = 0; i < 3; i++) spawn('heart', h.x + rand(-40, 40), h.y - rand(10, 40), { vy: -60, life: 1.4 }); }
    },
    activity() {
      const where = pet.surface.kind === 'win' ? 'על חלון' : 'על שורת המשימות';
      const map = { sleep: 'נמנמת', dance: 'רקדת', sit: `ישבת ${where}`, walk: `טיילת ${where}`, peek: 'הצצת מאחורי חלון', dizzy: 'זרקו אותך ועכשיו אתה מסוחרר', hurt: 'נפלת חזק וכואב לך' };
      const base = map[pet.mode] || `הסתובבת ${where}`;
      if (pet.limp > 0 && !['hurt', 'sleep'].includes(pet.mode)) return `${base}, ואתה צולע כי הרגליים עוד כואבות מנפילה`;
      return base;
    },
    refreshHover: updateHover,
    commands: COMMANDS,
    perform,
    // Read-only snapshot for the automated Windows test.
    debug() {
      const b = bubbleEl.getBoundingClientRect();
      return { mode: pet.mode, x: pet.x, y: pet.y, h: petH(), clip: pet.clip, alpha: pet.alpha,
        wins: wins.length, snapshots: snapshotCount,
        bubble: bubbleEl.classList.contains('hidden') ? null : { x: b.left + b.width / 2, y: b.bottom, text: bubbleEl.textContent } };
    },
  };

  // ------------------------------------------------------------------ wiring
  function applySettings(s) {
    settings = Object.assign(settings, s);
    S = clamp(Math.round(settings.petScale || 3), 2, 5);
    lastKey = '';
    if (window.PetChat) PetChat.setTitle(settings.petName);
  }

  api.onDisplay((d) => {
    Object.assign(view, d);
    if (pet.surface.kind === 'floor') pet.y = view.floor;
    pet.x = clamp(pet.x, view.left + halfBody(), view.right - halfBody());
  });
  api.onWindows(onWindowsUpdate);
  api.onSettings(applySettings);
  api.getSettings().then((s) => {
    applySettings(s);
    const n = firstName();
    const h = new Date().getHours();
    const greet = h < 12 ? 'בוקר טוב' : h < 18 ? 'צהריים טובים' : 'ערב טוב';
    setTimeout(() => { setMode('wave', 2); say(n ? `${greet} ${n}! ☁️` : `${greet}! ☁️`, 2600); }, 900);
  });
  if (api.requestDisplay) api.requestDisplay();

  view.floor = innerHeight - 48;
  pet.y = view.floor;
  pet.x = Math.min(innerWidth - 200, 260);

  let last = now();
  function frame() {
    const t = now();
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (!fullscreen) {
      // decay cursor speed when the mouse stops
      mouse.vx *= 0.85; mouse.vy *= 0.85;
      update(dt);
      render();
      renderFx(dt);
      positionBubble();
      if (window.PetChat) PetChat.position();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Periodic hover check (cursor can rest still while the pet walks under it).
  setInterval(() => { if (!fullscreen) updateHover(); }, 120);
})();
