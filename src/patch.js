// The patch: every parameter of the synth as plain JSON, in musical units,
// and the factory presets. A patch is what Synth reads while it renders.
//
// Oscillator 1 has two controls whose meaning depends on the waveform:
//   supersaw   ctrl1 detune, ctrl2 mix of the six side saws
//   square     ctrl1 pulse width, ctrl2 pulse-width modulation by LFO 1
//   trimod     ctrl1 offset, ctrl2 offset modulation by LFO 1
//   noise      ctrl1 cutoff, ctrl2 resonance of its own filter
//   feedback   ctrl1 harmonic the loop is tuned to, ctrl2 feedback amount
//   saw, triangle   unused

export const OSC1_WAVES = ['supersaw', 'trimod', 'noise', 'feedback', 'square', 'saw', 'triangle'];
export const OSC2_WAVES = ['square', 'saw', 'triangle', 'noise'];
export const LFO_WAVES = ['triangle', 'saw', 'square', 'sh'];
export const FILTER_TYPES = ['lpf', 'bpf', 'hpf'];
export const EFFECTS = ['off', 'chorus', 'flanger', 'distortion'];

export function defaultPatch(fields = {}) {
  return {
    // Oscillators.
    osc1: 'supersaw', ctrl1: 0.5, ctrl2: 0.7,
    osc2: 'saw', osc2Range: 0, osc2Fine: 0, osc2Pw: 0, osc2Pwm: 0,
    sync: false, ring: false, xmod: 0,
    balance: -1,              // -1 oscillator 1 only, 0 both, 1 oscillator 2 only
    pitchEnvDepth: 0,         // semitones
    pitchEnvA: 1, pitchEnvD: 200,
    // LFO 1 (per note) and LFO 2 (one for the synth, a sine).
    lfo1Wave: 'triangle', lfo1Rate: 5, lfo1Fade: 0,
    lfo1Pitch: 0,             // semitones
    lfo1Filter: 0,            // octaves
    lfo1Amp: 0,               // 0..1
    lfo2Rate: 5, lfo2Pitch: 0, lfo2Filter: 0, lfo2Amp: 0,
    // Filter.
    filterType: 'lpf', filterSlope: 24,
    cutoff: 2400,             // Hz, at C4
    resonance: 0.15,          // 0..1
    keyFollow: 0.5,           // octaves of cutoff per octave of keyboard
    filterEnvDepth: 2,        // octaves
    filterA: 2, filterD: 400, filterS: 0.4, filterR: 300,
    // Amplifier.
    ampLevel: 0.8,
    ampA: 3, ampD: 300, ampS: 0.8, ampR: 250,
    pan: 0,
    // Tone control, effect and delay.
    bass: 0, treble: 0,       // dB
    fx: 'chorus', fxLevel: 0.4,
    delayTime: 375, delayFeedback: 0.35, delayLevel: 0,
    // Keyboard.
    voices: 8,
    mono: false, legato: false,
    portamento: 0,            // ms
    ...fields,
  };
}

const preset = (name, fields) => ({ name, ...defaultPatch(fields) });

