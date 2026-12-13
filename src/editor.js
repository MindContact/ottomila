// Ottomila editor: the two oscillators, filter, amplifier, LFOs, effects
// and keyboard mode of the synth, for a host page.
// Built with the control kit the host passes (Hexline's docs/devices.md).

import { OSC1_WAVES, OSC2_WAVES, LFO_WAVES, FILTER_TYPES, EFFECTS } from './patch.js';

const ms = (v) => `${v} ms`;
const two = (v) => Number(v).toFixed(2);
const hz = (v) => `${Number(v).toFixed(1)} Hz`;
const st = (v) => `${Number(v).toFixed(1)} st`;
const oct = (v) => `${two(v)} oct`;
const db = (v) => `${v} dB`;
const options = (list, names = {}) => list.map((v) => [v, names[v] || v]);

const OSC1_NAMES = { supersaw: 'Super saw', trimod: 'Triangle mod', noise: 'Noise', feedback: 'Feedback', square: 'Square', saw: 'Saw', triangle: 'Triangle' };
const OSC2_NAMES = { square: 'Square', saw: 'Saw', triangle: 'Triangle', noise: 'Noise' };
const LFO_NAMES = { triangle: 'Triangle', saw: 'Saw', square: 'Square', sh: 'Sample & hold' };
const FILTER_NAMES = { lpf: 'Low-pass', bpf: 'Band-pass', hpf: 'High-pass' };
const FX_NAMES = { off: 'Off', chorus: 'Chorus', flanger: 'Flanger', distortion: 'Distortion' };
// What the two controls of oscillator 1 do, by waveform.
const CTRL = {
  supersaw: 'detune · mix', square: 'pulse width · PWM', trimod: 'offset · LFO 1 depth',
  noise: 'cutoff · resonance', feedback: 'harmonic · feedback', saw: 'unused', triangle: 'unused',
};

// One slider per envelope stage, for the fields `${prefix}A` … `${prefix}R`.
function adsr(kit, prefix) {
  return [
    kit.range('Attack', 1, 5000, 1, (i) => i[`${prefix}A`], (i, v) => { i[`${prefix}A`] = v; }, ms),
    kit.range('Decay', 1, 8000, 1, (i) => i[`${prefix}D`], (i, v) => { i[`${prefix}D`] = v; }, ms),
    kit.range('Sustain', 0, 1, 0.01, (i) => i[`${prefix}S`], (i, v) => { i[`${prefix}S`] = v; }, two),
    kit.range('Release', 1, 8000, 1, (i) => i[`${prefix}R`], (i, v) => { i[`${prefix}R`] = v; }, ms),
  ];
}

