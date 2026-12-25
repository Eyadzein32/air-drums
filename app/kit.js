// The drum kit: positions (fractions of the screen) and drawing from the 3D-rendered pictures in k/.
const Kit = (() => {
  // Every drum has its own column with a gap beside it, so a stroke can never pass through one drum to reach another.
  const D = { hat: { name: 'Hi-hat', key: 'A', col: '#f3c53c', cym: 1, tilt: 0, q: .33 }, crash: { name: 'Crash', key: 'S', col: '#ff8b45', cym: 1, tilt: .06, q: .4 }, snare: { name: 'Snare', key: 'D', col: '#fff3da', q: .4 }, tom1: { name: 'High tom', key: 'F', col: '#3cc4d6', q: .4 }, tom2: { name: 'Mid tom', key: 'J', col: '#6d9bff', q: .4 }, floor: { name: 'Floor tom', key: 'K', col: '#86cf63', q: .4 }, ride: { name: 'Ride', key: 'L', col: '#ef92c8', cym: 1, tilt: -.06, q: .4 } };
  const SETS = {
    7: [['hat', .078, .57, .060], ['crash', .212, .33, .061], ['snare', .350, .68, .064], ['tom1', .482, .47, .054], ['tom2', .604, .47, .055], ['floor', .738, .68, .066], ['ride', .892, .41, .074]],
    5: [['hat', .105, .55, .078], ['crash', .290, .34, .082], ['snare', .475, .67, .082], ['tom1', .660, .47, .076], ['floor', .860, .65, .092]] };
  let size = 7, base = []; const mk = n => SETS[n].map(([id, x, y, rx]) => ({ id, x, y, rx, ...D[id] }));
  const map = id => size === 5 ? ({ ride: 'hat', tom2: 'tom1' }[id] || id) : id; base = mk(7);
  const KICK = { id: 'kick', name: 'Kick', key: 'Space', x: .543, y: .80, r: .175, col: '#ff5d55', line: .95 };
  let pads = base.map(p => ({ ...p })), W = 1, H = 1; const img = {}, spr = {}, fx = {};
  const ready = Promise.all(Object.keys(KIT_META).map(async n => { const i = new Image(); i.src = 'k/' + n + '.webp'; await i.decode(); img[n] = i; })).then(() => resize(W, H));
  function layout(saved, n) { if (n) { size = +n === 5 ? 5 : 7; base = mk(size); KICK.x = size === 5 ? .663 : .543; } pads = base.map(p => ({ ...p, ...(saved && saved[p.id]) })); if (W > 1) resize(W, H); }
  const saved = () => Object.fromEntries(pads.map(p => [p.id, { x: p.x, y: p.y, rx: p.rx }]));
  const ry = p => p.rx * W * p.q;
  // Scale each picture once for this screen, with its shadow baked in, so a frame only copies pictures.
  function bake(key, name, R, shadow) {
    const m = KIT_META[name], d = scale(), pad = Math.ceil(R * .25), w = m.w * R + pad * 2, h = m.h * R + pad * 2, c = document.createElement('canvas'); c.width = Math.ceil(w * d); c.height = Math.ceil(h * d);
    const g = c.getContext('2d'); g.scale(d, d); g.imageSmoothingQuality = 'high'; if (shadow) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = R * .16 * d; g.shadowOffsetY = R * .07 * d; }
    let src = img[name], sw = src.width; const tw = m.w * R * d;    // halve in steps: keeps thin chrome clean
    while (sw > tw * 2) { const t = document.createElement('canvas'); t.width = Math.ceil(src.width / 2); t.height = Math.ceil(src.height / 2); const q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(src, 0, 0, t.width, t.height); src = t; sw = t.width; }
    g.drawImage(src, pad, pad, m.w * R, m.h * R); spr[key] = { c, w, h, ox: m.ox * R + pad, oy: m.oy * R + pad };
  }
  const scale0 = w => Math.min(devicePixelRatio || 1, (PHONE ? 1200 : 1920) / w), scale = () => scale0(W);
  function resize(w, h) {
    W = w; H = h; if (!img.stick) return;
    for (const p of pads) { bake(p.id, p.id, p.rx * W, true); if (p.cym) bake(p.id + 'S', 'stand', p.rx * W, false); }
    bake('kick', 'kick', KICK.r * H, true); bake('stick', 'stick', H * .5, false);
  }
  const flash = (id, vol) => fx[map(id)] = { t: performance.now(), v: vol };
  const put = (g, key, x, y, rot, sx, sy) => { const q = spr[key]; if (!q) return; g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(sx, sy); g.drawImage(q.c, -q.ox, -q.oy, q.w, q.h); g.restore(); };
  function draw(g, now, alpha) {
    const age = id => fx[id] ? (now - fx[id].t) / 1000 : 9, P = id => pads.find(p => p.id === id);
    g.globalAlpha = alpha;
    let a = age('kick'); const kb = a < .16 ? fx.kick.v * (1 - a / .16) : 0; put(g, 'kick', KICK.x * W, KICK.y * H, 0, 1 + .025 * kb, 1 + .025 * kb);
    for (const id of ['crash', 'ride', 'hat']) { const p = P(id); if (p) put(g, id + 'S', p.x * W, p.y * H, 0, 1, 1); }
    for (const id of ['tom1', 'tom2', 'floor', 'snare', 'crash', 'ride', 'hat']) {
      const p = P(id); if (!p) continue; a = age(id); const v = a < 2 ? fx[id].v : 0;
      if (p.cym) { const e = v * Math.exp(-a * (id === 'hat' ? 7 : 2.4)); put(g, id, p.x * W, p.y * H, p.tilt + e * .15 * Math.sin(a * 17), 1, 1 + e * .28 * Math.sin(a * 21 + .6)); }
      else put(g, id, p.x * W, p.y * H + (a < .11 ? v * H * .011 * (1 - a / .11) : 0), 0, 1, 1);
    }
    for (const p of [...pads, KICK]) {   // light on the head, as big and bright as the hit was hard
      a = age(p.id); if (a > .32) continue; const v = fx[p.id].v, k = a / .32, x = p.x * W, y = p.y * H, kick = p.id === 'kick', A = kick ? p.r * H * .9 : p.rx * W * .92, B = kick ? A : A * p.q;
      g.save(); g.translate(x, y); if (p.tilt) g.rotate(p.tilt); g.scale(1, B / A); const R = g.createRadialGradient(0, 0, 0, 0, 0, A); R.addColorStop(0, 'rgba(255,250,235,.95)'); R.addColorStop(.4, p.col); R.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = (1 - k) * (.25 + .65 * v); g.fillStyle = R; g.beginPath(); g.arc(0, 0, A, 0, 7); g.fill(); g.globalAlpha = (1 - k) * v; g.strokeStyle = p.col; g.lineWidth = 2 + v * 7 * (1 - k); g.beginPath(); g.arc(0, 0, A * (1.05 + k * v * .4), 0, 7); g.stroke(); g.restore();
    }
    g.globalAlpha = 1;
  }
  // The stick picture lies along x with its butt at 0 and its tip at 1.
  function stick(g, bx, by, tx, ty) { const L = Math.hypot(tx - bx, ty - by), q = L / (H * .5); g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = H * .012; g.shadowOffsetY = H * .008; put(g, 'stick', bx, by, Math.atan2(ty - by, tx - bx), q, Math.max(1.05, Math.min(1.5, q * 1.7))); g.restore(); }
  return { get pads() { return pads; }, KICK, ready, map, get size() { return size; }, clash: p => pads.some(q => q !== p && Math.abs(q.x - p.x) < q.rx + p.rx), layout, saved, resize, scale0, draw, stick, flash, ry, find: id => id === 'kick' ? KICK : pads.find(p => p.id === map(id)) };
})();
