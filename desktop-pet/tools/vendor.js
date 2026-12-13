// Copies the only runtime files we need from node_modules into src/vendor,
// so the installer doesn't ship hundreds of MB of unused packages.
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'node_modules', '@huggingface', 'transformers', 'dist');
const dst = path.join(__dirname, '..', 'src', 'vendor');
fs.mkdirSync(dst, { recursive: true });
for (const f of ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.wasm', 'ort-wasm-simd-threaded.jsep.mjs']) {
  fs.copyFileSync(path.join(src, f), path.join(dst, f));
}
console.log('vendor files copied to src/vendor');
