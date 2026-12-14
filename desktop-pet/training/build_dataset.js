/*
 * Builds the training files from the hand-written Hebrew examples and from your 👍/👎
 * (exported in CloudPet: settings ← "ייצוא נתוני אימון").
 *
 *   node build_dataset.js [cloudpet-feedback.jsonl ...]
 *
 * Writes:
 *   dataset.jsonl     chat examples for finetune.py (SFT): examples + answers you liked
 *   dpo.jsonl         (prompt, chosen, rejected) pairs from your likes/dislikes, for preference training
 *   Modelfile.quick   a ready Ollama model "cloudpet" on top of Gemma 4 with the examples built in
 */
const fs = require('fs');
const path = require('path');
const brain = require('../src/renderer/shared/brain');
const EXAMPLES = require('../src/renderer/shared/examples-he');

const PET = 'ענני';
const system = brain.systemPrompt({ petName: PET, userName: '' });
const sft = EXAMPLES.map(([q, a]) => ({ q, a: a.replace(/\{name\}/g, PET) }));
const dpo = [];

for (const file of process.argv.slice(2)) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const r = JSON.parse(line);
    if (r.type === 'liked') sft.push({ q: r.prompt, a: r.answer });
    if (r.type === 'pair') { dpo.push({ prompt: r.prompt, chosen: r.chosen, rejected: r.rejected }); sft.push({ q: r.prompt, a: r.chosen }); }
  }
}

const seen = new Set();
const rows = sft.filter((p) => p.q && p.a && !seen.has(p.q + '\u0000' + p.a) && seen.add(p.q + '\u0000' + p.a));
fs.writeFileSync(path.join(__dirname, 'dataset.jsonl'), rows.map((p) => JSON.stringify({
  messages: [{ role: 'system', content: system }, { role: 'user', content: p.q }, { role: 'assistant', content: p.a }],
})).join('\n') + '\n');
fs.writeFileSync(path.join(__dirname, 'dpo.jsonl'), dpo.map((d) => JSON.stringify({
  prompt: [{ role: 'system', content: system }, { role: 'user', content: d.prompt }],
  chosen: [{ role: 'assistant', content: d.chosen }],
  rejected: [{ role: 'assistant', content: d.rejected }],
})).join('\n') + (dpo.length ? '\n' : ''));

// Ollama model with the persona and a handful of example turns (no GPU needed)
const q = (s) => s.replace(/"""/g, '"');
const pick = rows.filter((p) => brain.isHebrew(p.a)).slice(0, 12);
const modelfile = [
  '# ענני על בסיס Gemma 4, בלי אימון: אישיות + דוגמאות בעברית.',
  '#   ollama pull gemma4:e2b',
  '#   ollama create cloudpet -f Modelfile.quick',
  'FROM gemma4:e2b',
  '',
  'PARAMETER temperature 0.7',
  'PARAMETER top_p 0.9',
  'PARAMETER repeat_penalty 1.15',
  'PARAMETER num_ctx 8192',
  '',
  `SYSTEM """${q(system)}"""`,
  '',
  ...pick.flatMap((p) => [`MESSAGE user """${q(p.q)}"""`, `MESSAGE assistant """${q(p.a)}"""`]),
  '',
].join('\n');
fs.writeFileSync(path.join(__dirname, 'Modelfile.quick'), modelfile);
console.log(`dataset.jsonl: ${rows.length} examples · dpo.jsonl: ${dpo.length} pairs · Modelfile.quick: ${pick.length} built-in examples`);
