// Copies the only runtime files we need from node_modules into src/vendor,
// so the installer doesn't ship hundreds of MB of unused packages.
const fs = require('fs');
const path = require('path');
const nm = path.join(__dirname, '..', 'node_modules');
const dst = path.join(__dirname, '..', 'src', 'vendor');
fs.mkdirSync(dst, { recursive: true });
const files = [
  // speech-to-text (Whisper)
  ['@huggingface/transformers/dist/transformers.min.js', 'transformers.min.js'],
  ['@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm', 'ort-wasm-simd-threaded.jsep.wasm'],
  ['@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.mjs'],
  // reading attached PDF and Word files
  ['pdfjs-dist/legacy/build/pdf.min.mjs', 'pdf.min.mjs'],
  ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'],
  ['mammoth/mammoth.browser.min.js', 'mammoth.browser.min.js'],
];
for (const [from, to] of files) fs.copyFileSync(path.join(nm, from), path.join(dst, to));
console.log('vendor files copied to src/vendor');
