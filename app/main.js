const $ = i => document.getElementById(i), cv = $('c'), g = cv.getContext('2d', { alpha: PHONE });
const DEF = { level: 'easy', speed: '1', pedal: 'key', feet: '1', sens: 1, stick: 1, look: 45, follow: 'hands', assist: 'on', air: 'on', hold: .9, show: 'off', done: 0, kit: '5', lay: {}, sharp: 'on', tip: null, vDrums: 1, vMusic: .7, vRoom: .16, dim: .75, cam: '', layout: null, v: 2, best: {}, lag: 0 };
if (PHONE) { DEF.pedal = 'auto'; DEF.look = 80; document.getElementById('lead').textContent = 'Prop your phone up sideways, sit back so it sees both hands, and hit. You can also tap the drums.'; document.querySelectorAll('.kk').forEach(b => b.textContent = 'Tap it'); }
let P = { ...DEF }; try { P = { ...DEF, ...JSON.parse(localStorage.getItem('airdrums') || '{}') }; } catch (e) {}
if (P.v !== 2 || !P.tip) { P.follow = 'hands'; } if (P.v !== 2) { P.v = 2; P.layout = null; P.stick = 1; P.look = 45; P.dim = .75; }
if (P.tv !== 1) { P.tv = 1; P.lag = 0; if (P.kit === '7') P.kit = '5'; }
if (P.kv !== 1) { P.kv = 1; P.lay = {}; }
if (P.cv !== 1) { P.cv = 1; P.cam = ''; }
if (PHONE && P.pv !== 1) { P.pv = 1; P.look = 80; }
const save = () => { try { localStorage.setItem('airdrums', JSON.stringify(P)); } catch (e) {} };
let W = 0, H = 0, screen = 'title', G = null, sel = null, mine = [], leftKey = false, setFrom = 'title', texts = [], drag = null;
const LEADT = 1.9, wins = () => P.level === 'easy' || (G && G.lesson) ? [.09, .16, .26] : [.06, .11, .18];

