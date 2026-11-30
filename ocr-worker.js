/* Background text reader. Runs the PaddleOCR models off the main thread, so the camera
   preview and animations never freeze while a frame is being read. */
const ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
importScripts(ORT_BASE + 'ort.wasm.min.js');
ort.env.wasm.wasmPaths = ORT_BASE;
ort.env.wasm.numThreads = 1;

const models = {};
let queue = Promise.resolve(); // one inference at a time

async function fetchWithProgress(url, onProgress, expected) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Download failed: ' + url);
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  // The size header can be the compressed size, so it's only used for a rough progress figure.
  const total = +res.headers.get('content-length') || expected || 1e7;
  const reader = res.body.getReader(), chunks = [];
  let got = 0, lastSent = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    const p = Math.min(0.99, got / total);
    if (p - lastSent > 0.01) { lastSent = p; onProgress(p); }
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

async function load({ id, which, model, dict, size }) {
  if (models[which]) return postMessage({ id, done: true });
  const [bytes, keys] = await Promise.all([
    fetchWithProgress(model, p => postMessage({ id, progress: p }), size),
    dict ? fetch(dict).then(r => { if (!r.ok) throw new Error('Download failed'); return r.text(); }) : null,
  ]);
  const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  let words = null;
  if (keys) {
    words = keys.split(/\r?\n/);
    if (words[words.length - 1] === '') words.pop();
    words = ['', ...words, ' ']; // index 0 = CTC blank, last = space
  }
  models[which] = { session, dict: words };
  postMessage({ id, done: true });
}

async function run({ id, which, data, W, H }) {
  const m = models[which];
  if (!m) throw new Error('Model not loaded: ' + which);
  const { session, dict } = m;
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, H, W]) });
  const o = out[session.outputNames[0]], [, T, C] = o.dims;
  let text = '', prev = 0;
  const pos = [];
  for (let t = 0; t < T; t++) {
    let best = 0, bv = -Infinity;
    for (let k = 0; k < C; k++) { const v = o.data[t * C + k]; if (v > bv) { bv = v; best = k; } }
    if (best !== prev && best !== 0) { text += dict[best]; for (let i = 0; i < dict[best].length; i++) pos.push((t + 0.5) / T); }
    prev = best;
  }
  postMessage({ id, text, pos });
}

/* Text detection: returns a map of how likely each pixel is to be part of text. */
async function detect({ id, data, W, H }) {
  const m = models.det;
  if (!m) throw new Error('Model not loaded: det');
  const out = await m.session.run({ [m.session.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, H, W]) });
  const o = out[m.session.outputNames[0]];
  const map = new Float32Array(o.data);
  postMessage({ id, map, W: o.dims[3], H: o.dims[2] }, [map.buffer]);
}

onmessage = e => {
  const m = e.data;
  const job = m.type === 'load' ? () => load(m) : m.type === 'det' ? () => detect(m) : () => run(m);
  // Loading can happen alongside reading; reading is one at a time.
  const p = m.type === 'load' ? job() : (queue = queue.then(job, job));
  p.catch(err => postMessage({ id: m.id, error: String(err && err.message || err) }));
};
