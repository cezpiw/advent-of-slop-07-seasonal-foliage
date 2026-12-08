// A slow drone that follows the season, and a bell for each new seed. All made with WebAudio, nothing downloaded.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let wet: AudioNode | null = null;
const voices: OscillatorNode[] = [];
const voiceGain: GainNode[] = [];

function impulse(c: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}

function start(chord: number[]): void {
  const c = new AudioContext();
  ctx = c;
  master = c.createGain();
  master.gain.value = 0;
  master.connect(c.destination);
  const verb = c.createConvolver();
  verb.buffer = impulse(c, 5);
  const verbGain = c.createGain();
  verbGain.gain.value = 0.9;
  verb.connect(verbGain).connect(master);
  wet = verb;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  lp.Q.value = 0.4;
  lp.connect(master);
  lp.connect(verb);
  // The filter opens and closes like breathing.
  const breath = c.createOscillator();
  const bg = c.createGain();
  breath.frequency.value = 0.1;
  bg.gain.value = 400;
  breath.connect(bg).connect(lp.frequency);
  breath.start();
  chord.forEach((f, i) => {
    const o = c.createOscillator();
    o.type = i === 0 ? 'sine' : 'triangle';
    o.frequency.value = f;
    o.detune.value = (i % 2 ? 1 : -1) * 4;
    const g = c.createGain();
    g.gain.value = i === 0 ? 0.16 : 0.06;
    // Each voice swells on its own slow cycle.
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 0.03 + i * 0.017;
    lg.gain.value = i === 0 ? 0.04 : 0.035;
    lfo.connect(lg).connect(g.gain);
    lfo.start();
    o.connect(g).connect(lp);
    o.start();
    voices.push(o);
    voiceGain.push(g);
  });
}

export function soundOn(chord: number[]): void {
  if (ctx === null) start(chord);
  const c = ctx as AudioContext;
  void c.resume();
  master?.gain.setTargetAtTime(0.5, c.currentTime, 1.5);
}

export function soundOff(): void {
  if (ctx === null || master === null) return;
  master.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
}

export function setChord(chord: number[]): void {
  if (ctx === null) return;
  const t = ctx.currentTime;
  voices.forEach((o, i) => o.frequency.setTargetAtTime(chord[i] ?? 110, t, 2));
}

/** A soft bell: a few inharmonic partials, straight into the reverb. */
export function bell(base: number): void {
  if (ctx === null || wet === null || master === null || master.gain.value < 0.01) return;
  const c = ctx;
  const t = c.currentTime;
  [1, 2.76, 5.4, 8.93].forEach((p, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = base * p;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12 / (i + 1), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4 / (i + 1));
    o.connect(g);
    g.connect(wet as AudioNode);
    g.connect(master as AudioNode);
    o.start(t);
    o.stop(t + 4.2);
  });
}