/* ---------- your own songs, kept on this PC ---------- */
const DB = new Promise(r => { const q = indexedDB.open('airdrums', 1); q.onupgradeneeded = () => q.result.createObjectStore('songs', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => r(null); });
const db = async (mode, f) => { const d = await DB; if (!d) return []; return new Promise((r, x) => { const q = f(d.transaction('songs', mode).objectStore('songs')); q.onsuccess = () => r(q.result); q.onerror = () => x(q.error); }); };

/* ---------- screens ---------- */
function show(s) {
  screen = s; for (const i of ['title', 'songs', 'hud', 'pause', 'end', 'sett', 'edit', 'calib', 'learn', 'brief']) $(i).hidden = true;
  $({ play: 'hud' }[s] || s).hidden = false; if (s === 'pause' || s === 'end') $('hud').hidden = false;
  document.body.style.cursor = s === 'play' && G && !G.free ? 'none' : '';
}
function segs() {
  document.querySelectorAll('.seg').forEach(e => e.querySelectorAll('button').forEach(b => { b.classList.toggle('on', String(P[e.dataset.k]) === b.dataset.v); b.setAttribute('aria-pressed', b.classList.contains('on')); }));
  $('pedT').textContent = { key: PHONE ? 'Tap the kick drum on the screen.' : 'A USB foot pedal set to Space works too.', feet: 'Sit back so the camera sees your knees or feet, then lift and stamp.', auto: 'You only play with your hands.' }[P.pedal];
}
document.querySelectorAll('.seg').forEach(e => e.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.v === 'tips' && !P.tip) return calib(); P[e.dataset.k] = b.dataset.v; save(); Track.set(P); if (e.dataset.k === 'kit') Kit.layout(P.lay[P.kit], P.kit); segs(); list(); });
const mmss = s => `${s / 60 | 0}:${String(Math.round(s % 60)).padStart(2, '0')}`;
function list() {
  const all = [...Songs.list, ...mine]; if (!sel) sel = all[0]; $('rows').textContent = '';
  for (const s of all) {
    const b = document.createElement('button'), k = P.best[s.id + P.level]; b.className = 'row' + (s === sel ? ' on' : '');
    const add = (t, x) => { const e = document.createElement(t); e.textContent = x; b.append(e); };
    add('b', s.title); add('em', k ? k + '%' : ''); add('span', s.own ? 'Your song' : s.style); add('span', mmss(s.own ? s.dur : Songs.length(s)));
    b.onclick = () => { const y = $('rows').scrollTop; sel = s; list(); $('rows').scrollTop = y; }; b.ondblclick = () => start(sel); $('rows').append(b);
  }
  $('pick').textContent = sel.title; $('pickT').textContent = `${sel.own ? 'Your song' : sel.style}, ${Math.round(sel.bpm)} beats a minute`; $('del').hidden = !sel.own;
}
$('mSongs').onclick = () => { segs(); list(); show('songs'); $('play').focus(); };
$('mFree').onclick = () => free(); $('mQuit').onclick = () => PHONE && window.AndroidApp ? AndroidApp.exit() : window.close(); $('back').onclick = () => show('title');
$('play').onclick = () => start(sel); $('watch').onclick = () => start(sel, true);
$('del').onclick = async () => { await db('readwrite', o => o.delete(sel.id)); mine = mine.filter(s => s !== sel); sel = null; list(); };
$('add').onclick = () => $('file').click();
$('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await addSong(f); };
async function addSong(f) {
  const T = $('addT');
  try {
    T.textContent = 'Reading the song'; await AudioKit.init(); const buf = await AudioKit.ac.decodeAudioData(await f.arrayBuffer());
    if (buf.duration > 900) throw new Error('Songs can be up to 15 minutes');
    const oc = new OfflineAudioContext(1, Math.ceil(buf.duration * 22050), 22050), s = new AudioBufferSourceNode(oc, { buffer: buf }); s.connect(oc.destination); s.start();
    const r = await Analyze.run((await oc.startRendering()).getChannelData(0), 22050, p => T.textContent = `Finding the beat, ${Math.round(p * 100)}%`);
    const o = { id: 'own' + Date.now(), own: true, title: f.name.replace(/\.[^.]+$/, ''), dur: buf.duration, bpm: r.bpm, notes: r.notes, blob: f };
    try { await db('readwrite', q => q.put(o)); } catch (e) {} mine.push(o); sel = o; list(); T.textContent = 'Added';
  } catch (e) { T.textContent = 'Could not add that file: ' + e.message; }
}

/* ---------- playing ---------- */
/* ---------- learning ---------- */
let les = null;
function learn(L) {
  les = L || les || Lessons[Math.min(P.done, Lessons.length - 1)]; $('lrows').textContent = ''; segs();
  Lessons.forEach((l, i) => { const b = document.createElement('button'); b.className = 'row' + (l === les ? ' on' : ''); const x = document.createElement('b'), y = document.createElement('em'); x.textContent = `${i + 1}. ${l.t}`; y.textContent = i < P.done ? 'Done' : ''; b.append(x, y); b.onclick = () => { const y = $('lrows').scrollTop; learn(l); $('lrows').scrollTop = y; }; $('lrows').append(b); });
  $('lT').textContent = les.t; $('lD').textContent = les.d; $('lTime').hidden = $('lSee').hidden = !les.song; show('learn'); $('lGo').focus();
}
$('mLearn').onclick = () => learn(); $('lBack').onclick = () => show('title'); $('lGo').onclick = () => lessonSteps(les); $('lTime').onclick = () => start(les.song, false, les); $('lSee').onclick = () => start(les.song, true, les);
$('eNext').onclick = () => { const i = Lessons.indexOf(G.lesson); G = null; if (Lessons[i + 1]) { les = Lessons[i + 1]; brief(les); } else { $('eNext').hidden = true; list(); show('songs'); } };
// Next lesson without going back to the list: read what it is about, then it starts by itself.
function brief(L) {
  $('bT').textContent = `${Lessons.indexOf(L) + 1}. ${L.t}`; $('bD').textContent = L.d; show('brief'); $('bGo').focus(); const t0 = performance.now(); clearInterval(brief.t);
  brief.t = setInterval(() => { if (screen !== 'brief') return clearInterval(brief.t); const n = Math.ceil(12 - (performance.now() - t0) / 1000); $('bGo').textContent = 'Start (' + Math.max(0, n) + ')'; if (n <= 0) { clearInterval(brief.t); lessonSteps(L); } }, 200);
}
$('bGo').onclick = () => { clearInterval(brief.t); lessonSteps(les); }; $('bList').onclick = () => { clearInterval(brief.t); learn(les); };
async function lessonSteps(L) {
  await AudioKit.init(); vols(); $('score').textContent = frame.sc = ''; $('name').textContent = L.t; $('bar').style.width = 0; $('tip').hidden = true;
  G = { steps: L.steps.map(x => { const [a, how] = x.split(':'); return { pads: [...new Set(a.split('+').map(Kit.map))], how }; }), i: -1, left: [], lesson: L, notes: [], miss: 0 }; show('play'); nextStep();
}
function nextStep() {
  G.i++; if (G.i >= G.steps.length) { const L = G.lesson; $('say').textContent = 'Well done'; G.left = []; const mineG = G; setTimeout(() => { if (G !== mineG) return; if (L.song) return start(L.song, false, L); P.done = Math.max(P.done, Lessons.indexOf(L) + 1); save(); G = null; les = Lessons[Lessons.indexOf(L) + 1]; brief(les); }, 1100); return; }
  const s = G.steps[G.i]; G.left = s.pads.filter(p => !(p === 'kick' && P.pedal === 'auto')); if (s.pads.includes('kick') && P.pedal === 'auto') { G.autoKick = true; if (!G.left.length) { setTimeout(() => { if (G && G.steps && G.steps[G.i] === s) { AudioKit.hit('kick', .8); Kit.flash('kick', .8); nextStep(); } }, 450); } } else G.autoKick = false;
  $('bar').style.width = 100 * G.i / G.steps.length + '%'; stepSay();
}
function stepSay() { const s = G.steps[G.i]; if (!s) return; const n = G.left.map(p => Kit.find(p).name.toLowerCase()); $('say').textContent = s.pads.length && !n.length ? 'Listen: kick' : 'Hit the ' + n.join(' and the ') + (s.how ? s.how === 'soft' ? ' softly' : ' hard' : '') + (G.left.includes('kick') && P.pedal === 'key' && !PHONE ? ' (Space)' : ''); }
function stepHit(id, vol, snd) {
  const now = performance.now(); if (now - (G.at || 0) < 90 && id === G.last) return; AudioKit.hit(snd, vol); Kit.flash(id, vol); G.last = id; G.at = now; const s = G.steps[G.i]; if (!s || !G.left.length) return;
  if (!G.left.includes(id)) { say(id, 'Not this one', '#ffb0a0'); return; }
  if (s.how === 'soft' && vol > .5) { say(id, 'Too loud, smaller swing', '#ffb0a0'); return; } if (s.how === 'loud' && vol < .5) { say(id, 'Harder, lift higher', '#ffb0a0'); return; }
  say(id, 'Good', '#7ff0b2'); G.left = G.left.filter(p => p !== id); if (G.left.length) return stepSay(); if (G.autoKick) { AudioKit.hit('kick', .8); Kit.flash('kick', .8); } const me = G; setTimeout(() => { if (G === me) nextStep(); }, 160);
}
function lessonDraw(now, t) {
  const C = $('count'); if (G && G.steps) { const k = .5 + .5 * Math.sin(now / 160); for (const id of G.left) { const p = Kit.find(id), kick = id === 'kick', x = p.x * W, y = p.y * H, a = kick ? p.r * H : p.rx * W; g.save(); g.translate(x, y); if (!kick) g.scale(1, p.q); g.globalAlpha = .35 + .3 * k; g.fillStyle = '#7ff0b2'; g.beginPath(); g.arc(0, 0, a * .95, 0, 7); g.fill(); g.globalAlpha = 1; g.lineWidth = 7; g.strokeStyle = '#7ff0b2'; g.beginPath(); g.arc(0, 0, a * (1.05 + .12 * k), 0, 7); g.stroke(); g.restore(); if (!kick) { const ay = y - H * (.1 + .02 * k); g.fillStyle = '#7ff0b2'; g.strokeStyle = '#26060c'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, ay + H * .05); g.lineTo(x - H * .035, ay); g.lineTo(x - H * .013, ay); g.lineTo(x - H * .013, ay - H * .05); g.lineTo(x + H * .013, ay - H * .05); g.lineTo(x + H * .013, ay); g.lineTo(x + H * .035, ay); g.closePath(); g.stroke(); g.fill(); } } }
  const b = G && G.lesson && !G.steps && G.beat ? Math.floor(t / G.beat + 1e-3) : -1, key = b < 0 ? -1 : b % 4; if (key === lessonDraw.k) return; lessonDraw.k = key; C.textContent = ''; if (key >= 0) for (let i = 0; i < 4; i++) { const e = document.createElement('i'); e.textContent = i + 1; if (i === key) e.className = 'on'; C.append(e); }
}
// Video mode: just before a note, lead the nearer stick onto its drum so the picture matches the sound.
function pull(k) {
  const t = time() - AudioKit.latency(), a = W / H; let best = null; const tr = Track.tips();
  for (let i = G.i; i < G.notes.length; i++) { const n = G.notes[i], d = n.t - t; if (d > .3) break; if (d < -.16 || n.pad === 'kick') continue; const p = Kit.find(n.pad), x = p.x * a; if (tr.some(o => o !== k && Math.abs(o.cx0 - x) < Math.abs(k.cx0 - x))) continue; const lift = d > 0 ? Math.sin(Math.min(1, d / .3) * Math.PI) * .13 : -d * .5, w = d > 0 ? 1 - Math.max(0, (d - .12) / .18) : 1 + d / .16; if (!best || w > best.w) best = { x, y: p.y - lift, w: Math.max(0, Math.min(1, w)) * .95 }; }
  return best;
}

