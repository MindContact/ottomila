// A virtual analog polysynth laid out like the Roland JP-8000 (1996): two
// oscillators per voice, the first with the seven-saw "super saw", oscillator
// sync, ring and cross modulation, a multimode 12/24 dB filter, three
// envelopes, two LFOs, then tone control, a chorus/flanger/distortion block
// and a delay. Patch in, stereo float samples out.
//
// Written from the owner's manual and public analyses of the instrument (the
// super saw follows Adam Szabo's measurements: fixed detune ratios, the
// detune and mix curves, free-running phases, a high-pass at the note's
// pitch); it is not a copy of the original firmware. Pure computation, no Web
// API: it runs the same in an AudioWorklet and in Node.

import { defaultPatch } from './patch.js';

const TWO_PI = Math.PI * 2;
// Samples between two updates of pitch, filter and modulation.
const CTRL = 16;
const MAX_VOICES = 16;

export function midiToHz(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

// --- the super saw -----------------------------------------------------------

// Frequency offsets of the six side saws at full detune, relative to the
// centre one.
const SAW_OFFSETS = [-0.11002313, -0.06288439, -0.01952356, 0, 0.01991221, 0.06216538, 0.10745242];

// The detune knob is far from linear: most of its travel is fine detune, the
// last tenth goes wild. Position 0..1 in, amount 0..1 out.
const DETUNE_CURVE = [
  10028.7312891634, -50818.8652045924, 111363.4808729368, -138150.6761080548,
  106649.6679158292, -53046.9642751875, 17019.9518580080, -3425.0836591318,
  404.2703938388, -24.1878824391, 0.6717417634, 0.0030115596,
];

export function superSawDetune(x) {
  let y = 0;
  for (const c of DETUNE_CURVE) y = y * x + c;
  return y;
}

// The mix knob lowers the centre saw a little while it raises the six sides.
export function superSawMix(x) {
  return {
    centre: -0.55366 * x + 0.99785,
    side: -0.73764 * x * x + 1.2841 * x + 0.044372,
  };
}

// --- small pieces ------------------------------------------------------------

function polyBlep(t, dt) {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

// Deterministic noise, so a render is the same every time.
class Random {
  constructor(seed) {
    this.s = seed >>> 0 || 1;
  }

  // In [-1, 1).
  next() {
    this.s ^= this.s << 13;
    this.s ^= this.s >>> 17;
    this.s ^= this.s << 5;
    this.s >>>= 0;
    return this.s / 2147483648 - 1;
  }
}

// ADSR: linear attack, exponential decay and release. `rate` is how many
// times a second next() is called; times in ms, sustain 0..1.
class Envelope {
  constructor(rate) {
    this.rate = rate;
    this.level = 0;
    this.stage = 0; // 0 idle, 1 attack, 2 decay/sustain, 3 release
    this.set(1, 100, 1, 100);
  }

  // Reaches 1 % of the way left after `ms`.
  coef(ms) {
    return 1 - Math.exp(-4.6 / Math.max(1, (ms / 1000) * this.rate));
  }

  set(a, d, s, r) {
    this.up = 1 / Math.max(1, (a / 1000) * this.rate);
    this.cd = this.coef(d);
    this.cr = this.coef(r);
    this.s = s;
  }

  gate(on) {
    if (on) this.stage = 1;
    else if (this.stage !== 0) this.stage = 3;
  }

  next() {
    switch (this.stage) {
      case 1:
        this.level += this.up;
        if (this.level >= 1) {
          this.level = 1;
          this.stage = 2;
        }
        break;
      case 2:
        this.level += (this.s - this.level) * this.cd;
        break;
      case 3:
        this.level -= this.level * this.cr;
        if (this.level < 1e-4) {
          this.level = 0;
          this.stage = 0;
        }
        break;
      default: break;
    }
    return this.level;
  }
}

// Zero-delay-feedback state-variable filter; low, band and high outputs.
class Svf {
  constructor() {
    this.ic1 = 0;
    this.ic2 = 0;
    this.lp = 0;
    this.bp = 0;
    this.hp = 0;
    this.set(1000, 2, 48000);
  }

  // k is the damping: 2 = no resonance, near 0 = self-oscillation.
  set(cutoff, k, sampleRate) {
    const g = Math.tan((Math.PI * cutoff) / sampleRate);
    this.k = k;
    this.a1 = 1 / (1 + g * (g + k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }

  run(x) {
    const v3 = x - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.lp = v2;
    this.bp = v1;
    this.hp = x - this.k * v1 - v2;
  }

  reset() {
    this.ic1 = 0;
    this.ic2 = 0;
  }
}

function lfoValue(wave, phase, held) {
  switch (wave) {
    case 'saw': return 1 - 2 * phase;
    case 'square': return phase < 0.5 ? 1 : -1;
    case 'sh': return held;
    default: return 1 - 4 * Math.abs(phase - 0.5);
  }
}

const FB_SIZE = 4096;

// --- one voice ---------------------------------------------------------------

class Voice {
  constructor(sampleRate, seed) {
    this.sr = sampleRate;
    this.rnd = new Random(seed);
    this.amp = new Envelope(sampleRate);
    this.filterEnv = new Envelope(sampleRate / CTRL);
    this.pitchEnv = new Envelope(sampleRate / CTRL);
    this.f1 = new Svf();
    this.f2 = new Svf();
    this.noiseFilter = new Svf();
    this.phase = new Float64Array(7);
    this.inc = new Float64Array(7);
    this.phase2 = 0;
    this.fb = new Float32Array(FB_SIZE);
    this.fbPos = 0;
    this.hpState = 0;
    this.note = 60;      // the key
    this.pitch = 60;     // where the pitch is now (portamento)
    this.velocity = 1;
    this.lfoPhase = 0;
    this.lfoHeld = 0;
    this.lfoAge = 0;
    this.age = 0;
    this.held = false;
    this.countdown = 0;
    this.wave1 = '';
  }

  get active() {
    return this.amp.stage !== 0;
  }

  // `from` is the pitch to glide from (portamento); `retrigger` false keeps
  // the envelopes where they are (legato).
  start(patch, note, velocity, from, retrigger) {
    this.note = note;
    this.velocity = velocity;
    this.held = true;
    this.age = 0;
    this.pitch = patch.portamento > 0 ? from : note;
    if (!retrigger) return;
    // Free-running oscillators: every note finds the seven saws somewhere
    // else, which is half of the super saw's sound.
    for (let k = 0; k < 7; k++) this.phase[k] = (this.rnd.next() + 1) / 2;
    this.phase2 = 0;
    this.lfoPhase = 0;
    this.lfoAge = 0;
    this.lfoHeld = this.rnd.next();
    this.countdown = 0;
    this.amp.set(patch.ampA, patch.ampD, patch.ampS, patch.ampR);
    this.filterEnv.set(patch.filterA, patch.filterD, patch.filterS, patch.filterR);
    this.pitchEnv.set(patch.pitchEnvA, patch.pitchEnvD, 0, patch.pitchEnvD);
    // Starting from silence: clear what the last note left in the filters.
    if (this.amp.stage === 0) {
      this.f1.reset();
      this.f2.reset();
      this.noiseFilter.reset();
      this.fb.fill(0);
      this.hpState = 0;
    }
    this.amp.gate(true);
    this.filterEnv.gate(true);
    this.pitchEnv.gate(true);
  }

  release() {
    this.held = false;
    this.amp.gate(false);
    this.filterEnv.gate(false);
  }

  // Pitch, filter and modulation for the next CTRL samples.
  control(p, bend, lfo2) {
    const sr = this.sr;
    // Portamento: the pitch closes the distance exponentially.
    if (p.portamento > 0 && this.pitch !== this.note) {
      const c = 1 - Math.exp((-4.6 * CTRL) / ((p.portamento / 1000) * sr));
      this.pitch += (this.note - this.pitch) * c;
      if (Math.abs(this.note - this.pitch) < 0.001) this.pitch = this.note;
    } else {
      this.pitch = this.note;
    }

    // LFO 1 starts with every note and fades in.
    this.lfoPhase += (p.lfo1Rate * CTRL) / sr;
    if (this.lfoPhase >= 1) {
      this.lfoPhase -= 1;
      this.lfoHeld = this.rnd.next();
    }
    this.lfoAge += (CTRL * 1000) / sr;
    const fade = p.lfo1Fade > 0 ? Math.min(1, this.lfoAge / p.lfo1Fade) : 1;
    const lfo1 = lfoValue(p.lfo1Wave, this.lfoPhase, this.lfoHeld) * fade;
    this.lfo1 = lfo1;

    const fenv = this.filterEnv.next();
    const penv = this.pitchEnv.next();
    const pitch = this.pitch + bend + penv * p.pitchEnvDepth + lfo1 * p.lfo1Pitch + lfo2 * p.lfo2Pitch;
    const hz = Math.min(midiToHz(pitch), sr * 0.45);
    this.hz = hz;
    const base = hz / sr;
    if (p.osc1 === 'supersaw') {
      const detune = superSawDetune(Math.max(0, Math.min(1, p.ctrl1)));
      for (let k = 0; k < 7; k++) this.inc[k] = base * (1 + detune * SAW_OFFSETS[k]);
      const mix = superSawMix(Math.max(0, Math.min(1, p.ctrl2)));
      this.centre = mix.centre;
      this.side = mix.side;
      // One-pole high-pass at the note: removes what aliases below it.
      this.hpCoef = Math.exp((-TWO_PI * hz) / sr);
    } else {
      this.inc[0] = base;
    }
    this.inc2 = Math.min(midiToHz(pitch + p.osc2Range + p.osc2Fine / 100), sr * 0.45) / sr;

    // Pulse widths, kept away from the ends where the pulse disappears.
    this.pw1 = Math.max(0.05, Math.min(0.95, 0.5 - 0.45 * p.ctrl1 + 0.4 * p.ctrl2 * lfo1));
    this.pw2 = Math.max(0.05, Math.min(0.95, 0.5 - 0.45 * p.osc2Pw + 0.4 * p.osc2Pwm * lfo1));
    this.triOffset = Math.max(0, Math.min(1, p.ctrl1 + 0.5 * p.ctrl2 * lfo1));
    if (p.osc1 === 'noise') {
      this.noiseFilter.set(Math.min(100 * Math.pow(120, p.ctrl1), sr * 0.45), 2 - 1.9 * p.ctrl2, sr);
    }
    if (p.osc1 === 'feedback') {
      // The loop is tuned to a harmonic of the note, like a string that
      // feeds back at one of its overtones.
      const harmonic = 1 + Math.round(p.ctrl1 * 7);
      this.fbDelay = Math.max(2, Math.min(FB_SIZE - 2, sr / (hz * harmonic)));
    }

    const octaves = (p.keyFollow * (this.pitch - 60)) / 12 + p.filterEnvDepth * fenv
      + p.lfo1Filter * lfo1 + p.lfo2Filter * lfo2;
    const cutoff = Math.max(20, Math.min(p.cutoff * Math.pow(2, octaves), sr * 0.45));
    const res = Math.max(0, Math.min(1, p.resonance));
    this.f1.set(cutoff, 2 - 1.96 * res, sr);
    // Second stage for the 24 dB slope: flat, the resonance stays on the first.
    this.f2.set(cutoff, Math.SQRT2, sr);
    this.gain = this.velocity * p.ampLevel
      * (1 - p.lfo1Amp * (0.5 - 0.5 * lfo1)) * (1 - p.lfo2Amp * (0.5 - 0.5 * lfo2));
  }

  osc2(wave) {
    const t = this.phase2;
    const dt = this.inc2;
    switch (wave) {
      case 'saw': return 2 * t - 1 - polyBlep(t, dt);
      case 'triangle': return 1 - 4 * Math.abs(t - 0.5);
      case 'noise': return this.rnd.next();
      default: {
        const pw = this.pw2;
        let t2 = t + 1 - pw;
        if (t2 >= 1) t2 -= 1;
        return (t < pw ? 1 : -1) + polyBlep(t, dt) - polyBlep(t2, dt);
      }
    }
  }

  osc1(wave, mod) {
    const phase = this.phase;
    const inc = this.inc;
    this.wrapped = false;
    if (wave === 'supersaw') {
      let side = 0;
      let centre = 0;
      for (let k = 0; k < 7; k++) {
        let t = phase[k] + inc[k] * mod;
        if (t >= 1) t -= 1;
        else if (t < 0) t += 1;
        phase[k] = t;
        if (k === 3) centre = 2 * t - 1;
        else side += 2 * t - 1;
      }
      const x = centre * this.centre + side * this.side;
      const low = this.hpState + (1 - this.hpCoef) * (x - this.hpState);
      this.hpState = low;
      return (x - low) * 0.5;
    }
    const dt = inc[0];
    let t = phase[0] + dt * mod;
    if (t >= 1) {
      t -= 1;
      this.wrapped = true;
    } else if (t < 0) {
      t += 1;
    }
    phase[0] = t;
    switch (wave) {
      case 'saw': return 2 * t - 1 - polyBlep(t, dt);
      case 'triangle': return 1 - 4 * Math.abs(t - 0.5);
      case 'trimod': {
        // A triangle with its second half lifted: the step it makes adds the
        // harmonics a plain triangle lacks.
        const m = this.triOffset;
        let t2 = t + 0.5;
        if (t2 >= 1) t2 -= 1;
        return (1 - 4 * Math.abs(t - 0.5) + (t >= 0.5 ? m : -m) + m * (polyBlep(t2, dt) - polyBlep(t, dt))) / (1 + m);
      }
      case 'noise': {
        this.noiseFilter.run(this.rnd.next());
        return this.noiseFilter.lp * 1.5;
      }
      case 'feedback': {
        // A saw into a delay loop one harmonic long, driven until it sings.
        const pos = this.fbPos;
        const read = pos - this.fbDelay + FB_SIZE;
        const i = Math.floor(read);
        const f = read - i;
        const a = this.fb[i % FB_SIZE];
        const b = this.fb[(i + 1) % FB_SIZE];
        const delayed = a + (b - a) * f;
        const y = Math.tanh((2 * t - 1 - polyBlep(t, dt)) * 0.6 + delayed * this.fbAmount);
        this.fb[pos] = y;
        this.fbPos = (pos + 1) % FB_SIZE;
        return y;
      }
      default: {
        const pw = this.pw1;
        let t2 = t + 1 - pw;
        if (t2 >= 1) t2 -= 1;
        return (t < pw ? 1 : -1) + polyBlep(t, dt) - polyBlep(t2, dt);
      }
    }
  }

  // Adds `n` samples to `out` from `offset`.
  render(out, offset, n, p, bend, lfo2) {
    const g1 = p.balance > 0 ? 1 - p.balance : 1;
    const g2 = p.balance < 0 ? 1 + p.balance : 1;
    const wave1 = p.osc1;
    const wave2 = p.osc2;
    const xmod = p.xmod * 4;
    const type = p.filterType;
    const steep = p.filterSlope === 24;
    this.fbAmount = 0.5 + 0.48 * p.ctrl2;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      // Also when the patch changed oscillator 1 under a ringing note: what
      // the new waveform reads was never computed for this voice.
      if (this.countdown <= 0 || this.wave1 !== wave1) {
        this.countdown = CTRL;
        this.wave1 = wave1;
        this.control(p, bend, lfo2);
      }
      this.countdown--;

      // Oscillator 2 first: it modulates oscillator 1 (cross modulation),
      // and oscillator 1 resets it (sync).
      let t = this.phase2 + this.inc2;
      if (t >= 1) t -= 1;
      this.phase2 = t;
      s2 = this.osc2(wave2);
      const s1 = this.osc1(wave1, 1 + xmod * s2);
      if (p.sync && this.wrapped) this.phase2 = (this.phase[0] / this.inc[0]) * this.inc2;
      if (p.ring) s2 *= s1;

      let x = s1 * g1 + s2 * g2;
      this.f1.run(x);
      x = type === 'hpf' ? this.f1.hp : type === 'bpf' ? this.f1.bp : this.f1.lp;
      if (steep) {
        this.f2.run(x);
        x = type === 'hpf' ? this.f2.hp : type === 'bpf' ? this.f2.bp : this.f2.lp;
      }
      out[offset + i] += x * this.amp.next() * this.gain;
    }
    this.age += n;
  }
}

// --- the synth ---------------------------------------------------------------

const DELAY_SECONDS = 2;
const MOD_SIZE = 4096;

export class Synth {
  constructor(sampleRate, patch = defaultPatch()) {
    this.sr = sampleRate;
    this.patch = patch;
    this.voices = Array.from({ length: MAX_VOICES }, (_, i) => new Voice(sampleRate, 7919 * (i + 1)));
    // Pitch bend in semitones, on every voice.
    this.bend = 0;
    this.lfo2Phase = 0;
    this.mono = new Float32Array(128);
    // Keys held in mono mode, last pressed last.
    this.stack = [];
    this.lastNote = 60;
    this.lowState = 0;
    this.highState = 0;
    this.driveState = 0;
    this.modL = new Float32Array(MOD_SIZE);
    this.modR = new Float32Array(MOD_SIZE);
    this.modPos = 0;
    this.modPhase = 0;
    this.delayL = new Float32Array(Math.ceil(sampleRate * DELAY_SECONDS));
    this.delayR = new Float32Array(this.delayL.length);
    this.delayPos = 0;
  }

  // The patch is read while rendering, so changing one of its fields is
  // heard at once; setPatch swaps the whole object.
  setPatch(patch) {
    this.patch = patch;
  }

  get polyphony() {
    return Math.max(1, Math.min(MAX_VOICES, this.patch.voices | 0));
  }

  // velocity 0..1.
  noteOn(note, velocity = 1) {
    const p = this.patch;
    if (p.mono) {
      const v = this.voices[0];
      const legato = p.legato && this.stack.length > 0 && v.active;
      this.stack = this.stack.filter((n) => n !== note);
      this.stack.push(note);
      v.start(p, note, velocity, v.active ? v.pitch : this.lastNote, !legato);
      this.lastNote = note;
      return;
    }
    const n = this.polyphony;
    let best = null;
    for (let i = 0; i < n && !best; i++) if (!this.voices[i].active) best = this.voices[i];
    // No free voice: the oldest released one, else the oldest.
    if (!best) {
      for (let i = 0; i < n; i++) {
        const v = this.voices[i];
        if (!v.held && (!best || v.age > best.age)) best = v;
      }
    }
    if (!best) {
      for (let i = 0; i < n; i++) if (!best || this.voices[i].age > best.age) best = this.voices[i];
    }
    best.start(p, note, velocity, this.lastNote, true);
    this.lastNote = note;
  }

  noteOff(note) {
    const p = this.patch;
    if (p.mono) {
      const top = this.stack[this.stack.length - 1];
      this.stack = this.stack.filter((n) => n !== note);
      const v = this.voices[0];
      if (!this.stack.length) {
        if (v.held) v.release();
      } else if (top === note) {
        // Back to the key still held underneath.
        const back = this.stack[this.stack.length - 1];
        v.start(p, back, v.velocity, v.pitch, !p.legato);
        this.lastNote = back;
      }
      return;
    }
    for (const v of this.voices) if (v.held && v.note === note) v.release();
  }

  allNotesOff() {
    this.stack = [];
    for (const v of this.voices) if (v.held) v.release();
  }

  // True while a voice is sounding (the delay may still ring after that).
  get active() {
    return this.voices.some((v) => v.active);
  }

  // Writes `n` stereo samples, replacing what is in the buffers.
  render(left, right, n) {
    const p = this.patch;
    const sr = this.sr;
    if (this.mono.length < n) this.mono = new Float32Array(n);
    const mono = this.mono;
    mono.fill(0, 0, n);

    // LFO 2 is one for the whole synth, as if moved by the mod lever.
    const lfo2 = Math.sin(this.lfo2Phase * TWO_PI);
    this.lfo2Phase = (this.lfo2Phase + (p.lfo2Rate * n) / sr) % 1;
    for (const v of this.voices) if (v.active) v.render(mono, 0, n, p, this.bend, lfo2);

    // Tone control: two shelves made of one-pole low-passes.
    const bass = Math.pow(10, p.bass / 20) - 1;
    const treble = Math.pow(10, p.treble / 20) - 1;
    const lowC = 1 - Math.exp((-TWO_PI * 250) / sr);
    const highC = 1 - Math.exp((-TWO_PI * 4000) / sr);
    const fx = p.fx;
    const level = Math.max(0, Math.min(1, p.fxLevel));
    const drive = 1 + level * 24;
    const driveC = 1 - Math.exp((-TWO_PI * 6000) / sr);
    const panR = 0.5 + 0.5 * Math.max(-1, Math.min(1, p.pan));
    const gl = Math.cos(panR * Math.PI * 0.5) * Math.SQRT2;
    const gr = Math.sin(panR * Math.PI * 0.5) * Math.SQRT2;

    // Chorus and flanger: one modulated delay per side, a quarter turn apart.
    const flanger = fx === 'flanger';
    const modOn = fx === 'chorus' || flanger;
    const modBase = (flanger ? 0.0025 : 0.012) * sr;
    const modDepth = (flanger ? 0.002 : 0.004) * sr;
    const modRate = (flanger ? 0.25 : 0.6) / sr;
    const modFb = flanger ? 0.6 : 0;

    const dLen = this.delayL.length;
    const dTime = Math.max(1, Math.min(dLen - 1, Math.round((p.delayTime / 1000) * sr)));
    const dFb = Math.max(0, Math.min(0.95, p.delayFeedback));
    const dLevel = Math.max(0, Math.min(1, p.delayLevel));

    for (let i = 0; i < n; i++) {
      let x = mono[i] * 0.3;
      this.lowState += (x - this.lowState) * lowC;
      this.highState += (x - this.highState) * highC;
      x += bass * this.lowState + treble * (x - this.highState);
      if (fx === 'distortion') {
        this.driveState += (Math.tanh(x * drive) - this.driveState) * driveC;
        x = this.driveState * (0.35 + 0.65 / Math.sqrt(drive));
      }
      let l = x * gl;
      let r = x * gr;

      if (modOn) {
        this.modPhase += modRate;
        if (this.modPhase >= 1) this.modPhase -= 1;
        const pos = this.modPos;
        const dl = modBase + modDepth * Math.sin(this.modPhase * TWO_PI);
        const dr = modBase + modDepth * Math.cos(this.modPhase * TWO_PI);
        const wl = tap(this.modL, pos, dl);
        const wr = tap(this.modR, pos, dr);
        this.modL[pos] = l + wl * modFb;
        this.modR[pos] = r + wr * modFb;
        this.modPos = (pos + 1) % MOD_SIZE;
        l += wl * level;
        r += wr * level;
      }

      if (dLevel > 0) {
        const pos = this.delayPos;
        const read = (pos - dTime + dLen) % dLen;
        const wl = this.delayL[read];
        const wr = this.delayR[read];
        this.delayL[pos] = l + wl * dFb;
        this.delayR[pos] = r + wr * dFb;
        this.delayPos = (pos + 1) % dLen;
        l += wl * dLevel;
        r += wr * dLevel;
      }

      left[i] = Math.tanh(l);
      right[i] = Math.tanh(r);
    }
  }
}

// Reads a delay line `delay` samples (fractional) behind `pos`.
function tap(buf, pos, delay) {
  const read = pos - delay + MOD_SIZE;
  const i = Math.floor(read);
  const f = read - i;
  const a = buf[i % MOD_SIZE];
  return a + (buf[(i + 1) % MOD_SIZE] - a) * f;
}
