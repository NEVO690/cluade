// Speech-to-text on the phone: Whisper running in the app (downloads once, then works offline).
import { pipeline, env } from './vendor/transformers.min.js';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;

const MODEL = 'onnx-community/whisper-base';
const LANGS = { he: 'hebrew', en: 'english' };
let pipe = null;

function load() {
  if (!pipe) {
    pipe = pipeline('automatic-speech-recognition', MODEL, {
      dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
      device: 'wasm',
      progress_callback: (p) => {
        const cb = window.__sttProgress;
        if (!cb) return;
        if (p.status === 'progress' && p.total) cb({ pct: Math.round((p.loaded / p.total) * 100) });
        if (p.status === 'ready') cb({ ready: true });
      },
    });
    pipe.catch(() => { pipe = null; });
  }
  return pipe;
}

window.MobileSTT = {
  async transcribe(pcm, language = 'he') {
    try {
      const asr = await load();
      const opts = { task: 'transcribe', chunk_length_s: 30 };
      if (language && language !== 'auto') opts.language = LANGS[language] || language;
      const out = await asr(pcm, opts);
      return { text: (out.text || '').trim() };
    } catch (e) {
      return { error: String((e && e.message) || e) };
    }
  },
};