async function free() { $('say').textContent = ''; await AudioKit.init(); vols(); G = { free: true, notes: [] }; $('score').textContent = ''; $('name').textContent = ''; $('bar').style.width = 0; show('play'); tip('Hit the drums. Harder hits are louder. To leave, hold a hand in the top right corner.', 7); }
async function start(s, demo, lesson) {
  const sp = lesson ? 1 : +P.speed, film = !demo && !lesson && P.show === 'on'; $('say').textContent = ''; $('play').disabled = $('watch').disabled = true; $('play').textContent = 'Loading';
  try {
    await AudioKit.init(); vols(); let buf, notes, rate = 1;
    if (s.own) {
      buf = await AudioKit.ac.decodeAudioData(await s.blob.arrayBuffer()); rate = sp;
      notes = s.notes.map(n => ({ ...n, t: n.t / sp }));
    } else { buf = await Songs.render(s, sp); notes = Songs.chart(s, sp); }
    if (P.level === 'easy' && !lesson) notes = Songs.easy(notes);
    notes = notes.map(n => ({ ...n, pad: Kit.map(n.pad) })).filter((n, i, a) => !a.slice(Math.max(0, i - 6), i).some(q => q.pad === n.pad && Math.abs(q.t - n.t) < .03));
    notes = notes.map(n => ({ ...n, auto: demo || film || (n.pad === 'kick' && P.pedal === 'auto') }));
    G = { song: s, demo, show: film, lesson, beat: s.own ? 0 : 60 / (s.bpm * sp), buf, rate, notes, dur: buf.duration / rate, i: 0, score: 0, combo: 0, max: 0, got: 0, perf: 0, n: 0, need: film ? notes.length : notes.filter(n => !n.auto).length, errs: [], pos: s.own ? -2.5 : 0 };
    $('name').textContent = (lesson ? lesson.t : s.title) + (demo ? ' (watching)' : ''); $('tip').hidden = true; show('play'); go(G.pos);
  } catch (e) { console.error(e); G = null; if (lesson) learn(lesson); $(lesson ? 'lD' : 'addT').textContent = 'Could not start: ' + e.message; }
  finally { $('play').disabled = $('watch').disabled = false; $('play').textContent = 'Play'; }
}
function go(pos) {
  const ac = AudioKit.ac; ac.resume(); G.t0 = ac.currentTime + .12 - pos; G.src = new AudioBufferSourceNode(ac, { buffer: G.buf, playbackRate: G.rate }); G.src.connect(AudioKit.music);
  G.src.start(ac.currentTime + .12 + Math.max(0, -pos), Math.max(0, pos) * G.rate); G.run = true; for (const n of G.notes) if (n.sched && !n.done && n.t > pos) n.sched = false;
}
const time = () => G.run ? AudioKit.ac.currentTime - G.t0 : G.pos;
function halt() { if (!G || !G.run) return; G.pos = time(); G.run = false; try { G.src.stop(); } catch (e) {} }
function pause() { if (G && G.steps) { const L = G.lesson; G = null; return learn(L); } if (G && G.free) { G = null; return show('title'); } if (screen !== 'play') return; halt(); show('pause'); $('resume').focus(); }
function resume() { show('play'); go(Math.max(G.song.own ? -2.5 : 0, G.pos - 2)); }
$('resume').onclick = resume; $('again').onclick = $('eAgain').onclick = () => G.steps ? lessonSteps(G.lesson) : start(G.song, G.demo, G.lesson); $('leave').onclick = $('eList').onclick = () => { const L = G && G.lesson; G = null; if (L) return learn(); list(); show('songs'); };
function finish() {
  halt(); const acc = G.need ? Math.round(100 * G.got / G.need) : 0, k = G.song.id + P.level, rec = !G.demo && !G.show && !G.lesson && acc > (P.best[k] || 0); if (rec) { P.best[k] = acc; }
  const L = G.lesson; if (L && !G.demo && acc >= 60) P.done = Math.max(P.done, Lessons.indexOf(L) + 1);
  save(); if (G.demo) { G = null; if (L) return learn(L); list(); return show('songs'); }
  $('eNext').hidden = !(L && acc >= 60); $('eList').textContent = L ? 'Lessons' : 'Setlist';
  $('eT').textContent = L ? (acc >= 85 ? 'Great, you have it' : acc >= 60 ? 'Good, you passed' : 'Almost. One more time.') : G.song.title; $('eS').textContent = acc + '%'; $('eD').textContent = '';
  for (const [a, b] of [[G.score.toLocaleString('en'), 'points'], [`${G.got} of ${G.need}`, 'notes hit'], [G.perf, 'perfect'], [G.max, 'longest streak'], ...(rec ? [['New best', P.level === 'easy' ? 'Easy' : 'Full']] : [])]) { const d = document.createElement('div'), x = document.createElement('b'); x.textContent = a; d.append(x, b); $('eD').append(d); }
  show('end'); ($('eNext').hidden ? $('eAgain') : $('eNext')).focus();
}
function say(id, t, col) { const p = Kit.find(id); texts = texts.filter(q => q.id !== id); texts.push({ id, x: p.x, y: id === 'kick' ? .9 : p.y - .06, t, col, at: performance.now() }); }

