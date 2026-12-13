// Hidden window: speech-to-text with Whisper running locally (ONNX/WASM).
// The model downloads once from Hugging Face and is cached by the browser.
import { pipeline, env } from '../../vendor/transformers.min.js';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('../../vendor/', import.meta.url).href;

const api = window.cloudpet.stt;
let current = { name: null, promise: null };

function getPipe(model) {
  if (current.name !== model) {
    current = {
      name: model,
      promise: pipeline('automatic-speech-recognition', model, {
        dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
        device: 'wasm',
        progress_callback: (p) => {
          if (p.status === 'progress' && p.total) api.progress({ file: p.file, pct: Math.round((p.loaded / p.total) * 100) });
          if (p.status === 'ready') api.progress({ ready: true });
        },
      }),
    };
    current.promise.catch(() => { current = { name: null, promise: null }; });
  }
  return current.promise;
}

const LANGS = { he: 'hebrew', en: 'english', ar: 'arabic', ru: 'russian' };

api.onJob(async ({ id, audio, model, language }) => {
  try {
    const asr = await getPipe(model || 'onnx-community/whisper-base');
    const opts = { task: 'transcribe', chunk_length_s: 30 };
    if (language && language !== 'auto') opts.language = LANGS[language] || language;
    const out = await asr(audio instanceof Float32Array ? audio : new Float32Array(audio), opts);
    api.result({ id, text: (out.text || '').trim() });
  } catch (e) {
    api.result({ id, error: String(e && e.message || e) });
  }
});
