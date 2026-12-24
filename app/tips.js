// Follows two brightly coloured stick tips. Fast, and blur does not hurt it: a blurred tip is still that colour.
const TW = 320; let cv = null, cx = null, key = null, prev = [];
function hsv(r, g, b) { const M = Math.max(r, g, b), d = M - Math.min(r, g, b); let h = 0; if (d) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, M ? d / M : 0, M / 255]; }
const hd = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
function grab(f) { const h = Math.round(TW * f.height / f.width); if (!cv || cv.height !== h) { cv = new OffscreenCanvas(TW, h); cx = cv.getContext('2d', { willReadFrequently: true }); } cx.drawImage(f, 0, 0, TW, h); return cx.getImageData(0, 0, TW, h); }
function weigh(im) {
  const d = im.data, n = im.width * im.height, w = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2], M = Math.max(r, g, b), m = Math.min(r, g, b); if (M < 38 || (M - m) < M * key.s) continue;
    const [h, s] = hsv(r, g, b), q = 1 - hd(h, key.h) / key.w; if (q > 0) w[i] = Math.min(1, q * 1.6) * s;
  }
  return w;
}
function blobs(im) {
  const w = weigh(im), W = im.width, H = im.height, seen = new Uint8Array(W * H), out = [], st = [];
  for (let i = 0; i < w.length; i++) if (w[i] && !seen[i]) {
    let n = 0, S = 0, X = 0, Y = 0; st.push(i); seen[i] = 1;
    while (st.length) { const k = st.pop(), x = k % W, y = k / W | 0; n++; S += w[k]; X += x * w[k]; Y += y * w[k];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const a = x + dx, b = y + dy, q = b * W + a; if (a >= 0 && b >= 0 && a < W && b < H && w[q] && !seen[q]) { seen[q] = 1; st.push(q); } } }
    if (n >= 5) out.push({ x: X / S / W, y: Y / S / H, n, S });
  }
  return out;
}
// Learn the colour held inside the middle circle.
function learn(im) {
  const W = im.width, H = im.height, R = H * .11, bins = new Float32Array(36), px = [];
  for (let y = H / 2 - R | 0; y < H / 2 + R; y++) for (let x = W / 2 - R | 0; x < W / 2 + R; x++) { if (Math.hypot(x - W / 2, y - H / 2) > R) continue; const p = (y * W + x) * 4, c = hsv(im.data[p], im.data[p + 1], im.data[p + 2]); if (c[1] < .4 || c[2] < .2) continue; px.push(c); bins[c[0] / 10 | 0] += c[1] * c[1]; }
  let b = 0; for (let i = 0; i < 36; i++) { const v = k => bins[(k + 36) % 36], t = k => v(k - 1) + v(k) + v(k + 1); if (t(i) > t(b)) b = i; }
  const near = px.filter(c => hd(c[0], b * 10 + 5) < 16); if (near.length < 14) return { bad: 'pale' };
  let s = 0, k = 0; for (const c of near) { s += Math.sin(c[0] * Math.PI / 180) * c[1]; k += Math.cos(c[0] * Math.PI / 180) * c[1]; }
  const sat = near.map(c => c[1]).sort((a, z) => a - z)[near.length >> 1]; key = { h: (Math.atan2(s, k) * 180 / Math.PI + 360) % 360, s: Math.max(.3, sat * .6), w: 17 };
  let other = 0; for (const q of blobs(im)) if (Math.hypot((q.x - .5) * W, (q.y - .5) * H) > R * 1.8) other += q.n;
  const clutter = other / (W * H), skin = (key.h < 40 || key.h > 350) && sat < .68;
  if (skin || clutter > .015) { key = null; return { bad: skin ? 'skin' : 'clutter' }; }
  return { key, clutter };
}
onmessage = e => {
  const d = e.data; if (d.load) { key = d.key || null; prev = []; return postMessage({ ready: 'Colour' }); } if (d.key) { key = d.key; return; }
  const t0 = performance.now(), im = grab(d.frame); let out = [], learned;
  if (d.learn) learned = learn(im);
  if (key) {
    let b = blobs(im); const big = Math.max(0, ...b.map(q => q.S));
    for (const q of b) q.rank = q.S * (prev.some(p => Math.hypot(p.x - q.x, p.y - q.y) < .16) ? 4 : 1);
    out = b.filter(q => q.S > Math.max(2.5, big * .06)).sort((x, y) => y.rank - x.rank).slice(0, 2); prev = out;
  }
  postMessage({ t: d.t, out: out.map(q => [q.x, q.y, Math.sqrt(q.n) / TW]), learned, ms: performance.now() - t0, frame: d.frame }, [d.frame]);
};
