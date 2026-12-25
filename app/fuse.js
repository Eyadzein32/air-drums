// Phones: a light tracker follows each hand on every camera frame, and the slow, precise hand model corrects it when it can.
(function (root) {
  const W = 192, BINS = 20 * 20 * 4;
  const bin = (d, p) => { const r = d[p], g = d[p + 1], b = d[p + 2], s = r + g + b + 1; return (Math.min(19, r / s * 30 | 0) * 20 + Math.min(19, g / s * 40 | 0)) * 4 + Math.min(3, s / 192 | 0); };   // mostly colour, a little brightness
  function disc(im, x, y, R, f) { const x0 = Math.max(0, Math.ceil(x - R)), x1 = Math.min(im.width - 1, Math.floor(x + R)), y0 = Math.max(0, Math.ceil(y - R)), y1 = Math.min(im.height - 1, Math.floor(y + R)), q = R * R; for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const e = ((i - x) * (i - x) + (j - y) * (j - y)) / q; if (e <= 1) f((j * im.width + i) * 4, i, j, e); } }
  const luma = im => { const n = im.width * im.height, o = new Float32Array(n), d = im.data; for (let i = 0, p = 0; i < n; i++, p += 4) o[i] = d[p] * .3 + d[p + 1] * .59 + d[p + 2] * .11; return o; };

  class Fuse {
    constructor() { this.bg = null; this.slots = []; this.past = []; this.next = 0; }
    learn(k, im, x, y) {
      const a = new Float32Array(BINS), b = new Float32Array(BINS); let na = 0, nb = 0;
      disc(im, x, y, k.R * 2.6, (p, i, j, e) => { if (e < .1) { a[bin(im.data, p)]++; na++; } else if (e > .4) { b[bin(im.data, p)]++; nb++; } });
      if (na < 6) return; const w = new Float32Array(BINS); for (let i = 0; i < BINS; i++) if (a[i]) w[i] = (a[i] / na) / (a[i] / na + .8 * b[i] / Math.max(1, nb));
      k.w = k.w ? k.w.map((v, i) => v * .5 + w[i] * .5) : w; let c = 0, n = 0; disc(im, x, y, k.R * .7, p => { c += k.w[bin(im.data, p)]; n++; }); k.ref = n ? Math.max(.05, c / n) : .3;
    }
    // What the empty room looks like, learned slowly from pixels that are not changing.
    room(lum) {
      const n = lum.length; if (!this.bg || this.bg.length !== n) { this.bg = Float32Array.from(lum); this.fg = new Uint8Array(n); return; }
      const p = this.last.lum, b = this.bg; let off = 0; for (let i = 0; i < n; i++) { const d = Math.abs(lum[i] - b[i]); this.fg[i] = d > 13 ? 1 : 0; off += this.fg[i]; if (Math.abs(lum[i] - p[i]) < 6) b[i] += (lum[i] - b[i]) * (d > 13 ? .012 : .06); }
      this.sure = off < n * .6 ? Math.min(1, (this.sure || 0) + .05) : 0; if (off > n * .6) this.bg = Float32Array.from(lum);      // the phone was moved or the light changed: start again
    }
    // How far did the hand move since the last frame? Compare its picture, helped by its colour.
    follow(k, im, lum, dt) {
      const A = this.last, R = Math.max(5, k.R), gx = k.vx * dt, gy = k.vy * dt, reach = Math.min(34, 7 + Math.hypot(gx, gy) * .9 + R * .9), pts = [];
      disc(A.im, k.x, k.y, R * 1.05, (p, i, j) => { if ((i + j) % 2 === 0) pts.push(i, j); }); if (pts.length < 16) return null;
      const wide = im.width, high = im.height, mean = []; let ma = 0; for (let q = 0; q < pts.length; q += 2) { const v = A.lum[pts[q + 1] * wide + pts[q]]; mean.push(v); ma += v; } ma /= mean.length;
      const cost = (dx, dy) => {
        let s = 0, c = 0, n = 0, mb = 0, fg = 0; for (let q = 0; q < pts.length; q += 2) { const x = pts[q] + dx, y = pts[q + 1] + dy; if (x < 0 || y < 0 || x >= wide || y >= high) continue; mb += lum[y * wide + x]; n++; }
        if (n < mean.length * .5) return 1e9; mb /= n;
        for (let q = 0, m = 0; q < pts.length; q += 2, m++) { const x = pts[q] + dx, y = pts[q + 1] + dy; if (x < 0 || y < 0 || x >= wide || y >= high) continue; const o = y * wide + x; s += Math.min(40, Math.abs(lum[o] - mb - mean[m] + ma)); if (k.w) c += k.w[bin(im.data, o * 4)]; fg += this.fg[o]; }
        return s / n + (k.w ? 26 * (1 - c / n) : 0) + 24 * (this.sure || 0) * (1 - fg / n) + .6 * Math.hypot(dx - gx, dy - gy);
      };
      let bx = Math.round(gx), by = Math.round(gy), best = cost(bx, by); const try_ = (x, y) => { const c = cost(x, y); if (c < best) { best = c; bx = x; by = y; } }, cx = bx, cy = by;
      const st = reach > 16 ? 4 : 3; for (let y = -reach; y <= reach; y += st) for (let x = -reach * .7; x <= reach * .7; x += st) try_(Math.round(cx + x), Math.round(cy + y)); try_(0, 0);
      for (let s = 2; s >= 1; s--) { const ox = bx, oy = by; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (x || y) try_(ox + x * s, oy + y * s); }
      if (best > 1e8) return null; const c0 = best, l = cost(bx - 1, by), r = cost(bx + 1, by), u = cost(bx, by - 1), d = cost(bx, by + 1), sub = (a, b) => { const q = a + b - 2 * c0; return q > 1e-6 && a < 1e8 && b < 1e8 ? Math.max(-.5, Math.min(.5, (a - b) / (2 * q))) : 0; };
      let like = 1; if (k.w && k.ref) { let c = 0, n = 0, g = 0; disc(im, k.x + bx, k.y + by, R * .7, p => { c += k.w[bin(im.data, p)]; g += this.fg[p / 4]; n++; }); like = n ? c / n / k.ref : 0; if (n && this.sure > .9 && g / n < .15) like = 0; }
      return { dx: bx + sub(l, r), dy: by + sub(u, d), cost: best, like };
    }
    // Every camera frame. Returns hand centres right now, in picture units (0..1, 0..1).
    frame(im, t) {
      const lum = luma(im); this.room(lum);
      if (this.last) { const dt = Math.max(.004, Math.min(.2, t - this.last.t));
        for (const k of this.slots) { const m = this.follow(k, im, lum, dt); if (!m) { k.bad++; continue; } k.x += m.dx; k.y += m.dy; const f = .75; k.vx += (m.dx / dt - k.vx) * f; k.vy += (m.dy / dt - k.vy) * f; k.bad = m.cost > 48 || m.like < .4 ? k.bad + 1 : 0; k.path.push([t, k.x, k.y]); if (k.path.length > 24) k.path.shift(); } }
      this.last = { im, lum, t }; this.past.push(this.last); if (this.past.length > 14) this.past.shift();
      this.slots = this.slots.filter(k => t - k.seen < .55 && k.bad < 4 && k.x > -3 && k.y > -3 && k.x < im.width + 3 && k.y < im.height + 3);
      return this.slots;
    }
    // The hand model finished with the picture taken at time t: shift our path by how wrong we were back then.
    fix(hands, t) {
      const old = this.past.reduce((a, b) => !a || Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a, null); if (!old) return; const im = old.im, asp = im.height;
      const list = hands.map(l => { const X = i => l[i][0] * im.width, Y = i => l[i][1] * asp, c = [0, 5, 9, 17].reduce((s, i) => [s[0] + X(i) / 4, s[1] + Y(i) / 4], [0, 0]); return { l, x: c[0], y: c[1], R: Math.max(4, .62 * Math.max(Math.hypot(X(0) - X(9), Y(0) - Y(9)), Math.hypot(X(5) - X(17), Y(5) - Y(17)) * 1.3)) }; });
      if (list.length === 2 && Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) < list[0].R) list.pop();
      const at = k => k.path.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a), pairs = []; for (const k of this.slots) for (const h of list) { const p = at(k); pairs.push([Math.hypot(p[1] - h.x, p[2] - h.y), k, h, p]); } pairs.sort((a, b) => a[0] - b[0]); const used = new Set();
      for (const [d, k, h, p] of pairs) { if (used.has(k) || used.has(h) || d > k.R * 5) continue; used.add(k); used.add(h); const ex = h.x - p[1], ey = h.y - p[2]; k.x += ex; k.y += ey; for (const q of k.path) { q[1] += ex; q[2] += ey; } k.R = h.R; k.l = h.l; k.ox = h.x; k.oy = h.y; k.seen = this.last.t; k.bad = 0; this.learn(k, im, h.x, h.y); }
      for (const h of list) if (!used.has(h) && this.slots.length < 2) {
        const k = { id: this.next++, x: h.x, y: h.y, R: h.R, l: h.l, ox: h.x, oy: h.y, vx: 0, vy: 0, w: null, bad: 0, seen: this.last.t, path: [[old.t, h.x, h.y]] }; this.learn(k, im, h.x, h.y);
        const keep = this.last; for (const f of this.past) { if (f.t <= old.t) { this.last = f; continue; } const dt = Math.max(.004, f.t - this.last.t), m = this.follow(k, f.im, f.lum, dt); if (m) { k.x += m.dx; k.y += m.dy; k.vx = m.dx / dt; k.vy = m.dy / dt; } k.path.push([f.t, k.x, k.y]); this.last = f; } this.last = keep; this.slots.push(k);   // catch up with now
      }
    }
    // Full hand shapes, moved to where the hands are now.
    shapes() { const im = this.last && this.last.im; return im ? this.slots.map(k => k.l.map(p => [p[0] + (k.x - k.ox) / im.width, p[1] + (k.y - k.oy) / im.height, 1])) : []; }
  }
  root.Fuse = Fuse; Fuse.W = W;
})(typeof self !== 'undefined' ? self : globalThis);
