/*
 * The pet on the phone screen (Android): out of the app's small sky strip and onto the
 * whole screen, over other apps, like the Windows pet on the desktop. Needs the
 * "display over other apps" permission; the native side is mobile/native/.
 * The pictures are drawn here with the same pixel sprite and sent to the native side once.
 */
(function () {
  const Cap = window.Capacitor;
  const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const plugin = native ? (Cap.registerPlugin ? Cap.registerPlugin('PetOverlay') : Cap.Plugins && Cap.Plugins.PetOverlay) : null;
  let running = false;
  const listeners = [];

  // every picture the native pet uses: name -> list of sprite settings
  function framesSpec() {
    const walk = [0, 1, 2, 3].map((i) => {
      const ph = i * Math.PI / 2;
      return { face: 'normal', legMode: 'walk', legPhase: ph, bob: i % 2, armL: 0.2 + Math.sin(ph) * 0.25, armR: 0.2 - Math.sin(ph) * 0.25 };
    });
    const drag = [0, 1, 2, 3].map((i) => ({ face: i % 2 ? 'scared2' : 'scared', legMode: 'flail', legPhase: i * 1.6, armL: 2.6 + (i % 2 ? 0.3 : -0.3), armR: 2.6 - (i % 2 ? 0.3 : -0.3) }));
    return {
      idle: [{ face: 'normal', bob: 0 }, { face: 'normal', bob: 1 }],
      blink: [{ face: 'blink' }],
      walk,
      sit: [{ face: 'content', legMode: 'sit' }],
      sleep: [{ face: 'sleep', legMode: 'sit' }],
      drag,
      dizzy: [{ face: 'dizzy', bob: 0 }, { face: 'dizzy', bob: 1, armL: 0.5, armR: 0.3 }],
      hurt: [{ face: 'pain', legMode: 'sit', armL: 0.6, armR: 0.6 }, { face: 'pain2', legMode: 'sit', armL: 0.6, armR: 0.6 }],
      wave: [{ face: 'happy', armR: 2.0 }, { face: 'happy', armR: 2.8 }],
      love: [{ face: 'love', bob: 0 }, { face: 'love', bob: 1 }],
      dance: [{ face: 'happy', bob: 0, armL: 1.0, armR: 2.2 }, { face: 'happy', bob: 1, armL: 2.2, armR: 1.0 }],
      think: [{ face: 'thinking', armR: 2.0 }],
      talk: [{ face: 'talkOpen' }, { face: 'talkClosed' }],
      surprised: [{ face: 'surprised' }],
      sad: [{ face: 'sad' }],
      stretch: [{ face: 'content', armL: 3, armR: 3 }],
    };
  }

  let framesCache = null;
  function frames() {
    if (framesCache) return framesCache;
    const sprite = new PetSprite();
    const out = {};
    for (const [name, list] of Object.entries(framesSpec())) {
      out[name] = list.map((o) => {
        const c = sprite.render(Object.assign({ armL: 0.15, armR: 0.15, legMode: 'stand', legPhase: 0, bob: 0, cursorOn: true }, o));
        return c.toDataURL('image/png');
      });
    }
    framesCache = JSON.stringify({ w: PetSprite.WIDTH, h: PetSprite.HEIGHT, frames: out });
    return framesCache;
  }

  function setRunning(on) {
    if (running === on) return;
    running = on;
    listeners.forEach((cb) => cb(on));
  }

  const call = (fn, arg) => (plugin ? plugin[fn](arg || {}).catch(() => null) : Promise.resolve(null));

  window.PhoneOverlay = {
    supported: !!plugin,
    get running() { return running; },
    onChange(cb) { listeners.push(cb); },
    frames,
    async status() {
      if (!plugin) return { supported: false };
      const s = (await call('status')) || {};
      setRunning(!!s.running);
      return s;
    },
    // returns 'on' | 'need-permission' | 'unsupported' | 'error'
    async start({ scale = 2.5, name = 'ענני', askPermission = true } = {}) {
      if (!plugin) return 'unsupported';
      const s = (await call('status')) || {};
      if (!s.granted) {
        if (askPermission) await call('requestPermission');
        return 'need-permission';
      }
      try {
        await plugin.start({ frames: frames(), scale, name });
        setRunning(true);
        return 'on';
      } catch (e) {
        return e && e.code === 'NO_PERMISSION' ? 'need-permission' : 'error';
      }
    },
    async stop() { await call('stop'); setRunning(false); },
    say(text, ms) { if (running) call('say', { text, ms }); },
    setState(state) { if (running) call('setState', { state }); },
    perform(cmd) { if (running) call('perform', { cmd }); },
  };
})();
