/*
 * The pet's brain: talks to an LLM through the Ollama API.
 * Shared by the Windows app (Node, main process) and the phone app (browser/WebView).
 *  - local Ollama on the PC (default), or
 *  - Ollama's cloud API with the user's own key (phone), Authorization: Bearer <key>.
 * Hebrew quality: plain-prose persona, the most similar hand-written examples,
 * answers the user liked, and filters for "thinking out loud" in English.
 */
(function (root) {
  const EXAMPLES_HE = typeof module !== 'undefined' && module.exports ? require('./examples-he.js') : root.EXAMPLES_HE || [];

  // The phone app swaps in a native HTTP client (no browser CORS limits).
  let doFetch = (...a) => fetch(...a);
  const setFetch = (fn) => { doFetch = fn; };

  const HEB = /[֐-׿]/;
  const isHebrew = (text) => HEB.test(text || '');

  // ------------------------------------------------------------------ prompt
  // Written in Hebrew, as plain prose: a bullet list of rules makes small models
  // recite the rules back instead of talking.
  function systemPrompt({ petName, userName }) {
    const who = userName || 'החבר שלך';
    return [
      `אתה ${petName}, רובוט-ענן קטן, שובב וחמוד שגר על המסך של ${who}. הפנים שלך הן מסך קטן, ואתה מטייל על המסך, מטפס על חלונות ומציץ מאחוריהם.`,
      `אתה מדבר עם ${who} בעברית פשוטה וטבעית, כמו חבר טוב: עונה ישר לעניין, במשפט עד שלושה, בחום ובקצת הומור. כשמבקשים ממך הסבר, סיכום או שלבים, אתה מסביר בבירור ובפירוט.`,
      'כששולחים לך תמונה, אתה מסתכל עליה באמת ומתאר מה רואים בה. כששולחים לך קובץ, אתה קורא אותו ועונה לפי מה שכתוב בו.',
      'אתה עוזר באמת, ואם אתה לא יודע משהו אתה אומר את זה בכנות.',
    ].join('\n');
  }

  // Things that change between questions go right before the question, so the long
  // fixed start of the conversation stays cached in Ollama (much faster answers).
  function contextNote({ userName, activity, facts }) {
    const who = userName || 'החבר שלך';
    const time = new Date().toLocaleString('he-IL', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
    return [
      `עכשיו ${time}${activity ? `, ולפני רגע ${activity}` : ''}.`,
      facts && facts.length ? `אתה זוכר על ${who}: ${facts.join('; ')}.` : '',
    ].filter(Boolean).join(' ');
  }

  // ------------------------------------------------------------------ choosing examples
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  function grams(s) {
    const t = ` ${norm(s)} `;
    const g = new Set();
    for (let i = 0; i < t.length - 2; i++) g.add(t.slice(i, i + 3));
    return g;
  }
  function similarity(a, b) {
    const A = grams(a), B = grams(b);
    if (!A.size || !B.size) return 0;
    let n = 0;
    for (const x of A) if (B.has(x)) n++;
    return n / Math.sqrt(A.size * B.size);
  }
  /** Most similar question/answer pairs: answers the user liked count a bit more. */
  function pickExamples(text, petName, liked = [], count = 4) {
    const pool = [
      ...EXAMPLES_HE.map(([q, a]) => ({ q, a: a.replace(/\{name\}/g, petName), boost: 0 })),
      ...liked.filter((p) => p && p.q && p.a).map((p) => ({ q: p.q, a: p.a, boost: 1 })),
    ];
    // a liked answer counts more, but only when its question is really similar
    const scored = pool.map((p) => { const sim = similarity(text, p.q); return { ...p, s: p.boost && sim > 0.2 ? sim * 1.3 : p.boost ? sim * 0.5 : sim }; });
    scored.sort((x, y) => y.s - x.s);
    const out = [];
    const seen = new Set();
    for (const p of scored) {
      if (out.length >= count) break;
      if (seen.has(p.q)) continue;
      seen.add(p.q);
      out.push(p);
    }
    // keep the language of the examples matching the question
    const he = isHebrew(text) || !/[A-Za-z]/.test(text);
    const fit = out.filter((p) => isHebrew(p.a) === he);
    const list = (fit.length >= 2 ? fit : out).slice(0, 3).reverse(); // best one closest to the question
    const msgs = [];
    for (const p of list) msgs.push({ role: 'user', content: p.q }, { role: 'assistant', content: p.a });
    return msgs;
  }

  // ------------------------------------------------------------------ attachments
  const MAX_DOC_CHARS = 12000;
  /** Text the model reads for the attachments of one message. */
  function attachmentText(attachments = []) {
    const parts = [];
    for (const a of attachments) {
      if (a.kind === 'doc') {
        const body = String(a.text || '').slice(0, MAX_DOC_CHARS);
        parts.push(`[קובץ מצורף: ${a.name}]\n${body}${(a.text || '').length > MAX_DOC_CHARS ? '\n[...הקובץ ארוך, זה רק ההתחלה]' : ''}`);
      } else if (a.kind === 'video') {
        parts.push(`[סרטון מצורף: ${a.name}${a.duration ? `, ${Math.round(a.duration)} שניות` : ''}. התמונות המצורפות הן פריימים מהסרטון לפי הסדר.]`);
      } else if (a.kind === 'image') {
        parts.push(`[תמונה מצורפת: ${a.name}]`);
      }
    }
    return parts.join('\n\n');
  }
  const imagesOf = (attachments = []) => attachments.flatMap((a) => (a.kind === 'image' && a.data ? [a.data] : a.kind === 'video' ? a.frames || [] : []));

  /**
   * System prompt + examples + recent conversation + the new message.
   * history: [{ role, content, attachments?, rating? }]  liked: [{ q, a }]
   */
  function buildMessages({ petName, userName, activity, facts, history, text, attachments, liked }) {
    const past = [];
    const h = (history || []).slice(-14);
    let imagesLeft = 1; // re-send the pictures of the latest earlier message only
    for (let i = h.length - 2; i >= 0; i--) {
      const u = h[i], a = h[i + 1];
      if (u.role !== 'user' || a.role !== 'assistant') continue;
      if (a.rating < 0) { i--; continue; } // the user disliked this answer: don't repeat its style
      const answer = dropEchoes(String(a.content || '')).trim();
      if (!answer) continue;
      const att = u.attachments || [];
      const userMsg = { role: 'user', content: [u.content || '', attachmentText(att)].filter(Boolean).join('\n\n') };
      const imgs = imagesOf(att);
      if (imgs.length && imagesLeft > 0) { userMsg.images = imgs; imagesLeft--; }
      past.unshift(userMsg, { role: 'assistant', content: answer });
      i--;
    }
    const att = attachments || [];
    const content = [text || (att.length ? 'מה אתה אומר על זה?' : ''), attachmentText(att)].filter(Boolean).join('\n\n');
    const last = { role: 'user', content };
    const imgs = imagesOf(att);
    if (imgs.length) last.images = imgs;
    return [
      { role: 'system', content: systemPrompt({ petName, userName }) },
      ...pickExamples(text || content, petName, liked),
      ...past,
      { role: 'system', content: contextNote({ userName, activity, facts }) },
      last,
    ];
  }

  // ------------------------------------------------------------------ cleaning the answer
  // Lines where the model repeats its own instructions instead of answering.
  const ECHO = [
    /ענה באנגלית|תענה באנגלית|לענות באנגלית/, /אם המשתמש (כתב|כותב|יכתוב)/, /רק בעברית/,
    /כתוב רק את התשובה|אל תכתוב את המחשבות/, /1-3 משפטים|משפט עד שלושה/, /בלי כותרות|בלי טבלאות/,
    /תישאר בדמות|הישאר בדמות/, /^\s*[-*•]?\s*כללים\s*:?\s*$/, /^\s*(הקשר|context)\s*:/i,
    /answer in (english|hebrew)|reply in (english|hebrew)|only if the user|system prompt/i,
  ];
  const isEcho = (line) => ECHO.some((re) => re.test(line));
  function dropEchoes(text) {
    return text.split('\n').filter((l) => !isEcho(l)).join('\n').replace(/^\s+/, '');
  }

  function stripThinking(text) {
    // Some templates open the think block in the prompt, so only "</think>" shows up.
    const end = text.lastIndexOf('</think>');
    if (end >= 0) text = text.slice(end + '</think>'.length);
    return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<think>[\s\S]*$/, '').replace(/^\s+/, '');
  }

  /* Hold the stream until the first line that is mostly Hebrew, and drop a long English
   * preamble before it. Returns the text to show, or null while still undecided. */
  function hebrewView(text, done) {
    const letters = (s, re) => (s.match(re) || []).length;
    let offset = 0;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const complete = i < lines.length - 1 || done;
      const he = letters(line, /[א-ת]/g);
      const la = letters(line, /[A-Za-z]/g);
      if (he >= 4 && he >= la) {
        const before = text.slice(0, offset);
        return letters(before, /[A-Za-z]/g) > 60 ? text.slice(offset) : text;
      }
      if (!complete) break;
      offset += line.length + 1;
    }
    if (done || text.length > 2500) return text; // no Hebrew at all (e.g. only code): show it
    return null;
  }

  function cleanReply(full, hebrew, done) {
    let t = stripThinking(full);
    if (!done) {
      // wait until the unfinished line is long enough to tell whether it is an echo
      const nl = t.lastIndexOf('\n');
      const tail = t.slice(nl + 1);
      if (tail.length < 30 && !isEcho(tail)) t = t.slice(0, nl + 1);
    }
    t = dropEchoes(t);
    const v = hebrew ? hebrewView(t, done) : t;
    return v == null ? null : (done ? v.trim() : v);
  }

  // English "let me think" text: never an answer to a Hebrew question.
  const REASONING = /^\s*(<think>\s*)?(okay|ok|alright|hmm+|so[,\s]|well[,\s]|let me|let's|first[,\s]|the user|user (says|wrote|asked)|we (need|should)|i (need|should|will|think|'ll|'m going)|wait)/i;
  const hasHebrewLine = (t) => t.split('\n').some((l) => {
    const he = (l.match(/[א-ת]/g) || []).length, la = (l.match(/[A-Za-z]/g) || []).length;
    return he >= 4 && he >= la;
  });
  // A Hebrew reply the model drafted inside its reasoning, e.g.  For example: "לא חשבתי! 😄"
  function salvageHebrew(text, userText = '') {
    const n = (x) => x.replace(/[^א-ת]/g, '');
    const quoted = [...text.matchAll(/["“”«»]([^"“”«»\n]{2,200})["“”«»]/g)].map((m) => m[1].trim())
      .filter((q) => (q.match(/[א-ת]/g) || []).length >= 6 && !/[A-Za-z]{3,}/.test(q) && !n(userText).includes(n(q)));
    return quoted.length ? quoted[quoted.length - 1] : '';
  }
  const SORRY = 'אופס, התבלבלתי לרגע 😅 אפשר לשאול אותי שוב?';

  // ------------------------------------------------------------------ talking to Ollama
  // Qwen3 "thinks out loud". `think: false` turns that off on a recent Ollama; the
  // "/no_think" text switch is only used when the server does not know `think`.
  const isQwen3 = (model) => /qwen3|cloudpet/i.test(model);
  function noThink(model, messages) {
    if (!isQwen3(model)) return messages;
    return messages.map((m, i) => (i === messages.length - 1 && m.role === 'user' ? { ...m, content: `${m.content} /no_think` } : m));
  }

  // Every request uses the same context size: a different num_ctx makes Ollama reload the model.
  const NUM_CTX = 8192;
  const KEEP_ALIVE = '1h'; // stay loaded in memory between questions
  const headers = (apiKey) => ({ 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) });
  const timeout = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

  /** Load the model into memory ahead of time so the first answer starts quickly. */
  async function warmup(url, model, apiKey) {
    if (apiKey) return true; // cloud models are always ready
    try {
      await doFetch(`${url}/api/chat`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ model, messages: [], keep_alive: KEEP_ALIVE, options: { num_ctx: NUM_CTX } }),
        signal: timeout(120000),
      });
      return true;
    } catch (_) { return false; }
  }

  /** Reads Ollama's NDJSON stream; works also where fetch gives no streaming body. */
  async function* ndjson(res) {
    if (!res.body || !res.body.getReader) {
      for (const line of (await res.text()).split('\n')) if (line.trim()) yield JSON.parse(line);
      return;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line) yield JSON.parse(line);
        }
      }
      if (buf.trim()) yield JSON.parse(buf);
    } finally {
      try { reader.cancel(); } catch (_) { /* ignore */ }
    }
  }

  async function* chatStream({ url, model, messages, signal, apiKey }) {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    const userText = (lastUser && lastUser.content) || '';
    const hebrew = isHebrew(userText) || !/[A-Za-z]/.test(userText);
    const hasImages = messages.some((m) => m.images && m.images.length);

    async function* attempt(msgs, { strict = false } = {}) {
      let thinkOption = true;
      const send = () => doFetch(`${url}/api/chat`, {
        method: 'POST',
        signal,
        headers: headers(apiKey),
        body: JSON.stringify({
          model,
          messages: thinkOption ? msgs : noThink(model, msgs),
          stream: true,
          ...(thinkOption ? { think: false } : {}),
          ...(apiKey ? {} : { keep_alive: KEEP_ALIVE }),
          options: { temperature: strict ? 0.5 : 0.7, top_p: 0.9, repeat_penalty: 1.15, num_ctx: NUM_CTX, num_predict: hasImages ? 400 : 300 },
        }),
      });
      let res = await send();
      if (res.status === 400) {
        const txt = await res.text();
        if (/think/i.test(txt)) { thinkOption = false; res = await send(); } // server/model without "think"
        else throw new Error(txt);
      }
      if (res.status === 401 || res.status === 403) throw new Error('UNAUTHORIZED');
      if (res.status === 404) throw new Error(`MODEL_MISSING:${model}`);
      if (!res.ok) throw new Error(await res.text());

      const state = { full: '', emitted: '', reasoning: false };
      let full = '', emitted = '';
      for await (const j of ndjson(res)) {
        if (j.error) throw new Error(j.error);
        if (!(j.message && j.message.content)) continue;
        full += j.message.content;
        state.full = full;
        // Hebrew question but English reasoning and no Hebrew yet: stop, try again
        if (hebrew && !emitted && full.length > 120 && REASONING.test(full) && !hasHebrewLine(stripThinking(full) || '')) {
          state.reasoning = true;
          break;
        }
        const clean = cleanReply(full, hebrew, false);
        if (clean != null && clean.startsWith(emitted) && clean.length > emitted.length) {
          yield clean.slice(emitted.length);
          emitted = clean;
          state.emitted = emitted;
        }
      }
      if (!state.reasoning) {
        const final = cleanReply(full, hebrew, true) || '';
        if (hebrew && !emitted && !hasHebrewLine(final) && REASONING.test(final)) state.reasoning = true;
        else if (final.startsWith(emitted) && final.length > emitted.length) { yield final.slice(emitted.length); state.emitted = final; }
      }
      return state;
    }

    const first = yield* attempt(messages);
    if (!first.reasoning) return;
    // Second try: a firm reminder right before the answer.
    const strictMsgs = [...messages.slice(0, -1),
      { role: 'system', content: 'ענה עכשיו ישירות למשתמש, בעברית בלבד, במשפט או שניים. אל תחשוב בקול ואל תכתוב באנגלית.' },
      messages[messages.length - 1]];
    const second = yield* attempt(strictMsgs, { strict: true });
    if (!second.reasoning) return;
    yield salvageHebrew(second.full, userText) || salvageHebrew(first.full, userText) || SORRY;
  }

  async function status(url, apiKey) {
    try {
      const r = await doFetch(`${url}/api/tags`, { headers: headers(apiKey), signal: timeout(4000) });
      const j = await r.json();
      return { running: true, models: (j.models || []).map((m) => m.name) };
    } catch (_) {
      return { running: false, models: [] };
    }
  }

  async function pull(url, model, onProgress) {
    const res = await doFetch(`${url}/api/pull`, { method: 'POST', headers: headers(), body: JSON.stringify({ model, stream: true }) });
    if (!res.ok) throw new Error(await res.text());
    for await (const j of ndjson(res)) {
      if (j.error) throw new Error(j.error);
      onProgress({ status: j.status, completed: j.completed || 0, total: j.total || 0 });
    }
  }

  // Only worth a model call when the user says something about themselves.
  const ABOUT_ME = /(^|\s)(אני|אנחנו|שלי|קוראים לי|השם שלי|אוהב|אוהבת|יש לי|נולדתי|גר |גרה )|\b(i am|i'm|my |i like|i love|i have|call me)\b/i;

  /** Ask the model to pull out lasting facts ("likes pizza") from what the user said. */
  async function extractFacts({ url, model, userText, known, signal, apiKey }) {
    if (!ABOUT_ME.test(userText)) return [];
    try {
      const res = await doFetch(`${url}/api/chat`, {
        signal,
        method: 'POST',
        headers: headers(apiKey),
        body: JSON.stringify({
          model, stream: false, think: false, ...(apiKey ? {} : { format: 'json', keep_alive: KEEP_ALIVE }),
          messages: [
            { role: 'system', content: 'Extract lasting personal facts the user states about themselves (name, likes, hobbies, pets, birthday, job). Return only JSON {"facts":["..."]} with short Hebrew phrases, or {"facts":[]} if none. Ignore questions and temporary things.' },
            { role: 'user', content: `Known: ${JSON.stringify(known)}\nMessage: ${userText}` },
          ],
          options: { temperature: 0, num_ctx: NUM_CTX, num_predict: 120 },
        }),
      });
      if (!res.ok) return [];
      const j = await res.json();
      const m = String(j.message.content).match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(m ? m[0] : '{}');
      return Array.isArray(parsed.facts) ? parsed.facts.filter((f) => typeof f === 'string').slice(0, 3) : [];
    } catch (_) {
      return [];
    }
  }

  /** A short title for a new chat, from its first message. */
  function chatTitle(text, attachments = []) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t) return t.length > 32 ? t.slice(0, 30) + '…' : t;
    const a = attachments[0];
    return a ? (a.kind === 'image' ? '🖼️ ' : a.kind === 'video' ? '🎬 ' : '📄 ') + a.name : 'שיחה חדשה';
  }

  const api = { setFetch, systemPrompt, buildMessages, pickExamples, similarity, dropEchoes, cleanReply, chatStream, status, pull, extractFacts, warmup, chatTitle, isHebrew };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CloudBrain = api;
})(typeof window !== 'undefined' ? window : globalThis);
