// Original songs: 16 steps per bar. Backing is rendered fresh at whatever speed you pick, so pitch never drops.
const Songs = (() => {
  const M = [0, 4, 7], m = [0, 3, 7];
  const list = [
    { id: 'light', title: 'First Light', style: 'Easy rock', bpm: 84, level: 1, swing: 0,
      pats: {
        A: { k: 'x.......x.......', s: '....x.......x...', h: 'x...x...x...x...' },
        B: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        C: { k: 'x.......x.x.....', s: '....x.......x...', r: 'x...x...x...x...' },
        F: { k: 'x.......x.......', s: '....x...x.x.....', a: '............x...', b: '..............x.', h: 'x...x...........' } },
      form: 'AAAAAAAF*BBBBBBBF*CCCCCCCF*BBBBBBBF', chords: [[45, m], [41, M], [48, M], [43, M]], voice: 'rock' },
    { id: 'mirror', title: 'Mirror Ball', style: 'Disco', bpm: 114, level: 2,
      pats: {
        A: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.......x.......' },
        B: { k: 'x...x...x...x...', s: '....x.......x...', o: '..x...x...x...x.' },
        C: { k: 'x...x...x...x...', s: '....x.......x...', r: 'x.x.x.x.x.x.x.x.' },
        F: { k: 'x...x...x...x...', s: '....x...x.x.x.xx', o: '..x...x.........' } },
      form: 'AAAAAAAF*BBBBBBBF*CCCCCCCF*BBBBBBBF*BBBBBBBF', chords: [[45, m], [50, m], [43, M], [48, M]], voice: 'disco' },
    { id: 'corniche', title: 'Corniche Night', style: 'Maqsoum groove', bpm: 98, level: 3,
      pats: {
        A: { k: 'x.......x.......', s: '..x...x.....x...' },
        B: { k: 'x.......x.......', s: '..x...x.....x...', h: 'x...x...x...x...' },
        C: { k: 'x.......x.......', s: '..x...x.....x...', r: 'x...x...x...x...', c2: '.............x.x' },
        F: { k: 'x.......x.......', s: '..x...x.........', a: '........x.x.....', b: '............x...', c2: '..............x.' } },
      form: 'AAAAAAAF*BBBBBBBF*CCCCCCCF*BBBBBBBF*BBBBBBBF', chords: [[50, M], [50, M], [51, M], [48, m]], voice: 'oud' },
    { id: 'redline', title: 'Redline', style: 'Punk', bpm: 160, level: 4,
      pats: {
        A: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x...x...x...x...' },
        B: { k: 'x.....x.x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        C: { k: 'x.....x.x.x.....', s: '....x.......x...', r: 'x...x...x...x...' },
        F: { k: 'x.......x.......', s: 'x.x.x...........', a: '......x.x.......', b: '..........x.x...', c2: '..............x.' } },
      form: 'AAAAAAAF*BBBBBBBF*CCCCCCCF*BBBBBBBF*AAAAAAAF*BBBBBBBF', chords: [[40, m], [43, M], [50, M], [45, M]], voice: 'punk' }
  ];
  const ROW = { k: 'kick', s: 'snare', h: 'hat', o: 'hat', r: 'ride', a: 'tom1', b: 'tom2', c2: 'floor', c: 'crash' };
  const bars = s => { const o = []; let star = !s.plain; for (const c of s.form) { if (c === '*') { star = true; continue; } o.push({ p: c, crash: star }); star = false; } return o; };
  const LEAD = 4; // count-in beats

  function chart(s, speed) {
    const step = 60 / (s.bpm * speed) / 4, notes = [];
    bars(s).forEach((b, i) => {
      const p = s.pats[b.p];
      for (const r in p) for (let k = 0; k < 16; k++) if (p[r][k] === 'x') {
        if (b.crash && k === 0 && (r === 'h' || r === 'r' || r === 'o')) continue;
        notes.push({ t: (LEAD * 4 + i * 16 + k) * step, pad: ROW[r], open: r === 'o', step: k });
      }
      if (b.crash) notes.push({ t: (LEAD * 4 + i * 16) * step, pad: 'crash', step: 0 });
    });
    const n = bars(s).length; if (!s.plain) notes.push({ t: (LEAD * 4 + n * 16) * step, pad: 'crash', step: 0 }, { t: (LEAD * 4 + n * 16) * step, pad: 'kick', step: 0 });
    return notes.sort((a, b) => a.t - b.t);
  }

  let cache = {};
  async function render(s, speed) { const k = s.id + speed; return cache[k] || (cache = { [k]: await synth(s, speed) })[k]; }
  async function synth(s, speed) {
    const step = 60 / (s.bpm * speed) / 4, bs = bars(s), dur = (LEAD * 4 + bs.length * 16) * step + 3, sr = 44100;
    const ac = new OfflineAudioContext(2, Math.ceil(dur * sr), sr);
    const out = new DynamicsCompressorNode(ac, { threshold: -14, ratio: 3 }), g = new GainNode(ac, { gain: .8 }); out.connect(g).connect(ac.destination);
    const dl = new DelayNode(ac, { delayTime: step * 3, maxDelayTime: 2 }), fb = new GainNode(ac, { gain: .3 }), wet = new GainNode(ac, { gain: .25 }); dl.connect(fb).connect(dl); dl.connect(wet).connect(out);
    const hz = n => 440 * Math.pow(2, (n - 69) / 12);
    function tone(t, d, n, type, vol, cut, o = {}) {
      const f = new BiquadFilterNode(ac, { type: 'lowpass', frequency: cut, Q: o.q || .7 }), a = new GainNode(ac, { gain: 0 }), p = new StereoPannerNode(ac, { pan: o.pan || 0 });
      f.connect(a).connect(p).connect(out); if (o.echo) p.connect(dl);
      const at = o.at || .006; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol, t + at);
      if (o.pluck) { a.gain.setTargetAtTime(0, t + at, d * .35); f.frequency.setValueAtTime(cut, t); f.frequency.setTargetAtTime(cut * .25, t, d * .3); }
      else { a.gain.setValueAtTime(vol, t + Math.max(at, d * .8)); a.gain.linearRampToValueAtTime(0, t + d); }
      for (const m of [].concat(n)) for (const det of o.det || [0]) { const q = new OscillatorNode(ac, { type, frequency: hz(m), detune: det }); q.connect(f); q.start(t); q.stop(t + d * (o.pluck ? 2 : 1) + .05); }
    }
    for (let i = 0; i < LEAD; i++) { const t = i * 4 * step; tone(t, .06, i ? 91 : 96, 'triangle', .5, 6000, { pluck: 1 }); }
    if (s.click) for (let i = LEAD; i < LEAD + bs.length * 4; i++) tone(i * 4 * step, .05, i % 4 ? 86 : 91, 'triangle', .3, 6000, { pluck: 1 });
    const lead = { rock: [12, null, 7, null, 10, 7, null, 5], disco: [12, 12, null, 15, null, 12, 10, 7], oud: [0, 1, 4, 5, 4, 1, 0, null, 7, 5, 4, 1, 4, 1, 0, null], punk: [12, null, 12, 10, null, 7, 10, null] }[s.voice];
    const barNotes = (b, i) => {
      const T = (LEAD * 4 + i * 16) * step, [root, q] = s.chords[i % 4], S = k => T + k * step, sec = i >> 3;
      const chord = q.map(x => root + 12 + x), v = s.voice;
      if (v === 'rock') {
        for (let k = 0; k < 16; k += 2) tone(S(k), step * 1.8, root - 12, 'sawtooth', .28, 500);
        chord.forEach((n, j) => tone(T, step * 15.5, n, 'sawtooth', .055, sec % 2 ? 2200 : 1300, { det: [-7, 7], pan: j - 1 ? .4 : -.4, at: .02 }));
      } else if (v === 'disco') {
        for (let k = 0; k < 16; k += 2) tone(S(k), step * 1.6, root - 12 + (k % 4 ? 12 : 0), 'sawtooth', .28, 700);
        for (const k of [2, 3, 6, 10, 11, 14]) tone(S(k), step * .9, chord.map(n => n + 12), 'square', .045, 2600, { pluck: 1, pan: .35 });
        chord.forEach(n => tone(T, step * 15.8, n + 12, 'sawtooth', .03, 1800, { det: [-9, 9], at: .15, pan: -.3 }));
      } else if (v === 'oud') {
        for (const [k, o] of [[0, 0], [3, 7], [6, 0], [8, 0], [12, 7], [14, 0]]) tone(S(k), step * 2, root - 12 + o, 'triangle', .5, 600);
        chord.forEach(n => tone(T, step * 15.8, n, 'sawtooth', .035, 900, { det: [-6, 6], at: .2 }));
      } else {
        for (let k = 0; k < 16; k += 2) { tone(S(k), step * 1.7, root - 12, 'sawtooth', .28, 800); tone(S(k), step * (sec % 2 ? 1.9 : 1), [root, root + 7, root + 12], 'sawtooth', .07, 2600, { det: k % 4 ? [-8, 8] : [-6, 9], pan: k % 4 ? .25 : -.25 }); }
      }
      if (sec > 0 && !s.click) {
        if (v === 'oud') for (let k = 0; k < 8; k++) { const n = lead[k + (i % 2) * 8]; if (n !== null) for (const j of [0, 1]) tone(S(k * 2 + j), step * 1.5, 62 + n + (sec === 2 ? 12 : 0), 'sawtooth', j ? .09 : .17, 3200, { pluck: 1, echo: 1, pan: .1 }); }
        else if (sec % 2 || v !== 'rock') for (let k = 0; k < 8; k++) { const n = lead[(k + (i % 4 === 3 ? 3 : 0)) % 8]; if (n !== null) tone(S(k * 2), step * 1.9, s.chords[0][0] + 12 + n, 'square', .075, 2400, { pluck: 1, echo: 1, pan: -.1 }); }
      }
    };
    bs.forEach((b, i) => { ac.suspend((LEAD * 4 + i * 16) * step - .1).then(() => { barNotes(b, i); if (i === bs.length - 1) ending(); ac.resume(); }); });
    const ending = () => { const E = (LEAD * 4 + bs.length * 16) * step, [r0, q0] = s.chords[0];
    tone(E, 2.4, r0 - 12, 'sawtooth', .3, 600, { pluck: 1 }); q0.forEach(x => tone(E, 2.4, r0 + 12 + x, 'sawtooth', .1, 2000, { pluck: 1, det: [-7, 7] })); };
    return ac.startRendering();
  }
  // Easy: main beats only
  const easy = notes => { const has = new Map(); for (const n of notes) if (n.pad === 'snare') has.set(n.t.toFixed(3), 1);
    return notes.filter(n => n.pad === 'kick' ? n.step % 4 === 0 : (n.pad === 'hat' || n.pad === 'ride') ? (n.open ? n.step % 8 === 2 : n.step % 4 === 0 && !has.has(n.t.toFixed(3))) : n.step % 2 === 0); };
  return { list, chart, render, easy, length: s => (LEAD * 4 + bars(s).length * 16) * 15 / s.bpm };
})();
if (typeof module !== 'undefined') module.exports = Songs;
