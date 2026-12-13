/*
 * The pet's brain: talks to a local, free LLM through Ollama (default: Qwen).
 * Ollama runs on the user's PC, so chats never leave the computer.
 */

const HEB = /[֐-׿]/;
const isHebrew = (text) => HEB.test(text || '');

// The instructions are written in Hebrew: an English prompt pulls small models
// toward answering in English even when the user writes Hebrew.
function systemPrompt({ petName, userName, activity, facts }) {
  const now = new Date();
  const time = now.toLocaleString('he-IL', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  return [
    `אתה ${petName}, רובוט-ענן קטן וחמוד שגר על שולחן העבודה של ${userName || 'הבן-אדם שלך'} ב-Windows.`,
    'הפנים שלך הן מסך קטן. אתה מטייל על שורת המשימות, מטפס על חלונות, מציץ מאחוריהם ומנופף לשלום.',
    'האופי שלך: שובב, חם, סקרן, קצת חצוף ונאמן מאוד. אתה אוהב את הבן-אדם שלך.',
    'כללים:',
    '- דבר רק בעברית: עברית מלאה, טבעית, ברורה ונכונה, כמו ילד ישראלי נחמד. בלי משפטים באנגלית ובלי לתרגם את עצמך.',
    '- רק אם המשתמש כתב באנגלית, ענה באנגלית.',
    '- אל תכתוב את המחשבות או התכנון שלך. כתוב רק את התשובה עצמה.',
    '- קצר: 1-3 משפטים, אלא אם ביקשו ממך הסבר מפורט או שלבים.',
    '- תעזור באמת ותענה נכון. אם אתה לא בטוח, תגיד את זה בכנות ואל תמציא.',
    '- בלי כותרות ובלי טבלאות. אימוג׳י מותר, אחד או שניים לכל היותר.',
    '- תישאר בדמות של חיית המחמד, אבל אל תעמיד פנים שעשית במחשב דברים שאתה לא יכול לעשות.',
    `הקשר: עכשיו ${time}. ממש עכשיו היית: ${activity || 'סתם מסתובב'}.`,
    facts && facts.length ? `דברים שאתה זוכר על הבן-אדם שלך: ${facts.join('; ')}.` : '',
  ].filter(Boolean).join('\n');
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
  const t = stripThinking(full);
  return hebrew ? hebrewView(t, done) : t;
}

// Qwen3 reasons silently before answering unless told not to. `think: false` needs a
// recent Ollama; the "/no_think" soft switch works on any version, so send both.
const isQwen3 = (model) => /qwen3|cloudpet/i.test(model);
function noThink(model, messages) {
  if (!isQwen3(model)) return messages;
  return messages.map((m, i) => (i === messages.length - 1 && m.role === 'user' ? { ...m, content: `${m.content} /no_think` } : m));
}

const KEEP_ALIVE = '1h'; // stay loaded in memory between questions

/** Load the model into memory ahead of time so the first answer starts quickly. */
async function warmup(url, model) {
  try {
    await fetch(`${url}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [], keep_alive: KEEP_ALIVE }),
      signal: AbortSignal.timeout(120000),
    });
    return true;
  } catch (_) { return false; }
}

async function* chatStream({ url, model, messages, signal }) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const hebrew = isHebrew(lastUser && lastUser.content);
  messages = noThink(model, messages);
  const send = (withThink) => fetch(`${url}/api/chat`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      ...(withThink ? { think: false } : {}),
      keep_alive: KEEP_ALIVE,
      // short answers come back faster; 350 tokens is plenty for 1-3 sentences or a few steps
      options: { temperature: 0.8, top_p: 0.9, num_ctx: 4096, num_predict: 350 },
    }),
  });

  let res = await send(true);
  if (res.status === 400) {
    const txt = await res.text();
    if (/think/i.test(txt)) res = await send(false); // model without "thinking" support
    else throw new Error(txt);
  }
  if (res.status === 404) throw new Error(`MODEL_MISSING:${model}`);
  if (!res.ok) throw new Error(await res.text());

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let full = '';
  let emitted = '';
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
      if (j.message && j.message.content) {
        full += j.message.content;
        const clean = cleanReply(full, hebrew, false);
        if (clean != null && clean.startsWith(emitted) && clean.length > emitted.length) {
          yield clean.slice(emitted.length);
          emitted = clean;
        }
      }
    }
  }
  // end of answer: release anything still held back
  const final = cleanReply(full, hebrew, true) || '';
  if (final.startsWith(emitted) && final.length > emitted.length) yield final.slice(emitted.length);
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
        options: { temperature: 0, num_predict: 120 },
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

module.exports = { systemPrompt, chatStream, status, pull, extractFacts, warmup, cleanReply };