// Every hit, from hands, feet, keys or mouse, ends up here.
function strike(id, vol, cam) {
  if (!AudioKit.ac) return; id = Kit.map(id); let snd = id; const live = G && !G.free && G.run && !G.demo;
  if (G && G.steps && screen === 'play') return stepHit(id, vol, snd);
  if (G && G.show && G.run && screen === 'play') return;      // video mode: the song plays every drum itself
  if (id === 'hat' && (leftKey || (P.feet === 'hat' && P.pedal === 'feet' && Track.st.leftUp))) snd = 'open';
  if (live) {
    const t = time() - AudioKit.latency(), late = cam ? P.lag : 0, [w0, w1, w2] = wins(); let b = null, raw = null;
    for (const n of G.notes) { if (n.t > t + .4) break; if (n.done || n.auto || n.pad !== id) continue; const e = t - late - n.t; if (cam && Math.abs(e) < .35 && (raw === null || Math.abs(e) < Math.abs(raw))) raw = e; if (Math.abs(e) <= w2 && (!b || Math.abs(e) < Math.abs(b.e))) b = { n, e }; }
    if (b) {
      b.n.done = true; if (b.n.open) snd = 'open'; const a = Math.abs(b.e), q = a < w0 ? 0 : a < w1 ? 1 : 2; G.combo++; G.max = Math.max(G.max, G.combo); G.got++; if (!q) G.perf++;
      G.score += [100, 70, 40][q] * (1 + Math.min(3, G.combo / 10 | 0)); say(id, ['Perfect', b.e < 0 ? 'Early' : 'Late', b.e < 0 ? 'Early' : 'Late'][q], q ? '#f6ead2' : '#7ff0b2');
    }
    // Learns how late or early this player and webcam are, from near misses too, and shifts the judging to match.
    if (raw !== null) { G.errs.push(raw); if (G.errs.length >= 5) { const z = [...G.errs].sort((x, y) => x - y)[2]; P.lag = Math.max(-.15, Math.min(.25, P.lag + z * .7)); G.errs = []; } }
  }
  AudioKit.hit(snd, vol); Kit.flash(id, vol);
}
// In a song, a stroke that lands beside the drum whose note is due counts for that drum.
function aim(h) {
  if (P.assist === 'on' && G && screen === 'play' && !G.free && !G.show && !G.demo) {
    const a = W / H, far = p => Math.abs(h.x - p.x * a) / (p.rx * a);
    if (G.steps) { const c = G.left.filter(id => id !== 'kick').map(id => Kit.find(id)).filter(p => far(p) < 2.2).sort((x, y) => far(x) - far(y))[0]; if (c) return c.id; }
    else if (G.run) {
      const t = time() - AudioKit.latency() - P.lag, w = wins()[2]; let best = null, bs = 9;
      for (const n of G.notes) { if (n.t > t + .5) break; if (n.done || n.auto || n.pad === 'kick') continue; const e = Math.abs(t - n.t), d = far(Kit.find(n.pad)); if (e > w || d > 2.3) continue; const q = e / w + d * .8; if (q < bs) { bs = q; best = n.pad; } }
      if (best) return best;
    }
  }
  return h.end && !h.near ? null : h.pad;
}
Track.st.onHit = h => { if (screen === 'play' || (screen === 'title' && P.air !== 'on')) { const id = aim(h); if (id) strike(id, h.vol, true); } };
Track.st.onFoot = (s, v) => { if (P.pedal !== 'feet' || (screen !== 'play' && screen !== 'title')) return; if (s === 'r' || P.feet === 'double') strike('kick', v, true); else if (P.feet === 'hat') AudioKit.hit('chick', v * .8); };
const KEYS = { KeyA: 'hat', KeyS: 'crash', KeyD: 'snare', KeyF: 'tom1', KeyJ: 'tom2', KeyK: 'floor', KeyL: 'ride', Space: 'kick' };
addEventListener('keydown', e => {

  if (e.code === 'Escape') { if (screen === 'play') pause(); else if (screen === 'pause') resume(); else if (screen === 'learn') show('title'); else if (screen === 'brief') learn(les); else if (screen === 'end' && G && G.lesson) { G = null; learn(); } else if (screen === 'songs' || screen === 'end') { G = null; show('title'); } else if (screen === 'sett') closeSet(); else if (screen === 'edit') doneEdit(); else if (screen === 'calib') show('sett'); return; }
  if (e.repeat || (screen !== 'play' && screen !== 'title')) return;
  if (screen === 'title' && e.code === 'Space') return;
  if (e.code === 'KeyB') { if (P.feet === 'double') strike('kick', .75); else leftKey = true; return; }
  if (KEYS[e.code]) { e.preventDefault(); AudioKit.init().then(() => { vols(); strike(KEYS[e.code], e.shiftKey ? 1 : .7); }); }
});
addEventListener('keyup', e => { if (e.code === 'KeyB' && leftKey) { leftKey = false; AudioKit.hit('chick', .6); } });
const under = e => { const x = e.clientX / W, y = e.clientY; return Kit.pads.map(p => [Math.hypot((x - p.x) / p.rx, (y - p.y * H) / (Kit.ry(p) * 1.4)), p]).filter(a => a[0] < 1.15).sort((a, b) => a[0] - b[0])[0]?.[1]; };
cv.onpointerdown = e => {
  const p = under(e); if (screen === 'edit') { if (p) { drag = { p, dx: p.x - e.clientX / W, dy: p.y - e.clientY / H }; cv.setPointerCapture(e.pointerId); } return; }
  AudioKit.init().then(() => { vols(); if (p) strike(p.id, .8); else if (Math.hypot(e.clientX - Kit.KICK.x * W, e.clientY - Kit.KICK.y * H) < Kit.KICK.r * H) strike('kick', .8); });
};
cv.onpointermove = e => { if (drag) { drag.p.x = Math.max(.03, Math.min(.97, e.clientX / W + drag.dx)); drag.p.y = Math.max(.08, Math.min(.92, e.clientY / H + drag.dy)); } };
cv.onpointerup = () => drag = null;
cv.onwheel = e => { if (screen !== 'edit') return; const p = under(e); if (p) { p.rx = Math.max(.035, Math.min(.16, p.rx * (e.deltaY < 0 ? 1.06 : .94))); Kit.resize(W, H); } };

