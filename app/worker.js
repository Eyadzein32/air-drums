// Runs hand or body tracking off the main thread so drawing and sound never wait for it.
self.exports = {}; self.module = { exports: self.exports };
importScripts('v/vision.js');
(() => {   // kept apart from the library's own names
let SURE = { minHandDetectionConfidence: 0.22, minHandPresenceConfidence: 0.3, minTrackingConfidence: 0.3 };
const VisionLib = Object.keys(self.module.exports).length ? self.module.exports : self.exports;
let landmarker = null, trackMode = 'hands', lastT = 0;
let helper = null, helped = null, phone = false, solo = false;
async function load(m, also) {
  trackMode = m;
  const base = new URL('.', self.location.href).href;
  const files = { wasmLoaderPath: base + 'v/vision_wasm_internal.js', wasmBinaryPath: base + 'v/vision_wasm_internal.wasm' };
  const buf = new Uint8Array(await (await fetch(base + (m === 'hands' ? 'v/hand.bin' : 'v/pose.bin'))).arrayBuffer());
  let err; const made = [];
  for (const delegate of ['GPU', 'CPU']) {
    try {
      const baseOptions = { modelAssetBuffer: buf.slice(), delegate };
      const canvas = new OffscreenCanvas(1, 1);
      const one = m === 'hands'
        ? await VisionLib.HandLandmarker.createFromOptions(files, { baseOptions, canvas, runningMode: 'VIDEO', numHands: 2, ...SURE })
        : await VisionLib.PoseLandmarker.createFromOptions(files, { baseOptions, canvas, runningMode: 'VIDEO', numPoses: 1 });
      const warm = new OffscreenCanvas(256, 256); warm.getContext('2d').fillRect(0, 0, 256, 256);
      let ms = 0; for (let i = 0; i < 4; i++) { const t = performance.now(); one.detectForVideo(warm, lastT = Math.max(lastT + .1, t)); if (i) ms += (performance.now() - t) / 3; }
      made.push({ one, delegate, ms });
    } catch (e) { err = e; }
  }
  if (made.length) {
    made.sort((x, y) => x.ms - y.ms); landmarker = made[0].one; engine = made[0].delegate; spare = made[1] || null; if (spare && spare.ms > 3 * made[0].ms + 5) { spare.one.close(); spare = null; }
    if (also) { const r = await also; if (r.error) solo = true; }      // no room for a second hand finder: use one
    return postMessage({ ready: made[0].delegate });
  }
  postMessage({ error: String(err && err.message || err) });
}
// The first test uses an empty picture. Once real hands are in view, time both engines on them and keep the winner.
let engine = '', spare = null, trial = [], first = 0;
function tune(ms) {
  if (!spare) return; trial.push(ms); if (trial.length < 25) return;
  const mid = trial.sort((a, b) => a - b)[12]; trial = [];
  if (!first) { first = mid; const x = { one: landmarker, delegate: engine }; landmarker = spare.one; engine = spare.delegate; spare = x; return; }
  // Phones: the processor leaves the graphics chip free to draw, so it wins unless it is clearly slower.
  const lean = phone ? (engine === 'CPU' ? 1.5 : 1 / 1.5) : 1; if (first * lean < mid) { landmarker.close(); landmarker = spare.one; engine = spare.delegate; } else spare.one.close();
  spare = null; postMessage({ engine });
}
const TILE = .58;
function look(img) { lastT = Math.max(lastT + 0.1, performance.now()); return (landmarker.detectForVideo(img, lastT).landmarks || []).map(h => h.map(p => [p.x, p.y, p.visibility === undefined ? 1 : p.visibility])); }
// The two halves overlap in the middle. Put points back on the whole picture and drop the double.
function merge(L, R) {
  const all = [...L.map(l => ({ l: l.map(p => [p[0] * TILE, p[1], 1]), s: 0 })), ...R.map(l => ({ l: l.map(p => [1 - TILE + p[0] * TILE, p[1], 1]), s: 1 }))], out = [];
  for (const h of all) { h.x = (h.l[0][0] + h.l[9][0]) / 2; h.y = (h.l[0][1] + h.l[9][1]) / 2; h.z = Math.max(.02, Math.hypot(h.l[0][0] - h.l[9][0], (h.l[0][1] - h.l[9][1]) * .56)); h.edge = h.s ? h.x - (1 - TILE) : TILE - h.x; }
  all.sort((a, b) => b.edge - a.edge); for (const h of all) if (!out.some(o => Math.hypot(o.x - h.x, (o.y - h.y) * .56) < Math.max(o.z, h.z) * .8)) out.push(h);
  return out.slice(0, 2).map(h => h.l);
}
onmessage = async e => {
  const d = e.data; if (d.phone) phone = true; if (d.sure) SURE = d.sure;
  if (d.load === 'half') { await load('hands'); trackMode = 'half'; return; }
  if (d.load === 'hands' && phone) { solo = true; return load('hands'); }      // phones: one hand finder keeps the picture smooth
  if (d.load === 'hands') {
    helper = new Worker('worker.js'); const up = new Promise(r => { helper.onmessage = q => { if (q.data.half) { helped && helped(q.data.half); } else if (q.data.ready || q.data.error) r(q.data); }; }); helper.postMessage({ load: 'half', phone });
    const a = up; await load('hands', a); return;
  }
  if (d.load) return load(d.load);
  const t0 = performance.now(); let out = [], real = 0;
  if (trackMode === 'half') { try { if (landmarker) out = look(d.frame); } catch (err) {} d.frame.close(); postMessage({ half: out }); if (out.length) tune(performance.now() - t0); return; }
  try {
    if (landmarker && trackMode === 'hands' && solo) { out = look(d.frame); real = out.length; if (!phone) out = bridge(d.frame, out, d.t / 1000); if (real) tune(performance.now() - t0); }
    else if (landmarker && trackMode === 'hands') {
      const W = d.frame.width, H = d.frame.height, w = Math.round(W * TILE), [A, B] = await Promise.all([createImageBitmap(d.frame, 0, 0, w, H), createImageBitmap(d.frame, W - w, 0, w, H)]);
      const other = new Promise(r => { helped = r; setTimeout(() => r([]), 250); }); helper.postMessage({ frame: B }, [B]); const t1 = performance.now(), L = look(A); A.close(); if (L.length) tune(performance.now() - t1);
      out = merge(L, await other);
      real = out.length; out = bridge(d.frame, out, d.t / 1000);
    } else if (landmarker) out = look(d.frame);
  } catch (err) { postMessage({ error: String(err.message || err) }); }
  const ms = performance.now() - t0;
  if (phone && trackMode === 'hands') { d.frame.close(); postMessage({ t: d.t, out, real, ms }); }
  else if (trackMode === 'hands') postMessage({ t: d.t, out, real, ms, frame: d.frame }, [d.frame]); else { d.frame.close(); postMessage({ t: d.t, out, ms }); if (out.length) tune(ms); }
};

/* When a fast hand smears, the hand model lets go for a few frames. While it still sees the hand we learn that hand's
   colour against what is around it, and while it does not, we follow that colour from where the hand was heading. */
const BW = 256, slots = []; let bcv = null, bcx = null, bn = 0;
function small(f) { const h = Math.round(BW * f.height / f.width); if (!bcv || bcv.height !== h) { bcv = new OffscreenCanvas(BW, h); bcx = bcv.getContext('2d', { willReadFrequently: true }); } bcx.drawImage(f, 0, 0, BW, h); return bcx.getImageData(0, 0, BW, h); }
const bin = (d, p) => { const r = d[p], g = d[p + 1], b = d[p + 2], s = r + g + b + 1; return Math.min(23, r / s * 36 | 0) * 24 + Math.min(23, g / s * 48 | 0); };   // colour without brightness
function around(im, x, y, R, f) { const W = im.width, H = im.height, x0 = Math.max(0, x - R | 0), x1 = Math.min(W - 1, x + R | 0), y0 = Math.max(0, y - R | 0), y1 = Math.min(H - 1, y + R | 0); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const q = Math.hypot(i - x, j - y) / R; if (q <= 1) f((j * W + i) * 4, i, j, q); } }
function learnHand(k, im) {
  const a = new Float32Array(576), b = new Float32Array(576); let na = 0, nb = 0; const X = k.x * im.width, Y = k.y * im.width;
  around(im, X, Y, k.R * 2.6, (p, i, j, q) => { const c = bin(im.data, p); if (q < .3) { a[c]++; na++; } else if (q > .62) { b[c]++; nb++; } });
  if (na < 12) return; const w = new Float32Array(576); for (let i = 0; i < 576; i++) if (a[i]) w[i] = (a[i] / na) / (a[i] / na + .8 * b[i] / Math.max(1, nb));
  k.w = k.w ? k.w.map((v, i) => v * .6 + w[i] * .4) : w; k.ref = fit(k, im, X, Y, k.R).m;
}
function fit(k, im, x, y, R) { let s = 0, sx = 0, sy = 0, n = 0; around(im, x, y, R, (p, i, j, q) => { const v = k.w[bin(im.data, p)] * (1 - q * q * .6); s += v; sx += v * i; sy += v * j; n++; }); return { m: n ? s / n : 0, x: s ? sx / s : x, y: s ? sy / s : y }; }
function bridge(frame, out, t) {
  const asp = frame.height / frame.width, info = out.map(l => { const c = [0, 5, 9, 17].reduce((s, i) => [s[0] + l[i][0] / 4, s[1] + l[i][1] * asp / 4], [0, 0]), R = Math.max(Math.hypot(l[0][0] - l[9][0], (l[0][1] - l[9][1]) * asp), Math.hypot(l[5][0] - l[17][0], (l[5][1] - l[17][1]) * asp) * 1.3, .02) * BW * .75; return { l, x: c[0], y: c[1], R }; });
  if (info.length === 2 && Math.hypot(info[0].x - info[1].x, info[0].y - info[1].y) * BW < info[0].R * .6) info.pop();
  for (let i = slots.length - 1; i >= 0; i--) if (t - slots[i].seen > .14) slots.splice(i, 1);
  const pairs = []; for (const k of slots) { const dt = t - k.t; for (const h of info) pairs.push([Math.hypot(k.x + k.vx * dt * .7 - h.x, k.y + k.vy * dt * .7 - h.y), k, h]); } pairs.sort((a, b) => a[0] - b[0]);
  const used = new Set(), res = []; let im = null; bn++;
  for (const [d, k, h] of pairs) if (!used.has(k) && !used.has(h) && d < .3) { used.add(k); used.add(h); const dt = Math.max(.004, t - k.t); k.vx = (h.x - k.x) / dt; k.vy = (h.y - k.y) / dt; Object.assign(k, { x: h.x, y: h.y, R: h.R, l: h.l, t, seen: t }); res.push(h.l); if (bn % 4 === 0 || !k.w) learnHand(k, im = im || small(frame)); }
  for (const h of info) if (!used.has(h)) { res.push(h.l); if (slots.length < 2) { const k = { x: h.x, y: h.y, R: h.R, l: h.l, t, seen: t, vx: 0, vy: 0, w: null, ref: 0 }; slots.push(k); used.add(k); learnHand(k, im = im || small(frame)); } }
  for (const k of slots) {
    if (used.has(k) || !k.w || res.length >= 2) continue; im = im || small(frame); const dt = Math.max(.004, t - k.t); let best = null;
    for (const f of [0, .5, 1, 1.4]) { let x = (k.x + k.vx * dt * f) * BW, y = (k.y + k.vy * dt * f) * BW, r; for (let i = 0; i < 6; i++) { r = fit(k, im, x, y, k.R * (i < 3 ? 1.35 : 1)); const e = Math.hypot(r.x - x, r.y - y); x = r.x; y = r.y; if (e < .4) break; } const far = Math.hypot(x - (k.x + k.vx * dt) * BW, y - (k.y + k.vy * dt) * BW) / (k.R * 4); const sc = r.m * (1 - Math.min(.6, far)); if (!best || sc > best.sc) best = { sc, m: r.m, x, y }; }
    if (!best || best.m < k.ref * .6 || best.x < 2 || best.x > BW - 3 || best.y < 2 || best.y > im.height - 3) continue;
    const nx = best.x / BW, ny = best.y / BW, dx = nx - k.x, dy = ny - k.y; k.vx = dx / dt; k.vy = dy / dt; k.x = nx; k.y = ny; k.t = t; k.l = k.l.map(p => [p[0] + dx, p[1] + dy / asp, p[2]]); res.push(k.l);
  }
  return res;
}
})();
