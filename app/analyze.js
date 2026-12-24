// Listens to any song and writes a drum chart: finds the beat, then where the kick and snare land.
const Analyze = (() => {
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]];[im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1) {
      const a = -2 * Math.PI / len, h = len >> 1;
      for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const q = i + h, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[i] - x; im[q] = im[i] - y; re[i] += x; im[i] += y; } }
    }
  }
  const norm = a => { let s = 0; for (const v of a) s += v * v; const r = Math.sqrt(s / a.length) || 1; return a.map(v => v / r); };
  async function run(x, sr, onProgress = () => {}) {
    const N = 1024, H = 256, fps = sr / H, F = Math.floor((x.length - N) / H), hz = sr / N;
    const bands = [[30, 120], [180, 1500], [1800, 6000], [6000, 10500]].map(([a, b]) => [Math.max(1, Math.round(a / hz)), Math.round(b / hz)]);
    const flux = bands.map(() => new Float32Array(F)), loud = new Float32Array(F), win = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
    let prev = new Float32Array(N / 2); const re = new Float32Array(N), im = new Float32Array(N);
    for (let f = 0; f < F; f++) {
      for (let i = 0; i < N; i++) { re[i] = x[f * H + i] * win[i]; im[i] = 0; }
      fft(re, im); const mag = new Float32Array(N / 2);
      for (let i = 0; i < N / 2; i++) { const p = Math.hypot(re[i], im[i]); loud[f] += p; mag[i] = Math.log1p(12 * p); }
      bands.forEach(([a, b], k) => { let s = 0; for (let i = a; i <= b; i++) s += Math.max(0, mag[i] - prev[i]); flux[k][f] = s / (b - a + 1); });
      prev = mag; if (f % 2000 === 0) { onProgress(f / F); await new Promise(r => setTimeout(r)); }
    }
    const fl = flux.map(a => { const o = new Float32Array(F), W = Math.round(fps * .4); let s = 0; for (let i = -W; i < F; i++) { if (i + W < F) s += a[i + W]; if (i - W - 1 >= 0) s -= a[i - W - 1]; if (i >= 0) o[i] = Math.max(0, a[i] - s / (2 * W + 1)); } return norm(o); });
    const on = norm(Float32Array.from({ length: F }, (_, i) => fl[0][i] * 1.2 + fl[1][i] * .7 + fl[2][i] + fl[3][i] * .5));
    // tempo
    let best = 0, lag = 0;
    const tempoBands = [fl[0], fl[2], on], ac = L => { let s = 0; const i0 = Math.floor(L), fr = L - i0; for (const a of tempoBands) for (let i = 0; i + i0 + 1 < F; i++) s += a[i] * (a[i + i0] * (1 - fr) + a[i + i0 + 1] * fr); return s / (F - i0); };
    for (let bpm = 66; bpm < 184; bpm += .5) { const L = 60 * fps / bpm, v = (ac(L) * .8 + ac(2 * L) + 1.6 * ac(4 * L)) * Math.exp(-.5 * (Math.log2(bpm / 118) / .9) ** 2); if (v > best) { best = v; lag = L; } }
    // beats: dynamic programming, so gentle tempo drift is followed
    const sm = Float32Array.from(on, (v, i) => (on[i - 1] || 0) * .5 + v + (on[i + 1] || 0) * .5), sc = new Float32Array(F), bk = new Int32Array(F).fill(-1);
    for (let i = 0; i < F; i++) {
      let b = 0, bi = -1; for (let j = Math.max(0, Math.round(i - 1.8 * lag)); j <= i - .55 * lag; j++) { const v = sc[j] - 60 * Math.log((i - j) / lag) ** 2; if (v > b) { b = v; bi = j; } }
      sc[i] = sm[i] + b; bk[i] = bi;
    }
    let e = F - 1; for (let i = Math.max(0, F - Math.round(lag * 1.5)); i < F; i++) if (sc[i] > sc[e]) e = i;
    const beats = []; while (e >= 0) { beats.push(e); e = bk[e]; } beats.reverse();
    if (beats.length < 12) throw new Error('No steady beat found');
    // strengths on a 16th grid
    const at = (a, f) => { let v = 0; for (let i = Math.max(0, Math.round(f) - 3); i <= Math.min(F - 1, Math.round(f) + 3); i++) v = Math.max(v, a[i]); return v; };
    const G = []; for (let b = 0; b < beats.length - 1; b++) for (let s = 0; s < 4; s++) { const f = beats[b] + (beats[b + 1] - beats[b]) * s / 4; let L = 0; for (let i = Math.round(f); i < Math.min(F, f + lag / 4); i++) L += loud[i]; G.push({ f, k: at(fl[0], f), s: at(fl[2], f) + .5 * at(fl[1], f), h: at(fl[3], f), l: L / (lag / 4) }); }
    const bar = Array.from({ length: 4 }, (_, o) => { let v = 0; for (let b = 0; b < beats.length - 1; b++) { const p = (b - o + 400) % 4, g = G[b * 4]; v += p === 0 ? g.k * 1.3 - g.s * .5 : p === 2 ? g.k * .9 - g.s * .5 : g.s - g.k * .4; } return v; });
    const off = bar.indexOf(Math.max(...bar));
    const q = (a, p) => { const z = [...a].sort((x, y) => x - y); return z[Math.floor(z.length * p)] || 0; };
    const kT = q(G.map(g => g.k), .9) * .5, sT = q(G.map(g => g.s), .9) * .55, lT = q(G.map(g => g.l), .85) * .22;
    const barL = []; for (let b = off; b + 4 < beats.length; b += 4) { let s = 0; for (let i = 0; i < 16; i++) s += G[b * 4 + i]?.l || 0; barL.push(s); }
    const notes = []; let since = 9;
    for (let i = 0; i < G.length; i++) {
      const g = G[i], b = (i >> 2) - off, st = ((b % 4 + 4) % 4) * 4 + i % 4, nb = Math.floor(b / 4), t = (g.f * H + N / 2) / sr; if (g.l < lT) continue;
      const add = (pad, x) => notes.push({ t, pad, step: st, ...x });
      const fill = nb >= 0 && nb % 8 === 7 && st >= 12;
      if (st === 0) since++;
      if (fill) { if (st % 2 === 0 || g.s > sT) add(['tom1', 'tom1', 'tom2', 'floor'][st - 12]); if (g.k > kT && st % 4 === 0) add('kick'); continue; }
      const backbeat = st === 4 || st === 12, down = st === 0 || st === 8;
      if (g.k > kT * (down ? .65 : st % 2 ? 2 : 1.3)) add('kick');
      const sn = g.s > sT * (backbeat ? .55 : st % 2 ? 2 : down ? 2 : 1.5); if (sn) add('snare');
      const crash = st === 0 && since >= 4 && (nb % 8 === 0 || (nb > 0 && barL[nb] > barL[nb - 1] * 1.35));
      if (crash) { add('crash'); since = 0; } else if (st % 2 === 0 && (st % 4 === 0 || g.h > .5)) add(Math.floor(nb / 8) % 3 === 2 ? 'ride' : 'hat');
    }
    return { notes, bpm: 60 * fps / ((beats[beats.length - 1] - beats[0]) / (beats.length - 1)), beats: beats.map(f => (f * H + N / 2) / sr), off };
  }
  return { run };
})();
if (typeof module !== 'undefined') module.exports = Analyze;