// Sounds written for this library, in the styles the instrument is known for.
export const PRESETS = [
  preset('Super saw lead', {}),
  preset('Trance pluck', {
    ctrl1: 0.45, ctrl2: 0.85, cutoff: 500, resonance: 0.25, filterEnvDepth: 4.5,
    filterA: 1, filterD: 260, filterS: 0, filterR: 200,
    ampA: 1, ampD: 400, ampS: 0, ampR: 240, delayLevel: 0.35, fxLevel: 0.3,
  }),
  preset('Hoover', {
    ctrl1: 0.82, ctrl2: 1, osc2: 'square', osc2Range: -12, osc2Pw: 0.5, osc2Pwm: 0.6, balance: 0,
    pitchEnvDepth: -7, pitchEnvA: 1, pitchEnvD: 180, lfo1Rate: 6.5,
    cutoff: 3200, filterEnvDepth: 1, mono: true, legato: true, portamento: 90, fxLevel: 0.6,
  }),
  preset('Warm pad', {
    ctrl1: 0.35, ctrl2: 0.9, osc2: 'triangle', osc2Range: -12, balance: -0.3,
    cutoff: 900, resonance: 0.1, filterEnvDepth: 1.5, filterA: 900, filterD: 2500, filterS: 0.7, filterR: 1800,
    ampA: 700, ampD: 1500, ampS: 0.85, ampR: 1900, lfo1Rate: 0.3, lfo1Filter: 0.4, fxLevel: 0.7,
  }),
  preset('Square bass', {
    osc1: 'square', ctrl1: 0.3, ctrl2: 0.3, osc2: 'saw', osc2Range: -12, balance: -0.2,
    cutoff: 260, resonance: 0.45, filterEnvDepth: 3.5, filterA: 1, filterD: 180, filterS: 0.15, filterR: 120,
    ampA: 1, ampD: 250, ampS: 0.7, ampR: 90, keyFollow: 0.3, lfo1Rate: 0.8,
    mono: true, legato: true, portamento: 40, fx: 'off',
  }),
  preset('Sync lead', {
    osc1: 'saw', osc2: 'saw', osc2Range: 7, sync: true, balance: 0.8,
    pitchEnvDepth: 0, lfo1Rate: 5.5, lfo1Fade: 400, lfo1Pitch: 0.15,
    cutoff: 3500, resonance: 0.2, filterEnvDepth: 1.2, mono: true, legato: true, portamento: 60,
    fx: 'distortion', fxLevel: 0.25, delayLevel: 0.25,
  }),
  preset('Ring bell', {
    osc1: 'triangle', osc2: 'triangle', osc2Range: 19, osc2Fine: 12, ring: true, balance: 0.35,
    cutoff: 5200, resonance: 0.05, filterEnvDepth: 0.5, keyFollow: 1,
    ampA: 1, ampD: 1400, ampS: 0, ampR: 1200, filterD: 1200, filterS: 0, delayLevel: 0.2, fxLevel: 0.25,
  }),
  preset('Feedback lead', {
    osc1: 'feedback', ctrl1: 0.15, ctrl2: 0.8, cutoff: 2600, resonance: 0.3, filterEnvDepth: 1,
    lfo1Rate: 5.2, lfo1Fade: 600, lfo1Pitch: 0.2, ampA: 20, ampR: 400,
    mono: true, legato: true, portamento: 80, fx: 'distortion', fxLevel: 0.2, delayLevel: 0.3,
  }),
  preset('Wind', {
    osc1: 'noise', ctrl1: 0.55, ctrl2: 0.6, filterType: 'bpf', filterSlope: 12, cutoff: 900, resonance: 0.6,
    filterEnvDepth: 0, lfo1Rate: 0.15, lfo1Filter: 1.2, keyFollow: 1,
    ampA: 1500, ampD: 1000, ampS: 0.8, ampR: 2500, fx: 'flanger', fxLevel: 0.5,
  }),
  preset('Cross-mod drone', {
    osc1: 'triangle', osc2: 'saw', osc2Range: -5, xmod: 0.35, balance: -0.6,
    cutoff: 700, resonance: 0.4, filterEnvDepth: 2, filterA: 2000, filterD: 4000, filterS: 0.5, filterR: 2500,
    ampA: 1200, ampS: 0.9, ampR: 3000, lfo1Rate: 0.12, lfo1Filter: 0.8, fx: 'flanger', fxLevel: 0.45,
  }),
];

// A preset by name, as a fresh patch (without the name).
export function presetPatch(name) {
  const found = PRESETS.find((p) => p.name === name);
  if (!found) throw new Error(`unknown preset "${name}"`);
  const { name: _name, ...patch } = found;
  return structuredClone(patch);
}
