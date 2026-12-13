/*
 * The pet's brain: talks to a local, free LLM through Ollama (default: Qwen).
 * Ollama runs on the user's PC, so chats never leave the computer.
 */

const HEB = /[֐-׿]/;
const isHebrew = (text) => HEB.test(text || '');

// The instructions are written in Hebrew, as plain prose: a bullet list of rules makes
// small models recite the rules back ("answer in English only if...") instead of talking.
function systemPrompt({ petName, userName }) {
  const who = userName || 'החבר שלך';
  return [
    `אתה ${petName}, רובוט-ענן קטן, שובב וחמוד שגר על שולחן העבודה של ${who}. הפנים שלך הן מסך קטן, ואתה מטייל על שורת המשימות, מטפס על חלונות ומציץ מאחוריהם.`,
    `אתה מדבר עם ${who} בעברית פשוטה וטבעית, כמו חבר טוב: עונה ישר לעניין, במשפט עד שלושה, בחום ובקצת הומור. כשמבקשים ממך הסבר או שלבים, אתה מסביר בבירור.`,
    'אתה עוזר באמת, ואם אתה לא יודע משהו אתה אומר את זה בכנות.',
  ].join('\n');
}

// Things that change between questions (time, what the pet is doing). They go right
// before the question, so the long fixed start of the conversation stays cached in Ollama.
function contextNote({ userName, activity, facts }) {
  const who = userName || 'החבר שלך';
  const time = new Date().toLocaleString('he-IL', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  return [
    `עכשיו ${time}, ולפני רגע ${activity || 'הסתובבת על המסך'}.`,
    facts && facts.length ? `אתה זוכר על ${who}: ${facts.join('; ')}.` : '',
  ].filter(Boolean).join(' ');
}

// A few example exchanges show the model what a normal answer looks like.
function examples(petName) {
  return [
    { role: 'user', content: 'היי, מה קורה?' },
    { role: 'assistant', content: 'היי! 😊 הכל טוב, בדיוק טיפסתי על חלון ונהניתי מהנוף. מה איתך?' },
    { role: 'user', content: 'איך קוראים לך?' },
    { role: 'assistant', content: `קוראים לי ${petName}! אני הענן הקטן שגר לך על המסך ☁️` },
    { role: 'user', content: 'כמה זה 12 כפול 4?' },
    { role: 'assistant', content: '12 כפול 4 זה 48.' },
  ];
}

/** System prompt + examples + recent history + the new message, ready for the model. */
function buildMessages({ petName, userName, activity, facts, history, text }) {
  const past = [];
  const h = (history || []).slice(-12);
  for (let i = 0; i + 1 < h.length; i++) {
    // skip old answers that were broken (empty, or recited the instructions)
    if (h[i].role === 'user' && h[i + 1].role === 'assistant') {
      const a = dropEchoes(String(h[i + 1].content || '')).trim();
      if (a) past.push(h[i], { role: 'assistant', content: a });
      i++;
    }
  }
  return [
    { role: 'system', content: systemPrompt({ petName, userName }) },
    ...examples(petName),
    ...past,
    { role: 'system', content: contextNote({ userName, activity, facts }) },
    { role: 'user', content: text },
  ];
}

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
  // Some Qwen3 templates open the think block in the prompt, so only "</think>" shows up.
  const end = text.lastIndexOf('</think>');
  if (end >= 0) text = text.slice(end + '</think>'.length);
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<think>[\s\S]*$/, '').replace(/^\s+/, '');
}

/*
 * When the user writes Hebrew, small models sometimes "think out loud" in English
 * paragraphs and only then answer in Hebrew. Hold the stream until the first line
 * that is mostly Hebrew, and drop an English preamble before it.
 * Returns the text to show, or null while still undecided.
 */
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

// Qwen3 "thinks out loud" before answering. `think: false` turns that off on a recent
// Ollama; the "/no_think" text switch is only used when the server does not know `think`.
const isQwen3 = (model) => /qwen3|cloudpet/i.test(model);
function noThink(model, messages) {
  if (!isQwen3(model)) return messages;
  return messages.map((m, i) => (i === messages.length - 1 && m.role === 'user' ? { ...m, content: `${m.content} /no_think` } : m));
}

// Every request uses the same context size: a different num_ctx makes Ollama reload the model.
const NUM_CTX = 4096;
const KEEP_ALIVE = '1h'; // stay loaded in memory between questions

