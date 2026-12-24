// Turns tracked points into drum hits. No DOM in here so it can be tested on its own.
(function (root) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // Strike speed (hand-lengths per second) -> loudness 0..1
  function force(speed, sens) {
    return clamp(Math.pow(clamp((speed - 3) / (26 / sens), 0, 1), 0.75), 0.1, 1);
  }

  class HandTracker {
    constructor() { this.tracks = [this.blank(0), this.blank(1)]; this.minSpeed = 3.6; this.look = 0.04; }
    blank(id) { return { id, on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, size: 0.1, armed: true, peaks: [], pts: null, ghosted: false, lastPad: null, top: 9, hitAt: -9, pk: 0, used: false }; }

    // hands: [{x,y,size,pts}] in stage units where 1 = stage height (both axes)
    // pads: [{id,x,y,rx,depth}] same units. t: capture time, now: current time (s)
    update(hands, t, now, pads, sens) {
      const hits = [], use = hands.slice(0, 2);
      if (use.length === 2 && Math.hypot(use[0].cx - use[1].cx, use[0].cy - use[1].cy) < 0.4 * use[0].size) use.pop();
      const live = this.tracks.filter(k => k.on && t - k.t < 0.4);
      const pair = new Map(), free = new Set(use);
      const cand = [];
      for (const k of live) for (const h of use) {
        const dt = t - k.t; cand.push([Math.hypot(k.x + k.vx * dt * 0.5 - h.x, k.y + k.vy * dt * 0.5 - h.y), k, h]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      for (const [d, k, h] of cand) if (!pair.has(k) && free.has(h) && d < 0.6) { pair.set(k, h); free.delete(h); }
      for (const h of free) {
        const k = this.tracks.find(k => !pair.has(k) && (!k.on || t - k.t >= 0.4));
        if (!k) continue;
        Object.assign(k, this.blank(k.id), { on: true, x: h.x, y: h.y, t, size: h.size, pts: h.pts, armed: false, cx0: h.cx, cy0: h.cy });
      }
      for (const k of this.tracks) {
        const h = pair.get(k);
        if (h) { const r = this.step(k, h, t, now, pads, sens); if (r) hits.push(r); }
        else if (k.on && k.t < t) { const r = this.ghost(k, t, now, pads, sens); if (r) hits.push(r); if (t - k.t > 0.4) k.on = false; }
      }
      return hits;
    }

    step(k, h, t, now, pads, sens) {
      const dt = clamp(t - k.t, 0.004, 0.4), px = k.x, py = k.y;
      k.h = (k.h || []).filter(q => t - q[0] < .12); let o = [t - dt, px, py]; for (const q of k.h) if (t - q[0] >= .028) o = q;   // speed over at least 28 ms, so camera noise is not a swing
      const vx = (h.x - o[1]) / (t - o[0]), vy = (h.y - o[2]) / (t - o[0]); k.h.push([t, h.x, h.y]);
      k.size += (h.size - k.size) * Math.min(1, dt * 3);
      k.vx = vx; k.vy = vy; k.x = h.x; k.y = h.y; k.t = t; k.pts = h.pts; k.cx0 = h.cx; k.cy0 = h.cy;
      const wasGhost = k.ghosted; k.ghosted = false;
      const s = vy / k.size;                       // + is downward
      k.peaks.push([t, s]); while (k.peaks.length && t - k.peaks[0][0] > 0.12) k.peaks.shift();
      const above = k.lastPad && h.y < k.lastPad.y - 0.05;
      if (k.lastPad ? s < (above ? -0.3 : -1.2) : s < 1) { k.armed = true; k.lastPad = null; }
      k.top = s < 0.5 ? Math.min(h.y, py) : Math.min(k.top, py);           // where this downstroke began
      if (s <= 0) { k.pk = 0; k.used = false; } else k.pk = Math.max(k.pk, s);
      // The stroke has stopped without crossing a drum head: report where it ended, so a near miss can still count.
      if (!k.used && k.pk > this.minSpeed * 1.3 && s < k.pk * .45 && t - k.hitAt > 0.12) {
        let p = null, off = 9; for (const q of pads) { const o = Math.abs(h.x - q.x) / q.rx; if (o < off) { off = o; p = q; } }
        const sp = k.pk; k.used = true; k.pk = 0; if (p) { k.armed = false; k.lastPad = p; k.hitAt = t; return { pad: p.id, vol: force(sp, sens), hand: k.id, x: h.x, y: h.y, off, end: true, near: off < 1.25 && h.y > p.y - 0.05 && h.y < p.y + 0.3 }; }
      }
      if (wasGhost || !k.armed || t - k.hitAt < 0.07 || s < this.minSpeed) return null;
      const lead = clamp(now - t, 0, 0.06) + this.look;
      return this.land(k, px, py, h.x + vx * lead, h.y + vy * lead, pads, sens);
    }

    // Fast hands blur and drop out of tracking for a frame: carry the swing on.
    ghost(k, t, now, pads, sens) {
      if (k.ghosted || !k.armed || k.vy / k.size < this.minSpeed * 1.4 || t - k.t > 0.12) return null;
      const lead = t - k.t + this.look, r = this.land(k, k.x, k.y, k.x + k.vx * lead, k.y + k.vy * lead, pads, sens);
      if (r) k.ghosted = true;
      return r;
    }

    // Did the segment from (x0,y0) to (x1,y1) come down through a drum head?
    land(k, x0, y0, x1, y1, pads, sens) {
      let best = null;
      for (const p of pads) {
        if (y1 < p.y || y0 > p.y + p.depth) continue;
        const f = y1 === y0 ? 0 : clamp((p.y - y0) / (y1 - y0), 0, 1), x = x0 + (x1 - x0) * f;
        const off = Math.abs(x - p.x) / p.rx;
        if (off > 1.08) continue;
        if (Math.abs(k.vx) > k.vy * 1.5) continue;          // travelling sideways past it, not hitting it
        if (k.top > p.y - 0.025 * (p.small || 1)) continue; // a stroke starts above the drum
        if (!best || off < best.off) best = { p, x, off };
      }
      if (!best) return null;
      k.armed = false; k.lastPad = best.p; k.hitAt = k.t; k.top = 9; k.used = true;
      const speed = Math.max(...k.peaks.map(q => q[1]), 0);
      return { pad: best.p.id, vol: force(speed, sens), hand: k.id, x: best.x, y: best.p.y };
    }
  }

  // One foot: lift then stamp. y grows downward, unit = shoulder width.
  class FootTracker {
    constructor() { this.rest = null; this.up = false; this.y = 0; this.t = 0; this.peak = 0; this.lift = 0; this.src = null; }
    update(y, unit, t, src) {
      const n = y / unit;
      if (this.rest === null || this.src !== src || t - this.t > 0.6) { this.rest = n; this.y = n; this.t = t; this.src = src; this.up = false; this.lift = 0; return null; }
      const dt = clamp(t - this.t, 0.004, 0.5), v = (n - this.y) / dt;
      this.y = n; this.t = t;
      this.rest = n > this.rest ? this.rest + (n - this.rest) * 0.35 : this.rest - Math.min(this.rest - n, 0.03 * dt);
      this.lift = this.rest - n;
      if (!this.up && this.lift > 0.055) { this.up = true; this.peak = 0; }
      if (this.up) {
        this.peak = Math.max(this.peak, v);
        if (this.lift - Math.max(v, 0) * 0.05 < 0.025) { this.up = false; if (this.peak > 0.35) return clamp(0.45 + this.peak / 5, 0.45, 1); }
      }
      return null;
    }
  }
  root.Strike = { HandTracker, FootTracker, force };
})(typeof self !== 'undefined' ? self : globalThis);