/* ---------- settings ---------- */
const RANGES = ['hold', 'sens', 'stick', 'look', 'vDrums', 'vMusic', 'vRoom', 'dim'];
function vols() { AudioKit.setDrums(+P.vDrums); AudioKit.setMusic(+P.vMusic); AudioKit.setRoom(+P.vRoom); }
RANGES.forEach(k => $(k).oninput = e => { P[k] = +e.target.value; save(); vols(); Track.set(P); });
async function openSet(from) { setFrom = from; RANGES.forEach(k => $(k).value = P[k]); segs(); show('sett'); camList(); }
async function camList() {
  const c = await Track.cams(); $('sCam').textContent = ''; c.forEach((d, i) => $('sCam').add(new Option(d.label || 'Camera ' + (i + 1), d.deviceId)));
  if (!c.length) $('sCam').add(new Option('No camera found', '')); else $('sCam').value = Track.st.id || c[0].deviceId;   // always shows the one in use
}
Track.onList = camList;
const closeSet = () => show(setFrom);
$('mSet').onclick = () => openSet('title'); $('pSet').onclick = () => openSet('pause'); $('sDone').onclick = closeSet; $('sCam').onchange = e => { P.cam = e.target.value; save(); Track.start(P.cam); };
$('reCam').onclick = () => { Track.start(P.cam); setTimeout(camList, 1500); };