/** Load the model into memory ahead of time so the first answer starts quickly. */
async function warmup(url, model) {
  try {
    await fetch(`${url}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [], keep_alive: KEEP_ALIVE, options: { num_ctx: NUM_CTX } }),
      signal: AbortSignal.timeout(120000),
    });
    return true;
  } catch (_) { return false; }
}

// English "let me think" text: never an answer to a Hebrew question.
const REASONING = /^\s*(<think>\s*)?(okay|ok|alright|hmm+|so[,\s]|well[,\s]|let me|let's|first[,\s]|the user|user (says|wrote|asked)|we (need|should)|i (need|should|will|think|'ll|'m going)|wait)/i;
const hasHebrewLine = (t) => t.split('\n').some((l) => {
  const he = (l.match(/[א-ת]/g) || []).length, la = (l.match(/[A-Za-z]/g) || []).length;
  return he >= 4 && he >= la;
});
// A Hebrew reply the model drafted inside its reasoning, e.g.  For example: "לא חשבתי! 😄"
function salvageHebrew(text, userText = '') {
  const norm = (x) => x.replace(/[^א-ת]/g, '');
  const quoted = [...text.matchAll(/["“”«»]([^"“”«»\n]{2,200})["“”«»]/g)].map((m) => m[1].trim())
    .filter((q) => (q.match(/[א-ת]/g) || []).length >= 6 && !/[A-Za-z]{3,}/.test(q) && !norm(userText).includes(norm(q)));
  return quoted.length ? quoted[quoted.length - 1] : '';
}
const SORRY = 'אופס, התבלבלתי לרגע 😅 אפשר לשאול אותי שוב?';

async function* chatStream({ url, model, messages, signal }) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const hebrew = isHebrew(lastUser && lastUser.content);

  async function* attempt(msgs, { strict = false } = {}) {
    let thinkOption = true;
    const send = () => fetch(`${url}/api/chat`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: thinkOption ? msgs : noThink(model, msgs),
        stream: true,
        ...(thinkOption ? { think: false } : {}),
        keep_alive: KEEP_ALIVE,
        options: { temperature: strict ? 0.5 : 0.7, top_p: 0.9, repeat_penalty: 1.15, num_ctx: NUM_CTX, num_predict: 250 },
      }),
    });
    let res = await send();
    if (res.status === 400) {
      const txt = await res.text();
      if (/think/i.test(txt)) { thinkOption = false; res = await send(); } // server/model without "think"
      else throw new Error(txt);
    }
    if (res.status === 404) throw new Error(`MODEL_MISSING:${model}`);
    if (!res.ok) throw new Error(await res.text());

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '', full = '', emitted = '';
    const state = { full: '', emitted: '', reasoning: false };
    outer: for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        const j = JSON.parse(line);
        if (j.error) throw new Error(j.error);
        if (!(j.message && j.message.content)) continue;
        full += j.message.content;
        state.full = full;
        // Hebrew question but English reasoning and no Hebrew yet: stop, try again
        if (hebrew && !emitted && full.length > 120 && REASONING.test(full) && !hasHebrewLine(stripThinking(full) || '')) {
          state.reasoning = true;
          try { reader.cancel(); } catch (_) { /* ignore */ }
          break outer;
        }
        const clean = cleanReply(full, hebrew, false);
        if (clean != null && clean.startsWith(emitted) && clean.length > emitted.length) {
          yield clean.slice(emitted.length);
          emitted = clean;
          state.emitted = emitted;
        }
      }
    }
    if (!state.reasoning) {
      let final = cleanReply(full, hebrew, true) || '';
      // a Hebrew question must never get an English monologue back
      if (hebrew && !emitted && (!hasHebrewLine(final) && REASONING.test(final))) { state.reasoning = true; }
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
  const asked = (lastUser && lastUser.content) || '';
  yield salvageHebrew(second.full, asked) || salvageHebrew(first.full, asked) || SORRY;
}

async function status(url) {
  try {
    const r = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(2500) });
    const j = await r.json();
    return { running: true, models: (j.models || []).map((m) => m.name) };
  } catch (_) {
    return { running: false, models: [] };
  }
}

async function pull(url, model, onProgress) {
  const res = await fetch(`${url}/api/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, stream: true }),
  });
  if (!res.ok) throw new Error(await res.text());
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      const j = JSON.parse(line);
      if (j.error) throw new Error(j.error);
      onProgress({ status: j.status, completed: j.completed || 0, total: j.total || 0 });
    }
  }
}

/** Ask the model to pull out durable facts ("likes pizza") from the last exchange. */
// Only worth a model call when the user says something about themselves.
const ABOUT_ME = /(^|\s)(אני|אנחנו|שלי|קוראים לי|השם שלי|אוהב|אוהבת|יש לי|נולדתי|גר |גרה )|\b(i am|i'm|my |i like|i love|i have|call me)\b/i;

async function extractFacts({ url, model, userText, known, signal }) {
  if (!ABOUT_ME.test(userText)) return [];
  try {
    const res = await fetch(`${url}/api/chat`, {
      signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, stream: false, think: false, format: 'json',
        messages: [
          { role: 'system', content: 'Extract lasting personal facts the user states about themselves (name, likes, hobbies, pets, birthday, job). Return JSON {"facts":["..."]} with short English phrases, or {"facts":[]} if none. Ignore questions and temporary things.' },
          { role: 'user', content: `Known: ${JSON.stringify(known)}\nMessage: ${userText}${isQwen3(model) ? ' /no_think' : ''}` },
        ],
        keep_alive: KEEP_ALIVE,
        options: { temperature: 0, num_ctx: NUM_CTX, num_predict: 120 },
      }),
    });
    if (!res.ok) return [];
    const j = await res.json();
    const parsed = JSON.parse(j.message.content);
    return Array.isArray(parsed.facts) ? parsed.facts.filter((f) => typeof f === 'string').slice(0, 3) : [];
  } catch (_) {
    return [];
  }
}

module.exports = { systemPrompt, buildMessages, dropEchoes, chatStream, status, pull, extractFacts, warmup, cleanReply };
