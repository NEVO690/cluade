/*
 * Pixel-art sprite for the cloud-robot pet.
 * Draws on a tiny 40x48 grid; callers scale it up with smoothing off so it
 * looks like crisp pixel art. Everything is procedural so arms, legs and the
 * face screen can animate freely.
 *
 * Usage:
 *   const sprite = new PetSprite();
 *   const canvas = sprite.render({ face: 'normal', armL: 0, armR: 0, legPhase: 0, bob: 0, cursorOn: true });
 *   ctx.imageSmoothingEnabled = false; ctx.drawImage(canvas, x, y, 40 * scale, 48 * scale);
 */
(function (global) {
  const W = 40;
  const H = 48;

  const PALETTE = {
    outline: [35, 46, 140],
    base: [76, 106, 240],
    light: [128, 154, 255],
    shade: [58, 84, 214],
    screen: [13, 18, 48],
    screenEdge: [30, 40, 100],
    glyph: [142, 246, 255],
    glyphDim: [60, 140, 170],
    blush: [255, 140, 190],
    hand: [170, 190, 255],
  };

  // Part ids double as layer order (higher = drawn on top).
  const EMPTY = -1;
  const LEG_L = 0, LEG_R = 1, BODY = 2, HEAD = 3, ARM_L = 4, ARM_R = 5, HAND_L = 6, HAND_R = 7;
  const BLUE_PARTS = new Set([LEG_L, LEG_R, BODY, ARM_L, ARM_R, HEAD, HAND_L, HAND_R]);
  const HANDS = new Set([HAND_L, HAND_R]);

  const HEAD_CIRCLES = [
    [20, 15, 11], [11, 12, 7], [29, 12, 7], [15, 6, 6],
    [25, 6, 6], [8, 19, 6], [32, 19, 6], [20, 20, 10],
  ];

  const G = (rows) => rows.map((r) => r.split('').map((c) => c === 'X'));
  const GLYPHS = {
    gt: G(['X...', '.X..', '..X.', '.X..', 'X...']),
    lt: G(['...X', '..X.', '.X..', '..X.', '...X']),
    under: G(['....', '....', '....', '....', 'XXXX']),
    line: G(['XXXX']),
    caret: G(['..X..', '.X.X.', 'X...X']),
    closed: G(['X...X', '.XXX.']),
    o: G(['.XX.', 'X..X', 'X..X', '.XX.']),
    dot: G(['XX', 'XX']),
    x: G(['X...X', '.X.X.', '..X..', '.X.X.', 'X...X']),
    heart: G(['.X.X.', 'XXXXX', '.XXX.', '..X..']),
    sadL: G(['XX..', '..XX']),
    sadR: G(['..XX', 'XX..']),
    mouthO: G(['.X.', 'X.X', '.X.']),
    mouthOpen: G(['XXX', 'X.X', '.X.']),
    mouthSmall: G(['XXX']),
    mouthSmile: G(['X...X', '.XXX.']),
    mouthWavy: G(['.X...X.', 'X.X.X.X']),
    mouthWavy2: G(['X.X.X.X', '.X...X.']),
  };

  // face name -> { l, r, mouth } (glyph names)
  const FACES = {
    normal: { l: 'gt', r: 'under' },
    normalNoCursor: { l: 'gt', r: null },
    blink: { l: 'line', r: 'line' },
    happy: { l: 'caret', r: 'caret' },
    content: { l: 'closed', r: 'closed', blush: true },
    sleep: { l: 'line', r: 'line', mouth: 'mouthSmall' },
    scared: { l: 'o', r: 'o', mouth: 'mouthWavy' },
    scared2: { l: 'o', r: 'o', mouth: 'mouthWavy2' },
    surprised: { l: 'dot', r: 'dot', mouth: 'mouthO' },
    dizzy: { l: 'x', r: 'x', mouth: 'mouthWavy' },
    love: { l: 'heart', r: 'heart', blush: true },
    talkOpen: { l: 'caret', r: 'caret', mouth: 'mouthOpen' },
    talkClosed: { l: 'caret', r: 'caret', mouth: 'mouthSmall' },
    sad: { l: 'sadL', r: 'sadR', mouth: 'mouthSmall' },
    thinking: { l: 'dot', r: 'line', mouth: 'mouthSmall' },
    smile: { l: 'caret', r: 'caret', mouth: 'mouthSmile', blush: true },
    pain: { l: 'gt', r: 'lt', mouth: 'mouthWavy' },
    pain2: { l: 'gt', r: 'lt', mouth: 'mouthWavy2' },
  };

  function inHead(x, y) {
    const px = x + 0.5, py = y + 0.5;
    for (const [cx, cy, r] of HEAD_CIRCLES) {
      const dx = px - cx, dy = py - cy;
      if (dx * dx + dy * dy <= r * r) return true;
    }
    return false;
  }

  class PetSprite {
    constructor() {
      this.canvas = makeCanvas(W, H);
      this.ctx = this.canvas.getContext('2d');
      this.parts = new Int8Array(W * H);
      this.colors = new Uint8ClampedArray(W * H * 4);
      // Precompute the head mask (static shape).
      this.headMask = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inHead(x, y)) this.headMask[y * W + x] = 1;
    }

    static get WIDTH() { return W; }
    static get HEIGHT() { return H; }
    static get FACES() { return Object.keys(FACES); }

    /**
     * opts:
     *  face: key of FACES
     *  armL, armR: arm angle in radians from hanging down (positive = outward/up)
     *  legPhase: walking phase (radians); legMode: 'stand' | 'walk' | 'flail' | 'sit'
     *  bob: 0/1 head bob in pixels
     *  look: {x:-1..1, y:-1..1} gaze offset
     */
    render(opts = {}) {
      const o = Object.assign({ face: 'normal', armL: 0.15, armR: 0.15, legPhase: 0, legMode: 'stand', bob: 0, look: { x: 0, y: 0 } }, opts);
      const parts = this.parts;
      parts.fill(EMPTY);
      const headDy = o.bob;
      const sit = o.legMode === 'sit';
      const bodyDy = sit ? 3 : 0; // sitting lowers body and head
      const hd = headDy + bodyDy;

      const put = (x, y, part) => {
        x = Math.round(x); y = Math.round(y);
        if (x < 0 || y < 0 || x >= W || y >= H) return;
        const i = y * W + x;
        if (parts[i] <= part) parts[i] = part;
      };
      const disc = (cx, cy, r, part) => {
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
          for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
            const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
            if (dx * dx + dy * dy <= r * r) put(x, y, part);
          }
      };
      const rect = (x0, y0, x1, y1, part, round = 0) => {
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            if (round) {
              const cornerX = x < x0 + round ? x0 + round - x : x > x1 - round ? x - (x1 - round) : 0;
              const cornerY = y < y0 + round ? y0 + round - y : y > y1 - round ? y - (y1 - round) : 0;
              if (cornerX + cornerY > round) continue;
            }
            put(x, y, part);
          }
      };

      // ---- legs ----
      let liftL = 0, liftR = 0, dxL = 0, dxR = 0;
      if (o.legMode === 'walk') {
        const s = Math.sin(o.legPhase);
        liftL = Math.max(0, s) * 2; liftR = Math.max(0, -s) * 2;
        dxL = Math.round(Math.cos(o.legPhase)); dxR = -dxL;
      } else if (o.legMode === 'flail') {
        const s = Math.sin(o.legPhase * 2.2);
        liftL = (s + 1) * 1.5; liftR = (1 - s) * 1.5; dxL = -1; dxR = 1;
      }
      if (sit) {
        // legs stick forward / sideways when sitting
        rect(13, 41, 17, 44, LEG_L, 1);
        rect(22, 41, 26, 44, LEG_R, 1);
      } else {
        const legTop = 38, legBot = 45;
        rect(15 + dxL, legTop, 18 + dxL, Math.round(legBot - liftL), LEG_L, 1);
        rect(14 + dxL, Math.round(legBot - 1 - liftL), 18 + dxL, Math.round(legBot - liftL), LEG_L, 1);
        rect(21 + dxR, legTop, 24 + dxR, Math.round(legBot - liftR), LEG_R, 1);
        rect(21 + dxR, Math.round(legBot - 1 - liftR), 25 + dxR, Math.round(legBot - liftR), LEG_R, 1);
      }

      // ---- body ----
      rect(12, 26 + bodyDy, 27, 39 + Math.min(bodyDy, 2), BODY, 3);

      // ---- arms ----
      const arm = (sx, sy, ang, dir, part, hand) => {
        const len = ang > 1.2 ? 7 : 6; // raised arms reach a bit further so a wave reads clearly
        for (let t = 0; t <= len - 1; t += 0.5) {
          disc(sx + dir * Math.sin(ang) * t, sy + Math.cos(ang) * t, 1.4, part);
        }
        disc(sx + dir * Math.sin(ang) * len, sy + Math.cos(ang) * len, 1.9, hand);
      };
      arm(11, 29 + bodyDy, o.armL, -1, ARM_L, HAND_L);
      arm(28, 29 + bodyDy, o.armR, 1, ARM_R, HAND_R);

      // ---- head ----
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (this.headMask[y * W + x]) put(x, y + hd, HEAD);

      // ---- colour pass ----
      const col = this.colors;
      col.fill(0);
      const partAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? EMPTY : parts[y * W + x]);
      const setC = (x, y, c, a = 255) => {
        if (x < 0 || y < 0 || x >= W || y >= H) return;
        const i = (y * W + x) * 4;
        col[i] = c[0]; col[i + 1] = c[1]; col[i + 2] = c[2]; col[i + 3] = a;
      };
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const p = parts[y * W + x];
          if (p === EMPTY) continue;
          if (!BLUE_PARTS.has(p)) continue;
          const n = [partAt(x - 1, y), partAt(x + 1, y), partAt(x, y - 1), partAt(x, y + 1)];
          if (n.some((q) => q < p && !(HANDS.has(p) && (q === ARM_L || q === ARM_R)))) { setC(x, y, PALETTE.outline); continue; }
          if (HANDS.has(p)) { setC(x, y, PALETTE.hand); continue; }
          const up1 = partAt(x, y - 1), up2 = partAt(x, y - 2);
          const dn2 = partAt(x, y + 2);
          if (up1 === p && up2 !== p) setC(x, y, PALETTE.light);
          else if (dn2 !== p && dn2 < p) setC(x, y, PALETTE.shade);
          else setC(x, y, PALETTE.base);
        }

      // ---- face screen ----
      const sx0 = 10, sx1 = 29, sy0 = 9 + hd, sy1 = 23 + hd;
      for (let y = sy0; y <= sy1; y++)
        for (let x = sx0; x <= sx1; x++) {
          const corner = (x === sx0 || x === sx1) && (y === sy0 || y === sy1);
          if (corner) continue;
          const edge = x === sx0 || x === sx1 || y === sy0 || y === sy1;
          setC(x, y, edge ? PALETTE.screenEdge : PALETTE.screen);
        }
      // little screen glare
      setC(sx0 + 2, sy0 + 1, PALETTE.screenEdge); setC(sx0 + 3, sy0 + 1, PALETTE.screenEdge); setC(sx0 + 1, sy0 + 2, PALETTE.screenEdge);

      const face = FACES[o.face] || FACES.normal;
      const lx = Math.max(-1, Math.min(1, Math.round(o.look.x || 0)));
      const ly = Math.max(-1, Math.min(1, Math.round(o.look.y || 0)));
      const glyph = (name, cx, cy) => {
        const g = GLYPHS[name];
        if (!g) return;
        const gh = g.length, gw = g[0].length;
        const x0 = Math.round(cx - gw / 2), y0 = Math.round(cy - gh / 2);
        for (let y = 0; y < gh; y++)
          for (let x = 0; x < gw; x++) if (g[y][x]) setC(x0 + x, y0 + y, PALETTE.glyph);
      };
      const eyeY = 15.5 + hd + ly;
      const hasMouth = !!face.mouth;
      const ey = hasMouth ? eyeY - 1 : eyeY;
      glyph(face.l, 15 + lx, ey);
      if (face.r === 'under') {
        if (o.cursorOn !== false) glyph('under', 24.5 + lx, ey);
      } else if (face.r) glyph(face.r, 24.5 + lx, ey);
      if (face.mouth) glyph(face.mouth, 19.5 + lx, 20 + hd + ly);
      if (face.blush) {
        setC(12, 19 + hd, PALETTE.blush, 200); setC(13, 19 + hd, PALETTE.blush, 200);
        setC(26, 19 + hd, PALETTE.blush, 200); setC(27, 19 + hd, PALETTE.blush, 200);
      }

      // ---- chest mini screen ">-" ----
      const cy0 = 29 + bodyDy;
      for (let y = cy0; y <= cy0 + 5; y++)
        for (let x = 16; x <= 23; x++) {
          const corner = (x === 16 || x === 23) && (y === cy0 || y === cy0 + 5);
          if (!corner) setC(x, y, PALETTE.screen);
        }
      setC(17, cy0 + 1, PALETTE.glyph); setC(18, cy0 + 2, PALETTE.glyph); setC(17, cy0 + 3, PALETTE.glyph);
      setC(20, cy0 + 3, PALETTE.glyph); setC(21, cy0 + 3, PALETTE.glyph); setC(22, cy0 + 3, PALETTE.glyph);

      const img = new ImageData(col, W, H);
      this.ctx.putImageData(img, 0, 0);
      return this.canvas;
    }
  }

  function makeCanvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  global.PetSprite = PetSprite;
})(typeof window !== 'undefined' ? window : globalThis);