$('move').onclick = () => show('edit'); const doneEdit = () => { P.lay[P.kit] = Kit.saved(); save(); show(setFrom); }; $('eDone').onclick = doneEdit; $('eReset').onclick = () => { Kit.layout(null, P.kit); };
/* teach the game the colour of your stick tips */
function calib() { show('calib'); $('calT').textContent = 'Hold one coloured tip so it fills the circle.'; }
$('tipLearn').onclick = calib; $('calX').onclick = () => show('sett');
$('calGo').onclick = async () => {
  $('calGo').disabled = true; for (let i = 3; i; i--) { $('calT').textContent = 'Hold it there: ' + i; await new Promise(r => setTimeout(r, 700)); }
  const was = P.follow; P.follow = 'tips'; Track.set(P); const r = await Promise.race([Track.learn(), new Promise(q => setTimeout(() => q({ bad: 'time' }), 4000))]); $('calGo').disabled = false; if (screen !== 'calib') return;
  if (r.bad) { P.follow = was; Track.set(P); if (P.tip) Track.key(P.tip); $('calT').textContent = { pale: 'That colour is too pale or too dark. Use bright green, pink or blue tape, closer to the camera.', skin: 'That looks like skin. Fill the circle with the coloured tip, not your hand.', clutter: 'That colour is also behind you or on your clothes. Use another colour.' }[r.bad] || 'The camera did not answer. Try again.'; return; }
  P.tip = r.key; save(); segs(); if (r.clutter > .004) { $('calT').textContent = 'Learned, but this colour is also behind you or on your clothes. Try another colour if the circles jump.'; await new Promise(q => setTimeout(q, 3500)); } if (screen === 'calib') { show('sett'); }
};
$('rep').onclick = async () => { try { const r = await fetch('report', { method: 'POST', body: [...Track.report(), `Learned delay: ${Math.round(P.lag * 1000)} ms`, `Screen: ${W}x${H}, kit ${P.kit}`, '', 'Movement of the last minute (points only, no pictures):', ...Track.trail.map(x => JSON.stringify(x))].join('\r\n') }); $('rep').textContent = r.ok ? 'Saved in Downloads' : 'Could not save'; } catch (e) { $('rep').textContent = 'Could not save'; } setTimeout(() => $('rep').textContent = 'Save speed report', 4000); };
let tipT; function tip(t, s) { $('tip').textContent = t; $('tip').hidden = false; clearTimeout(tipT); tipT = setTimeout(() => $('tip').hidden = true, s * 1000); }

