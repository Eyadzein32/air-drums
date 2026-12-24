// Drum samples (two recordings per drum, soft and hard) and the mixer.
const AudioKit = (() => {
  const V = {
    kick: ['bass_soft', 'bass_hard'], snare: ['snare_soft', 'snare_hard'],
    tom1: ['tom_hi_soft', 'tom_hi_hard'], tom2: ['tom_mid_soft', 'tom_mid_hard'], floor: ['tom_lo_soft', 'tom_lo_hard'],
    hat: ['cymbal_closed', 'cymbal_closed'], open: ['cymbal_open', 'cymbal_open'], chick: ['cymbal_pedal', 'cymbal_pedal'],
    crash: ['splash_soft', 'splash_hard'], ride: ['cymbal_soft', 'cymbal_hard']
  };
  const PAN = { hat: -.45, open: -.45, chick: -.45, crash: -.35, snare: -.12, tom1: -.15, tom2: .15, floor: .35, ride: .45, kick: 0 };
  const LEVEL = { hat: .75, open: .6, chick: .6, crash: .8, ride: .7, kick: 1.25, snare: 1, tom1: 1, tom2: 1, floor: 1.1 };
  let ac, drums, music, room, master; const buf = {}, openHats = [];
  async function init() {
    if (ac) return;
    ac = new AudioContext({ latencyHint: 'interactive' });
    const comp = new DynamicsCompressorNode(ac, { threshold: -10, ratio: 4, attack: .002, release: .12 });
    master = new GainNode(ac, { gain: .95 }); comp.connect(master).connect(ac.destination);
    drums = new GainNode(ac, { gain: 1 }); drums.connect(comp);
    music = new GainNode(ac, { gain: .7 }); music.connect(comp);
    const n = ac.sampleRate * .7 | 0, ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    const cv = new ConvolverNode(ac, { buffer: ir }); room = new GainNode(ac, { gain: .16 });
    drums.connect(room).connect(cv).connect(comp);
    const names = [...new Set(Object.values(V).flat())];
    await Promise.all(names.map(async f => {
      const b = await ac.decodeAudioData(await (await fetch('s/' + f + '.mp3')).arrayBuffer());
      const d = b.getChannelData(0); let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v));
      let i = 0; while (i < d.length && Math.abs(d[i]) < pk * .03) i++;     // skip silence so hits are instant
      buf[f] = { b, start: Math.max(0, i / b.sampleRate - .001), gain: .8 / (pk || 1) };
    }));
  }
  function hit(id, vol, when) {
    if (!ac) return; when = when || ac.currentTime;
    if (id === 'hat' || id === 'chick') while (openHats.length) { const g = openHats.pop(); g.gain.setTargetAtTime(0, when, .018); }
    const [soft, hard] = V[id], mix = Math.min(1, Math.max(0, (vol - .3) / .4));
    const amp = LEVEL[id] * Math.pow(vol, 1.5);
    const pan = new StereoPannerNode(ac, { pan: PAN[id] }), tone = new BiquadFilterNode(ac, { type: 'lowpass', frequency: 1800 + 18000 * Math.pow(vol, 1.3), Q: .3 });
    const out = new GainNode(ac, { gain: 1 }); tone.connect(pan).connect(out).connect(drums);
    if (id === 'open') openHats.push(out);
    const rate = .985 + Math.random() * .03;
    for (const [f, g] of soft === hard ? [[soft, 1]] : [[soft, Math.cos(mix * Math.PI / 2)], [hard, Math.sin(mix * Math.PI / 2)]]) {
      if (g < .02) continue; const s = buf[f]; if (!s) continue;
      const src = new AudioBufferSourceNode(ac, { buffer: s.b, playbackRate: rate }), gn = new GainNode(ac, { gain: g * amp * s.gain });
      src.connect(gn).connect(tone); src.start(when, s.start);
    }
  }
  return { init, hit, get ac() { return ac; }, get music() { return music; }, setDrums: v => drums && (drums.gain.value = v), setMusic: v => music && (music.gain.value = v), setRoom: v => room && (room.gain.value = v),
    latency: () => ac ? (ac.outputLatency || ac.baseLatency || 0) : 0 };
})();