function build(kit, ins) {
  const wave1 = kit.select('Wave', options(OSC1_WAVES, OSC1_NAMES), (i) => i.osc1, (i, v) => { i.osc1 = v; });
  // The hint under the controls follows the waveform.
  wave1.addEventListener('change', () => kit.rebuild());
  return [
    kit.section('Oscillator 1',
      wave1,
      kit.range('Control 1', 0, 1, 0.01, (i) => i.ctrl1, (i, v) => { i.ctrl1 = v; }, two),
      kit.range('Control 2', 0, 1, 0.01, (i) => i.ctrl2, (i, v) => { i.ctrl2 = v; }, two),
      kit.el('p', { className: 'hint', textContent: `Controls: ${CTRL[ins.osc1] || ''}` })),
    kit.section('Oscillator 2',
      kit.select('Wave', options(OSC2_WAVES, OSC2_NAMES), (i) => i.osc2, (i, v) => { i.osc2 = v; }),
      kit.range('Range', -24, 24, 1, (i) => i.osc2Range, (i, v) => { i.osc2Range = v; }, (v) => `${v} st`),
      kit.range('Fine', -50, 50, 1, (i) => i.osc2Fine, (i, v) => { i.osc2Fine = v; }, (v) => `${v}¢`),
      kit.range('Pulse width', 0, 1, 0.01, (i) => i.osc2Pw, (i, v) => { i.osc2Pw = v; }, two),
      kit.range('PWM', 0, 1, 0.01, (i) => i.osc2Pwm, (i, v) => { i.osc2Pwm = v; }, two),
      kit.check('Sync', (i) => !!i.sync, (i, v) => { i.sync = v; }),
      kit.check('Ring', (i) => !!i.ring, (i, v) => { i.ring = v; })),
    kit.section('Mix and pitch',
      kit.range('Balance', -1, 1, 0.01, (i) => i.balance, (i, v) => { i.balance = v; }, two),
      kit.range('Cross mod', 0, 1, 0.01, (i) => i.xmod, (i, v) => { i.xmod = v; }, two),
      kit.range('Pitch env', -24, 24, 0.5, (i) => i.pitchEnvDepth, (i, v) => { i.pitchEnvDepth = v; }, st),
      kit.range('Env attack', 1, 2000, 1, (i) => i.pitchEnvA, (i, v) => { i.pitchEnvA = v; }, ms),
      kit.range('Env decay', 1, 4000, 1, (i) => i.pitchEnvD, (i, v) => { i.pitchEnvD = v; }, ms)),
    kit.section('Filter',
      kit.select('Type', options(FILTER_TYPES, FILTER_NAMES), (i) => i.filterType, (i, v) => { i.filterType = v; }),
      kit.select('Slope', [[12, '12 dB'], [24, '24 dB']], (i) => i.filterSlope, (i, v) => { i.filterSlope = Number(v); }),
      kit.range('Cutoff', 20, 16000, 1, (i) => i.cutoff, (i, v) => { i.cutoff = v; }, (v) => `${Math.round(v)} Hz`),
      kit.range('Resonance', 0, 1, 0.01, (i) => i.resonance, (i, v) => { i.resonance = v; }, two),
      kit.range('Key follow', -1, 1, 0.01, (i) => i.keyFollow, (i, v) => { i.keyFollow = v; }, two),
      kit.range('Env depth', -5, 5, 0.05, (i) => i.filterEnvDepth, (i, v) => { i.filterEnvDepth = v; }, oct),
      ...adsr(kit, 'filter')),
    kit.section('Amplifier',
      kit.range('Level', 0, 1, 0.01, (i) => i.ampLevel, (i, v) => { i.ampLevel = v; }, two),
      kit.range('Pan', -1, 1, 0.01, (i) => i.pan, (i, v) => { i.pan = v; }, two),
      ...adsr(kit, 'amp')),
    kit.section('LFO 1 (per note)',
      kit.select('Wave', options(LFO_WAVES, LFO_NAMES), (i) => i.lfo1Wave, (i, v) => { i.lfo1Wave = v; }),
      kit.range('Rate', 0.05, 20, 0.05, (i) => i.lfo1Rate, (i, v) => { i.lfo1Rate = v; }, hz),
      kit.range('Fade', 0, 3000, 10, (i) => i.lfo1Fade, (i, v) => { i.lfo1Fade = v; }, ms),
      kit.range('Pitch', 0, 12, 0.05, (i) => i.lfo1Pitch, (i, v) => { i.lfo1Pitch = v; }, st),
      kit.range('Filter', 0, 4, 0.05, (i) => i.lfo1Filter, (i, v) => { i.lfo1Filter = v; }, oct),
      kit.range('Amp', 0, 1, 0.01, (i) => i.lfo1Amp, (i, v) => { i.lfo1Amp = v; }, two)),
    kit.section('LFO 2 (whole synth)',
      kit.range('Rate', 0.05, 20, 0.05, (i) => i.lfo2Rate, (i, v) => { i.lfo2Rate = v; }, hz),
      kit.range('Pitch', 0, 12, 0.05, (i) => i.lfo2Pitch, (i, v) => { i.lfo2Pitch = v; }, st),
      kit.range('Filter', 0, 4, 0.05, (i) => i.lfo2Filter, (i, v) => { i.lfo2Filter = v; }, oct),
      kit.range('Amp', 0, 1, 0.01, (i) => i.lfo2Amp, (i, v) => { i.lfo2Amp = v; }, two)),
    kit.section('Tone and effects',
      kit.range('Bass', -12, 12, 1, (i) => i.bass, (i, v) => { i.bass = v; }, db),
      kit.range('Treble', -12, 12, 1, (i) => i.treble, (i, v) => { i.treble = v; }, db),
      kit.select('Effect', options(EFFECTS, FX_NAMES), (i) => i.fx, (i, v) => { i.fx = v; }),
      kit.range('Effect level', 0, 1, 0.01, (i) => i.fxLevel, (i, v) => { i.fxLevel = v; }, two),
      kit.range('Delay time', 1, 1500, 1, (i) => i.delayTime, (i, v) => { i.delayTime = v; }, ms),
      kit.range('Delay feedback', 0, 0.95, 0.01, (i) => i.delayFeedback, (i, v) => { i.delayFeedback = v; }, two),
      kit.range('Delay level', 0, 1, 0.01, (i) => i.delayLevel, (i, v) => { i.delayLevel = v; }, two)),
    kit.section('Keyboard',
      kit.range('Voices', 1, 16, 1, (i) => i.voices, (i, v) => { i.voices = v; }),
      kit.check('Mono', (i) => !!i.mono, (i, v) => { i.mono = v; }),
      kit.check('Legato', (i) => !!i.legato, (i, v) => { i.legato = v; }),
      kit.range('Portamento', 0, 1000, 1, (i) => i.portamento, (i, v) => { i.portamento = v; }, ms)),
    kit.el('p', { className: 'hint', textContent: 'Hxy on a note row plays a chord: the note, +x and +y semitones (H47 = major, H37 = minor). A mono patch glides between rows instead.' }),
  ];
}

export default { id: 'ottomila', build };
