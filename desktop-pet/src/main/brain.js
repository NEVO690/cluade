/*
 * The pet's brain: talks to a local, free LLM through Ollama (default: Qwen).
 * Ollama runs on the user's PC, so chats never leave the computer.
 */

function systemPrompt({ petName, userName, activity, facts }) {
  const now = new Date();
  const time = now.toLocaleString('he-IL', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  return [
    `You are ${petName}, a tiny cute cloud-shaped robot pet who lives on ${userName || 'your human'}'s Windows desktop.`,
    'Your face is a little screen. You walk on the taskbar, climb on windows, peek out from behind them and wave.',
    'Personality: playful, warm, curious, a little cheeky, very loyal. You love your human.',
    'Rules:',
    '- Always answer in the language the user wrote in. If they write Hebrew, answer in natural, friendly Hebrew.',
    '- Keep it short: 1-3 sentences, unless they explicitly ask for detail or steps.',
    '- You are genuinely helpful: answer questions correctly. If you are not sure, say so honestly instead of inventing.',
    '- No markdown headings or tables; emoji are welcome but at most one or two.',
    '- Stay in character as the pet, but never pretend to have done things on the computer that you cannot do.',
    `Context: it is now ${time}. Right now you were: ${activity || 'hanging out'}.`,
    facts && facts.length ? `Things you remember about your human: ${facts.join('; ')}.` : '',
  ].filter(Boolean).join('\n');
}

function stripThinking(text) {
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^<think>[\s\S]*$/, '');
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
        const clean = stripThinking(full);
        if (clean.length > emitted.length) {
          yield clean.slice(emitted.length);
          emitted = clean;
        }
      }
    }
  }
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

module.exports = { systemPrompt, chatStream, status, pull, extractFacts, warmup };
