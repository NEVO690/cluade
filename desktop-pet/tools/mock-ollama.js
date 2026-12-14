// A tiny fake Ollama for tests: answers in Hebrew and reports what it received.
const http = require('http');
const port = Number(process.argv[2] || 8787);
http.createServer((q, r) => {
  let b = '';
  q.on('data', (d) => { b += d; });
  q.on('end', () => {
    if (q.url === '/api/tags') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ models: [{ name: 'gemma4:e2b' }] })); }
    if (q.url !== '/api/chat') { r.writeHead(404); return r.end(); }
    const j = JSON.parse(b || '{}');
    if (!j.stream) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ message: { content: '{"facts":[]}' } })); }
    const last = j.messages[j.messages.length - 1];
    const reply = `היי! קיבלתי "${String(last.content).slice(0, 20)}" עם ${(last.images || []).length} תמונות 😊`;
    r.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    for (const part of reply.match(/[\s\S]{1,5}/g)) r.write(JSON.stringify({ message: { content: part } }) + '\n');
    r.end(JSON.stringify({ done: true }) + '\n');
  });
}).listen(port, '0.0.0.0', () => console.log('mock ollama on', port));
