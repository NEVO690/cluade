/*
 * Turns a file the user attached into something the brain can use:
 *  image  -> a JPEG (base64) the vision model looks at, plus a small preview
 *  video  -> a few frames spread over the clip (the model "watches" them in order)
 *  PDF / Word / text -> the text inside
 * Runs in the page (Windows app and phone app alike).
 */
(function (root) {
  const script = typeof document !== 'undefined' && document.currentScript;
  const CloudAttach = {
    vendorBase: script ? new URL('../../vendor/', script.src).href : 'vendor/',
    accept: 'image/*,video/*,.pdf,.docx,.txt,.md,.csv,.json,.html,.htm,.xml,.log,.js,.ts,.py,.java,.c,.cpp,.cs,.css,.srt',
    read,
  };

  const TEXT_EXT = /\.(txt|md|csv|json|html?|xml|log|js|ts|py|java|c|cpp|cs|css|srt|ini|yml|yaml)$/i;
  const MB = 1024 * 1024;

  async function read(file) {
    const name = file.name || 'file';
    const type = file.type || '';
    if (type.startsWith('image/')) return readImage(file, name);
    if (type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(name)) return readVideo(file, name);
    if (type === 'application/pdf' || /\.pdf$/i.test(name)) return readPdf(file, name);
    if (/\.docx$/i.test(name)) return readDocx(file, name);
    if (type.startsWith('text/') || TEXT_EXT.test(name)) {
      if (file.size > 5 * MB) throw new Error('הקובץ גדול מדי (עד 5MB לקובץ טקסט)');
      return { kind: 'doc', name, text: await file.text() };
    }
    throw new Error('אני עוד לא יודע לקרוא את סוג הקובץ הזה. אפשר לשלוח תמונה, סרטון, PDF, Word או קובץ טקסט.');
  }

  // ------------------------------------------------------------------ images
  function loadImage(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('לא הצלחתי לפתוח את התמונה'));
      img.src = src;
    });
  }
  function toJpeg(source, w, h, max, quality = 0.85) {
    const s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * s));
    c.height = Math.max(1, Math.round(h * s));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(source, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  }
  const b64 = (dataUrl) => dataUrl.slice(dataUrl.indexOf(',') + 1);

  async function readImage(file, name) {
    if (file.size > 40 * MB) throw new Error('התמונה גדולה מדי');
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const w = img.naturalWidth, h = img.naturalHeight;
      return { kind: 'image', name, data: b64(toJpeg(img, w, h, 1024)), thumb: toJpeg(img, w, h, 220, 0.75) };
    } finally { URL.revokeObjectURL(url); }
  }

  // ------------------------------------------------------------------ video
  function once(el, ev) { return new Promise((res, rej) => { el.addEventListener(ev, res, { once: true }); el.addEventListener('error', () => rej(new Error('לא הצלחתי לפתוח את הסרטון')), { once: true }); }); }

  async function readVideo(file, name, count = 6) {
    if (file.size > 500 * MB) throw new Error('הסרטון גדול מדי (עד 500MB)');
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    try {
      await once(v, 'loadeddata');
      const d = isFinite(v.duration) ? v.duration : 0;
      const frames = [];
      let thumb = '';
      for (let i = 0; i < count; i++) {
        const t = d ? Math.min(d - 0.05, (d * (i + 0.5)) / count) : 0;
        if (Math.abs(v.currentTime - t) > 0.01) { v.currentTime = Math.max(0, t); await once(v, 'seeked'); }
        const w = v.videoWidth, h = v.videoHeight;
        if (!w || !h) break;
        frames.push(b64(toJpeg(v, w, h, 640, 0.8)));
        if (!thumb) thumb = toJpeg(v, w, h, 220, 0.75);
        if (!d) break;
      }
      if (!frames.length) throw new Error('לא הצלחתי לקרוא תמונות מהסרטון');
      return { kind: 'video', name, frames, thumb, duration: d };
    } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); }
  }

  // ------------------------------------------------------------------ documents
  let pdfjs = null;
  async function readPdf(file, name) {
    if (file.size > 60 * MB) throw new Error('ה-PDF גדול מדי');
    if (!pdfjs) {
      pdfjs = await import(CloudAttach.vendorBase + 'pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = CloudAttach.vendorBase + 'pdf.worker.min.mjs';
    }
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const pages = [];
    for (let p = 1; p <= Math.min(doc.numPages, 40); p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      pages.push(tc.items.map((it) => it.str + (it.hasEOL ? '\n' : '')).join(''));
    }
    const text = pages.join('\n\n').replace(/[ \t]+\n/g, '\n').trim();
    if (!text) throw new Error('ב-PDF הזה אין טקסט שאפשר לקרוא (אולי הוא סרוק). אפשר לשלוח צילום של העמוד כתמונה.');
    return { kind: 'doc', name, text, pages: doc.numPages };
  }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('טעינה נכשלה'));
      document.head.appendChild(s);
    });
  }
  async function readDocx(file, name) {
    if (file.size > 40 * MB) throw new Error('הקובץ גדול מדי');
    if (!root.mammoth) await loadScript(CloudAttach.vendorBase + 'mammoth.browser.min.js');
    const r = await root.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return { kind: 'doc', name, text: (r.value || '').trim() };
  }

  root.CloudAttach = CloudAttach;
})(typeof window !== 'undefined' ? window : globalThis);
