/* Asks real Ollama models Hebrew questions through the app's brain and prints the answers
 * as GitHub annotations.   node tools/e2e-brain.js gemma4:e2b qwen3:4b */
const brain = require('../src/main/brain');
const enc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
const url = 'http://127.0.0.1:11434';
(async () => {
  for (const model of process.argv.slice(2)) {
    await brain.warmup(url, model);
    for (const q of ['היי! מה שלומך?', 'תסביר לי במשפט אחד מה זה ענן', 'what is your name?']) {
      const sys = brain.systemPrompt({ petName: 'ענני', userName: 'נבו', activity: 'sitting on the taskbar', facts: [] });
      const t0 = Date.now(); let out = '';
      try {
        for await (const c of brain.chatStream({ url, model, messages: [{ role: 'system', content: sys }, { role: 'user', content: q }] })) out += c;
      } catch (e) { out = 'ERROR ' + e.message; }
      const heb = (out.match(/[֐-׿]/g) || []).length, lat = (out.match(/[A-Za-z]/g) || []).length;
      console.log(`::notice title=Brain ${model}::${enc(`Q: ${q}\nA (${((Date.now() - t0) / 1000).toFixed(1)}s, hebrew=${heb} latin=${lat}): ${out}`)}`);
    }
  }
})();