/* ---------- drawing ---------- */
function resize() { W = innerWidth; H = innerHeight; const d = Kit.scale0(W); cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); Kit.resize(W, H); Track.size(W, H); }
function notes(t) {
  const K = Kit.KICK, vis = [];
  for (let i = G.i; i < G.notes.length; i++) { const n = G.notes[i]; if (n.t > t + LEADT) break; if (!n.done) vis.push(n); }
  for (const n of vis) if (n.pad === 'kick') {
    const f = 1 - (n.t - t) / LEADT, y = f * K.line * H; if (f > 1.06) continue; g.globalAlpha = Math.min(1, f * 4) * (f > 1 ? .4 : .9); g.fillStyle = K.col; g.beginPath(); g.roundRect(W * .2, y - H * .007, W * .6, H * .014, H * .007); g.fill();
  }
  g.globalAlpha = .55; g.fillStyle = K.col; g.fillRect(W * .2, K.line * H - 1.5, W * .6, 3); g.globalAlpha = 1;
  for (const n of vis.reverse()) {
    if (n.pad === 'kick') continue; const p = Kit.find(n.pad), f = 1 - (n.t - t) / LEADT, late = f > 1, k = Math.min(1, f), s = .35 + .65 * k, a = p.rx * W * s, b = Math.max(a * .3, 5), x = p.x * W, y = (-.04 + (p.y + .04) * k) * H;
    g.globalAlpha = late ? .35 : 1; g.beginPath(); g.ellipse(x, y + b * .45, a, b, 0, 0, 7); g.fillStyle = 'rgba(20,0,5,.65)'; g.fill();
    g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fillStyle = p.col; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#26060c'; g.stroke();
    if (n.open) { g.beginPath(); g.ellipse(x, y, a * .55, b * .55, 0, 0, 7); g.fillStyle = '#26060c'; g.fill(); }
  }
  g.globalAlpha = 1;
}
function frame() {
  const now = performance.now(), st = Track.st; let vid = false;
  if (screen !== 'songs') {
    vid = Track.draw(g, W, H, +P.dim);
    if (!vid) { const b = g.createRadialGradient(W * .55, H * .35, 0, W * .55, H * .45, W * .7); b.addColorStop(0, '#7a1a26'); b.addColorStop(.55, '#45101a'); b.addColorStop(1, '#26060c'); g.fillStyle = b; g.fillRect(0, 0, W, H); }
    const play = G && !G.free && !G.steps && (screen === 'play' || screen === 'pause'), t = play ? time() - (G.run ? AudioKit.latency() : 0) : 0;
    if (play && G.run) {
      while (G.i < G.notes.length && (G.notes[G.i].done || G.notes[G.i].t < t - 1)) G.i++;
      for (let i = G.i; i < G.notes.length; i++) {
        const n = G.notes[i]; if (n.t > t + .3) break; if (n.done) continue;
        if (n.auto) { if (!n.sched && n.t < t + .15) { n.sched = true; AudioKit.hit(n.open ? 'open' : n.pad, n.step % 8 === 0 ? .85 : n.step % 4 === 0 ? .74 : .6, Math.max(AudioKit.ac.currentTime, G.t0 + n.t)); } if (t >= n.t) { n.done = true; Kit.flash(n.pad, .75); if (G.show) { G.combo++; G.max = Math.max(G.max, G.combo); G.got++; G.perf++; G.score += 100 * (1 + Math.min(3, G.combo / 10 | 0)); say(n.pad, 'Perfect', '#7ff0b2'); } } }
        else if (t - Math.max(0, P.lag) > n.t + wins()[2]) { n.done = true; G.combo = 0; say(n.pad, 'Miss', '#ff8d8d'); }
      }
      if (!G.demo) { const sc = `${G.score.toLocaleString('en')}<small>${G.combo > 1 ? G.combo + ' in a row' + (G.combo >= 10 ? ', x' + (1 + Math.min(3, G.combo / 10 | 0)) : '') : ''}</small>`; if (sc !== frame.sc) $('score').innerHTML = frame.sc = sc; } else if (frame.sc !== '') $('score').textContent = frame.sc = '';
      $('bar').style.width = Math.max(0, Math.min(100, 100 * time() / G.dur)) + '%'; if (time() > G.dur) finish();
    }
    if (screen !== 'calib') Kit.draw(g, now, vid ? .95 : 1); if (play) notes(t);
    if (screen === 'edit' || (G && (G.free || G.steps)) || (!vid && screen === 'play')) {
      g.font = `700 ${Math.max(14, H * .019)}px Figtree`; g.textAlign = 'center';
      for (const p of [...Kit.pads, Kit.KICK]) { const hit = screen === 'edit' && p.id !== 'kick' && Kit.clash(p), s = hit ? p.name + ': too close' : PHONE ? p.name : `${p.name} (${p.key})`, y = p.id === 'kick' ? H * .985 : (p.y * H + Kit.ry(p) + H * .032), w = g.measureText(s).width; g.fillStyle = hit ? '#c4242f' : 'rgba(38,6,12,.75)'; g.beginPath(); g.roundRect(p.x * W - w / 2 - 8, y - H * .019, w + 16, H * .028, 6); g.fill(); g.fillStyle = '#f6ead2'; g.fillText(s, p.x * W, y); }
    }
    if (vid && screen !== 'sett' && screen !== 'calib') Track.sticks(g, H, G && G.show && G.run && screen === 'play' ? pull : null);
    if (screen === 'play') lessonDraw(now, t);
    if (screen === 'calib') { g.beginPath(); g.arc(W / 2, H / 2, H * .1, 0, 7); g.lineWidth = 6; g.strokeStyle = '#26060c'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    g.textAlign = 'center'; g.font = `800 ${H * .032}px Figtree`; texts = texts.filter(q => now - q.at < 550);
    for (const q of texts) { const k = (now - q.at) / 550; g.globalAlpha = 1 - k * k; g.lineWidth = 5; g.strokeStyle = '#26060c'; g.strokeText(q.t, q.x * W, (q.y - k * .04) * H); g.fillStyle = q.col; g.fillText(q.t, q.x * W, (q.y - k * .04) * H); } g.globalAlpha = 1;
    if (screen === 'play' && vid && Track.engine && !st.hands && !(G && G.demo)) { frame.no = (frame.no || 0) + 1; if (frame.no === 240) tip('I can\'t see your hands. Sit back a little and add light.', 4); } else if (st.hands) frame.no = 0;
    if (screen === 'play' && G && G.free && st.small && st.hands && P.follow === 'hands' && now - (frame.far || -1e9) > 20000) { frame.far = now; tip('Your hands look small to the camera. Move closer for more accurate hits.', 5); }
  }
  const c = $('cam'); c.className = st.state === 'bad' ? 'bad' : st.hands ? 'ok' : ''; const ct = st.state === 'bad' ? st.msg : st.state === 'wait' ? 'Starting camera' : !Track.engine ? 'Loading hand tracking' : st.hands ? (st.hands > 1 ? P.follow === 'tips' ? 'Both tips seen' : 'Both hands seen' : P.follow === 'tips' ? 'One tip seen' : 'One hand seen') : P.follow === 'tips' ? 'Camera on. Raise your sticks.' : 'Camera on. Raise your hands.'; if (ct !== frame.ct) $('camT').textContent = frame.ct = ct;
  frame.n = (frame.n || 0) + 1; if (now - (frame.s || 0) > 1000) { frame.r = Math.round(frame.n * 1000 / (now - (frame.s || now - 1000))); frame.n = 0; frame.s = now; }
  if (screen === 'sett' && PHONE && st.state !== 'bad') $('track').textContent = `Camera ${st.camFps} a second, hands followed ${st.fps}, checked ${st.fixes || 0} (${Math.round(st.ms)} ms, ${Track.engine}), screen ${frame.r || 0}`;
  else if (screen === 'sett') $('track').textContent = st.state === 'bad' ? st.msg : Track.engine ? `Camera ${st.camFps} pictures a second, tracking ${st.fps}, ${Math.round(st.ms)} ms each, shutter ${st.shutter || 'checking'}, ${st.hands} ${P.follow === 'tips' ? 'tips' : 'hands'} seen${P.pedal === 'feet' ? ', ' + st.feet + ' feet' : ''}` : '';
  if (window.airReady) Air.tick(now);
  requestAnimationFrame(frame);
}
addEventListener('resize', resize); addEventListener('blur', () => { if (screen === 'play' && G && !G.free && !G.steps) pause(); });
(async () => {
  Kit.layout(P.lay[P.kit], P.kit); resize(); Track.set(P); segs(); document.fonts.load('40px Shrikhand').then(() => Kit.resize(W, H)); requestAnimationFrame(frame);
  AudioKit.init().then(vols).catch(console.error); Track.start(P.cam); try { mine = await db('readonly', o => o.getAll()); } catch (e) {}
})();
