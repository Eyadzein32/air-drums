// Webcam in, strikes out.
const Track = (() => {
  const v = document.getElementById('v'), S = Strike;
  const hands = new S.HandTracker(), feet = { r: new S.FootTracker(), l: new S.FootTracker() };
  const st = { state: 'wait', msg: 'Starting camera', fps: 0, camFps: 0, ms: 0, hands: 0, feet: 0, onHit() {}, onFoot() {}, leftUp: false, engine: '', cam: '', shutter: '', luma: 0 };
  const W = {}, seen = [], camSeen = [], log = { ms: [], age: [], gaps: 0, lost: 0, frames: 0 };
  const trail = [];
  let stream = null, view = { w: 1, h: 1 }, opt = {}, gen = 0, cap = 0, shown = null, shownAt = 0, dirs = {}, wantLearn = null, unit = .13, applied = null;
  // Phones follow the hands on every camera frame here, and let the slow hand model only correct them.
  const fuse = PHONE ? new Fuse() : null, fixSeen = []; let thumb = null, sent = 0; const light = () => PHONE && opt.follow !== 'tips';
  if (PHONE) document.body.insertBefore(v, document.body.firstChild);
  function follow(t) {
    const h = Math.max(60, Math.round(Fuse.W * v.videoHeight / v.videoWidth)); if (!thumb || thumb.canvas.height !== h) { const c = document.createElement('canvas'); c.width = Fuse.W; c.height = h; thumb = c.getContext('2d', { willReadFrequently: true }); fuse.slots = []; fuse.past = []; fuse.last = fuse.bg = null; }
    thumb.drawImage(v, 0, 0, Fuse.W, h); fuse.frame(thumb.getImageData(0, 0, Fuse.W, h), t / 1000); got('hands', { t, out: fuse.shapes(), ms: st.ms });
  }
  const main = () => opt.follow === 'tips' ? 'tips' : 'hands';
  // camera point (0..1) -> stage units (1 = stage height), mirrored, picture cropped to fill
  function cover() { const a = (v.videoWidth || 16) / (v.videoHeight || 9), s = view.w / view.h; return a > s ? { h: 1, w: a, ox: (s - a) / 2, oy: 0 } : { w: s, h: s / a, ox: 0, oy: (1 - s / a) / 2 }; }
  const pt = (c, p) => [c.ox + (1 - p[0]) * c.w, c.oy + p[1] * c.h];
  const tick = (a, now) => { a.push(now); while (now - a[0] > 1) a.shift(); return a.length; };

  // Hand landmarks -> where a held stick would be: out between thumb and finger, away from the heel of the hand.
  function grip(l, c) {
    const q = l.map(p => pt(c, p)), mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], D = (a, b) => Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]);
    const size = Math.max(D(0, 9), D(5, 17) * 1.35, D(0, 5), .02), heel = mix(q[17], q[0], .45), out = mix(q[4], q[6], .55);
    let d = [(out[0] - heel[0]) / size, (out[1] - heel[1]) / size]; const id = q[9][0] < view.w / view.h / 2 ? 'a' : 'b', o = dirs[id];
    if (o && performance.now() - o.t < 200) { const k = 1 - Math.exp(-(performance.now() - o.t) / 65); d = [o.d[0] + (d[0] - o.d[0]) * k, o.d[1] + (d[1] - o.d[1]) * k]; } dirs[id] = { d, t: performance.now() };   // steady when still, so finger jitter never becomes a hit
    const m = .3 + (opt.stick === undefined ? 1 : +opt.stick) * 1.6, g = mix(heel, out, .6);
    const open = [12, 16, 20].filter((t, i) => D(0, t) > D(0, [10, 14, 18][i]) * 1.12).length, pinch = open >= 2 && D(4, 8) < size * .24;
    return { x: out[0] + d[0] * size * m, y: out[1] + d[1] * size * m, cx: q[9][0], cy: q[9][1], size, pts: { pinch, butt: [g[0] - d[0] * size * .75, g[1] - d[1] * size * .75] } };
  }
  function got(kind, d) {
    const nowMs = performance.now(), now = nowMs / 1000, c = cover(), t = d.t / 1000;
    if (shown) shown.close(); shown = d.frame || null; shownAt = nowMs;            // draw exactly the picture these points came from
    st.fps = tick(seen, now); st.ms = d.ms; st.hands = d.out.length; log.frames++; if ((d.real === undefined ? d.out.length : d.real) < 2) log.gaps++; if (d.out.length < 2) log.lost++; log.ms.push(d.ms); log.age.push(nowMs - d.t); if (log.ms.length > 600) { log.ms.shift(); log.age.shift(); }
    if (d.learned && wantLearn) { const f = wantLearn; wantLearn = null; f(d.learned); }
    let list;
    if (kind === 'hands') { list = d.out.map(l => grip(l, c)); for (const h of list) unit += (h.size - unit) * .02; if (list.length) st.small = unit < .085; }
    else list = d.out.map(p => { const [x, y] = pt(c, p); return { x, y, cx: x, cy: y, size: unit, r: p[2] * c.w, pts: { r: p[2] * c.w } }; });
    hands.look = (opt.look === undefined ? 45 : +opt.look) / 1000;
    const a = view.w / view.h, pads = Kit.pads.map(p => ({ id: p.id, x: p.x * a, y: p.y, rx: p.rx * a, depth: .13 }));
    const hits = hands.update(list, t, now, pads, opt.sens || 1); trail.push([+t.toFixed(3), +(now - t).toFixed(3), d.real === undefined ? -1 : d.real, ...list.map(h => [h.x, h.y, h.cx, h.cy, h.size].map(v => +v.toFixed(3)))]); if (trail.length > 1500) trail.shift();
    for (const h of hits) { trail.push(['hit', +t.toFixed(3), h.pad, +h.vol.toFixed(2), h.end ? 'end' : 'cross', +(h.x).toFixed(3)]); st.onHit(h); }
  }
  function gotBody(d) {
    const l = d.out[0], c = cover(); st.feet = 0; if (!l) return;
    const q = l.map(p => pt(c, p)), u = Math.max(.05, Math.hypot(q[11][0] - q[12][0], q[11][1] - q[12][1]), Math.hypot(q[11][0] - q[23][0], q[11][1] - q[23][1]) * .6);
    for (const [side, ids] of [['r', [32, 28, 26]], ['l', [31, 27, 25]]]) {
      const i = ids.find(i => l[i][2] > .5 && l[i][1] < 1.02 && l[i][1] > 0); if (i === undefined) continue; st.feet++;
      const r = feet[side].update(q[i][1], u, d.t / 1000, i); if (side === 'l') st.leftUp = feet.l.up; if (r) st.onFoot(side, r);
    }
  }
  function worker(kind) {
    if (W[kind]) return; const o = W[kind] = { w: new Worker(kind === 'tips' ? 'tips.js' : 'worker.js'), busy: true, ready: false, next: 0, last: 0 };
    o.w.onmessage = e => {
      const d = e.data;
      if (d.engine) { o.engine = d.engine; return; }
      if (d.ready) { o.ready = true; o.busy = false; o.engine = d.ready; return pump(kind); }
      if (d.error) { console.error(kind, d.error); if (!o.ready) { st.state = 'bad'; st.msg = 'Hand tracking could not start: ' + d.error; } return; }
      o.busy = false; pump(kind);                                         // start on the newest frame before anything else
      if (kind === 'body') gotBody(d); else if (kind === 'hands' && light()) { st.ms = d.ms; st.fixes = tick(fixSeen, performance.now() / 1000); fuse.fix(d.out, d.t / 1000); }
      else if (kind === main()) got(kind, d); else if (d.frame) d.frame.close();
    };
    o.w.onerror = e => { st.state = 'bad'; st.msg = 'Hand tracking could not start: ' + e.message; };
    o.w.postMessage({ load: kind, key: opt.tip, phone: PHONE });
  }
  const wants = k => k === main() || (k === 'body' && opt.pedal === 'feet');
  async function pump(kind) {
    const o = W[kind]; if (!o || !o.ready || o.busy || !cap || o.last === cap || !wants(kind)) return; if (kind === 'hands' && light()) { if (performance.now() - sent < (fuse.slots.length > 1 ? 75 : 30)) return; sent = performance.now(); } o.busy = true; const t = o.last = cap;
    try { const f = await (PHONE && kind !== 'tips' ? createImageBitmap(v, { resizeWidth: 480, resizeHeight: Math.round(480 * v.videoHeight / v.videoWidth), resizeQuality: 'medium' }) : createImageBitmap(v)); o.w.postMessage({ frame: f, t, learn: kind === 'tips' && !!wantLearn }, [f]); } catch (e) { o.busy = false; }
  }
  function loop(id) {
    if (id !== gen) return;
    v.requestVideoFrameCallback((now, m) => {
      const n = performance.now(); cap = m.captureTime && n - m.captureTime < 200 && n >= m.captureTime ? m.captureTime : n - 12;
      if (light()) follow(cap);
      st.camFps = tick(camSeen, n / 1000); pump(main()); if (opt.pedal === 'feet') pump('body'); loop(id);
    });
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function luma() { const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; return s / 576; }
  // A webcam in a room holds its shutter open for up to 1/30 s, which smears fast hands. Pick the shortest that is still bright enough.
  async function shutter(id) {
    const t = stream && stream.getVideoTracks()[0]; if (!t) return; const c = t.getCapabilities ? t.getCapabilities() : {}; st.luma = luma();
    if (!c.exposureTime || !(c.exposureMode || []).includes('manual')) { st.shutter = 'set by the camera'; return; }
    if (opt.sharp === 'off') { st.shutter = 'automatic'; return release(); }
    for (const us of [80, 125, 200]) {
      const x = Math.min(c.exposureTime.max, Math.max(c.exposureTime.min, us));
      try { applied = t; await t.applyConstraints({ advanced: [{ exposureMode: 'manual', exposureTime: x }] }); } catch (e) { break; }
      await wait(700); if (id !== gen) return; st.luma = luma(); if (st.luma > 42) { st.shutter = `1/${Math.round(10000 / x)} s`; return; }
    }
    await release(); st.shutter = 'automatic (the room is too dark for a sharp picture)'; await wait(700); if (id === gen) st.luma = luma();
  }
  // Give the camera its automatic exposure back, so other apps are not left with a dark picture.
  async function release() { const t = applied; applied = null; if (t && t.readyState === 'live') try { await t.applyConstraints({ advanced: [{ exposureMode: 'continuous' }] }); } catch (e) {} }
  // Programs like OBS add a pretend camera. Real cameras always come first.
  const FAKE = /\bobs\b|virtual|manycam|xsplit|streamlabs|snap camera|nvidia broadcast|mmhmm|prism/i;
  async function cams() { const l = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId); st.list = l.map(d => d.label).join('; '); return [...l.filter(d => !FAKE.test(d.label)), ...l.filter(d => FAKE.test(d.label))]; }
  async function pick(want) {
    let l = await cams();
    if (!l.length || l.some(d => !d.label)) { try { (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach(t => t.stop()); } catch (e) { if (!l.length) throw e; } l = await cams(); }
    if (PHONE) return l.find(d => d.deviceId === want) || l.find(d => /front|user|selfie/i.test(d.label)) || l[0];
    return l.find(d => d.deviceId === want) || l[0];
  }
  // Always name the exact camera: asking only for a speed lets Windows hand over a different one.
  async function open(dev) {
    const get = x => navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: dev.deviceId }, width: { ideal: opt.follow === 'tips' ? 640 : 1280 }, height: { ideal: opt.follow === 'tips' ? 360 : 720 }, ...x } });
    if (PHONE) return get({ width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 60 } });
    try { return await get({ frameRate: { min: 50, ideal: 60 } }); } catch (e) { if (e.name !== 'OverconstrainedError') throw e; return get({ frameRate: { ideal: 60 } }); }
  }
  let want = '', retry = 0;
  async function start(deviceId) {
    want = deviceId || ''; clearTimeout(retry); const id = ++gen; await release(); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; st.state = 'wait'; st.msg = 'Starting camera'; st.id = ''; worker(main()); let dev;
    try {
      dev = await pick(want); if (id !== gen) return; if (!dev) throw new DOMException('', 'NotFoundError'); st.id = dev.deviceId;
      const s = await open(dev); if (id !== gen) return s.getTracks().forEach(t => t.stop());
      stream = s; v.srcObject = s; await v.play(); st.state = 'ok'; st.fake = FAKE.test(dev.label); const t = s.getVideoTracks()[0], q = t.getSettings(); st.cam = `${t.label || 'Camera'}, ${q.width}x${q.height}, ${Math.round(q.frameRate)} a second`; loop(id);
      t.onended = () => { if (id === gen) { st.state = 'bad'; st.msg = 'Camera disconnected'; again(id); } }; await wait(900); if (id === gen) shutter(id);
    } catch (e) {
      if (id !== gen) return; const n = dev && dev.label ? dev.label.replace(/ \(.*/, '') : 'the webcam';
      st.state = 'bad'; st.msg = { NotFoundError: PHONE ? 'No camera found. You can still tap the drums.' : 'No webcam found. Plug one in, or play with the keyboard.', NotReadableError: PHONE ? 'Another app is using the camera. Close it and come back.' : `Another app is using ${n}. Close OBS and other camera apps; the game will connect by itself.`, NotAllowedError: PHONE ? 'Allow the camera for Air Drums in Android Settings, Apps. You can still tap the drums.' : 'Windows is blocking the camera. Allow it in Settings, Privacy, Camera.' }[e.name] || `Could not open ${n}: ${e.message || e.name}`; again(id);
    }
  }
  const again = id => { clearTimeout(retry); retry = setTimeout(() => { if (id === gen) start(want); }, 4000); };
  // A webcam plugged in later takes over from nothing, or from a pretend camera nobody chose.
  navigator.mediaDevices.addEventListener('devicechange', async () => { const l = await cams(), top = l[0]; if (api.onList) api.onList(); if (st.state === 'bad' || (st.fake && !want && top && !FAKE.test(top.label))) start(want); });
  function draw(g, w, h, dim) {
    if (st.state !== 'ok' || !v.videoWidth) return false; if (PHONE) { g.clearRect(0, 0, w, h); g.fillStyle = `rgba(20,4,8,${1 - dim})`; g.fillRect(0, 0, w, h); return true; }
    const c = cover(), locked = shown && st.fps >= 15 && performance.now() - shownAt < 150, pic = locked ? shown : v;
    const one = () => { g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(pic, c.ox * h, c.oy * h, c.w * h, c.h * h); g.restore(); };
    one(); const k = Math.min(1, 95 / Math.max(20, st.luma || 95) - 1); if (k > .08) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; one(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }  // lift a dark picture
    g.fillStyle = `rgba(20,4,8,${1 - dim})`; g.fillRect(0, 0, w, h); return true;
  }
  function sticks(g, h, pull) {
    const now = performance.now() / 1000;
    for (const k of hands.tracks) {
      if (!k.on || !k.pts || now - k.t > Math.max(.25, st.ms / 400)) continue; let X = k.x * h, Y = k.y * h; const q = pull && pull(k); if (q) { X += (q.x * h - X) * q.w; Y += (q.y * h - Y) * q.w; }
      if (k.pts.butt) Kit.stick(g, k.pts.butt[0] * h, k.pts.butt[1] * h, X, Y);
      else { const r = Math.max(h * .014, k.pts.r * h * .8); g.beginPath(); g.arc(X, Y, r + 4, 0, 7); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); }
    }
  }
  const mid = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0, hi = a => a.length ? [...a].sort((x, y) => x - y)[a.length * .95 | 0] : 0;
  const report = () => [`Following: ${main()}`, `Camera: ${st.cam} (${st.state})`, `Cameras offered: ${st.list || 'none'}`, `Camera frames a second, measured: ${st.camFps}`, `Shutter: ${st.shutter}`, `Picture brightness: ${Math.round(st.luma)} of 255`, `Tracking frames a second: ${st.fps}`, `Tracking engine: ${W[main()] && W[main()].engine}`, `Tracking time: ${mid(log.ms).toFixed(1)} ms typical, ${hi(log.ms).toFixed(1)} ms slowest 5%`, `Hand size: ${Math.round(unit * 100)}% of the picture height`, `Camera frame to result: ${mid(log.age).toFixed(1)} ms typical, ${hi(log.age).toFixed(1)} ms slowest 5%`, `Frames without both hands: ${log.frames ? Math.round(100 * log.gaps / log.frames) : 0}% before filling in, ${log.frames ? Math.round(100 * log.lost / log.frames) : 0}% after`];
  function stop() { gen++; clearTimeout(retry); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; st.state = 'wait'; }
  const api = { st, start, stop, cams, draw, sticks, release, report, learn: () => new Promise(r => { wantLearn = r; }), get engine() { const o = W[main()]; return o && o.ready ? o.engine : ''; }, key(k) { if (W.tips) W.tips.w.postMessage({ key: k }); },
    set(o) { const s = opt.sharp, f = main(); opt = { ...o }; worker(main()); if (opt.pedal === 'feet') worker('body'); if (f !== main()) { dirs = {}; log.frames = log.gaps = log.lost = 0; log.ms = []; log.age = []; pump(main()); } if (s !== undefined && s !== opt.sharp) shutter(gen); }, size(w, h) { view = { w, h }; } };
  api.trail = trail; api.tips = () => { const n = performance.now() / 1000; return hands.tracks.filter(k => k.on && k.pts && n - k.t < .3); };
  return api;
})();
