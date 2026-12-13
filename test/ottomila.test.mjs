import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  Synth, PRESETS, OSC1_WAVES, OSC2_WAVES, FILTER_TYPES, EFFECTS,
  defaultPatch, presetPatch, superSawDetune, superSawMix, compileSong, HOLD, OFF,
} from '../src/index.js';
import device from '../src/device.js';
import { RATE, renderNotes, renderSong, energy, frequency } from './render.mjs';

const plain = (fields) => defaultPatch({
  fx: 'off', delayLevel: 0, filterEnvDepth: 0, cutoff: 18000, keyFollow: 0, resonance: 0, ...fields,
});

test('super saw curves: detune rises from 0 to 1, mix trades centre for sides', () => {
  assert.ok(Math.abs(superSawDetune(0)) < 0.01);
  assert.ok(Math.abs(superSawDetune(1) - 1) < 0.01);
  for (let x = 0.05; x <= 1; x += 0.05) assert.ok(superSawDetune(x) > superSawDetune(x - 0.05), `at ${x}`);
  assert.ok(superSawMix(0).side < 0.1 && superSawMix(0).centre > 0.9);
  assert.ok(superSawMix(1).side > superSawMix(0.5).side && superSawMix(1).centre < superSawMix(0).centre);
});

test('the plain waveforms play the note asked', () => {
  for (const osc1 of ['saw', 'square', 'triangle']) {
    const { left } = renderNotes(plain({ osc1 }), [69], 1, 1);
    const f = frequency(left.subarray(RATE / 4));
    assert.ok(Math.abs(f - 440) < 4, `${osc1}: ${f} Hz`);
  }
});

test('super saw detune beats: more detune, more movement in the level', () => {
  const wobble = (ctrl1) => {
    const { left } = renderNotes(plain({ osc1: 'supersaw', ctrl1, ctrl2: 1 }), [57], 2, 2);
    const levels = [];
    for (let i = RATE / 2; i + 2400 <= left.length; i += 2400) levels.push(energy(left, i, i + 2400));
    return Math.max(...levels) / Math.min(...levels);
  };
  assert.ok(wobble(0.6) > wobble(0) * 1.2, `${wobble(0)} -> ${wobble(0.6)}`);
});

test('every oscillator, filter and effect setting renders finite sound', () => {
  const cases = [];
  for (const osc1 of OSC1_WAVES) cases.push({ osc1, ctrl1: 0.6, ctrl2: 0.6 });
  for (const osc2 of OSC2_WAVES) cases.push({ osc2, balance: 0.5, sync: true, ring: true, xmod: 0.5, osc2Range: 7 });
  for (const filterType of FILTER_TYPES) for (const filterSlope of [12, 24]) cases.push({ filterType, filterSlope, resonance: 1, cutoff: 800 });
  for (const fx of EFFECTS) cases.push({ fx, fxLevel: 1, delayLevel: 0.5, bass: 12, treble: -12 });
  for (const fields of cases) {
    const { left, right } = renderNotes(defaultPatch(fields), [45, 64], 0.4, 0.6);
    let sum = 0;
    for (let i = 0; i < left.length; i++) {
      assert.ok(Number.isFinite(left[i]) && Number.isFinite(right[i]), JSON.stringify(fields));
      assert.ok(Math.abs(left[i]) <= 1 && Math.abs(right[i]) <= 1);
      sum += Math.abs(left[i]);
    }
    assert.ok(sum > 1, `${JSON.stringify(fields)} sounds`);
  }
});

test('the low-pass removes highs, the high-pass removes the fundamental', () => {
  const open = energy(renderNotes(plain({ osc1: 'saw' }), [45], 1, 1).left);
  const closed = energy(renderNotes(plain({ osc1: 'saw', cutoff: 150 }), [45], 1, 1).left);
  assert.ok(closed < open * 0.6, `${closed} < ${open}`);
  const high = renderNotes(plain({ osc1: 'triangle', filterType: 'hpf', cutoff: 4000 }), [45], 1, 1).left;
  assert.ok(energy(high) < energy(renderNotes(plain({ osc1: 'triangle' }), [45], 1, 1).left) * 0.05);
});

test('poly plays chords, mono plays the last key and returns to the one held', () => {
  const synth = new Synth(RATE, plain({ osc1: 'saw' }));
  for (const n of [60, 64, 67]) synth.noteOn(n);
  assert.equal(synth.voices.filter((v) => v.active).length, 3);

  const mono = new Synth(RATE, plain({ osc1: 'saw', mono: true, legato: true }));
  mono.noteOn(57);
  mono.noteOn(69);
  assert.equal(mono.voices.filter((v) => v.active).length, 1);
  assert.equal(mono.voices[0].note, 69);
  mono.noteOff(69);
  assert.equal(mono.voices[0].note, 57);
  assert.equal(mono.voices[0].held, true);
  mono.noteOff(57);
  assert.equal(mono.voices[0].held, false);
});

test('portamento glides from the last note', () => {
  const synth = new Synth(RATE, plain({ osc1: 'saw', mono: true, legato: true, portamento: 200 }));
  const l = new Float32Array(128);
  const r = new Float32Array(128);
  synth.noteOn(57);
  for (let i = 0; i < 200; i++) synth.render(l, r, 128);
  synth.noteOn(69);
  synth.render(l, r, 128);
  assert.ok(synth.voices[0].pitch < 60, 'still near the old note');
  for (let i = 0; i < 200; i++) synth.render(l, r, 128);
  assert.ok(Math.abs(synth.voices[0].pitch - 69) < 0.01, 'arrives');
});

test('every preset sounds, stays in range and fades after the release', () => {
  for (const p of PRESETS) {
    const { left } = renderNotes(presetPatch(p.name), [57], 1, 12);
    const held = energy(left, 0, RATE);
    assert.ok(held > 1e-5, `${p.name} sounds`);
    assert.ok(energy(left, left.length - RATE / 2) < held * 1e-4, `${p.name} fades`);
  }
});

test('compileSong: rows, chords, accents, ties, padding, loop', () => {
  const patches = { lead: presetPatch('Super saw lead'), pad: presetPatch('Warm pad') };
  const song = compileSong({
    bpm: 120, rows: 4,
    sections: [
      { p: ['@lead C4 . E4! -', '@pad C3+E3+G3'] },
      { p: ['@lead G4~ .'] },
    ],
    loop: 1,
  }, patches);
  assert.equal(song.parts.length, 2);
  assert.equal(song.parts[0].length, 6);
  assert.equal(song.loopRow, 4);
  assert.deepEqual(song.parts[0][0], { patch: 0, velocity: 0.75, tie: false, notes: [60] });
  assert.equal(song.parts[0][1], HOLD);
  assert.equal(song.parts[0][2].velocity, 1);
  assert.equal(song.parts[0][3], OFF);
  assert.equal(song.parts[0][4].tie, true);
  assert.deepEqual(song.parts[1][0].notes, [48, 52, 55]);
  assert.equal(song.parts[1][5], HOLD);
  assert.throws(() => compileSong({ bpm: 120, sections: [{ p: ['@nope C4'] }], loop: -1 }, patches), /unknown patch/);
  assert.throws(() => compileSong({ bpm: 120, sections: [{ p: ['@lead H4'] }], loop: -1 }, patches), /bad token/);
  assert.throws(() => compileSong({ bpm: 120, sections: [{ p: ['C4'] }], loop: -1 }, patches), /no patch/);
});

test('the player plays a song once and says when it ends', () => {
  const patches = { lead: plain({ osc1: 'saw', ampR: 50 }) };
  const song = compileSong({ bpm: 120, rows: 4, sections: [{ p: ['@lead A4 . . . - . . .'] }], loop: -1 }, patches);
  const { left, ended } = renderSong(song, 2);
  assert.equal(ended, true);
  assert.ok(Math.abs(frequency(left.subarray(2400, 21600)) - 440) < 6);
  assert.ok(energy(left, RATE * 1.5) < 1e-6, 'silent after the release');
});

test('the device follows the tracker contract', () => {
  assert.equal(device.api, 1);
  assert.equal(device.channels, 2);
  assert.ok(device.tag.length <= 3);
  const ins = device.createInstrument();
  assert.deepEqual(JSON.parse(JSON.stringify(ins)), ins);
  assert.equal(typeof device.commands.H.describe(0x47), 'string');
  const d = device.create(RATE);
  const l = new Float32Array(960);
  const r = new Float32Array(960);
  d.configure({});
  d.noteOn(plain({ osc1: 'saw' }), 57);
  d.command('H', 0x47);
  assert.equal(d.synth.voices.filter((v) => v.active).length, 3);
  d.tick(57);
  d.command('H', 0x47);
  assert.equal(d.synth.voices.filter((v) => v.active).length, 3, 'H only on the note row');
  // A slide in the pattern bends the pitch.
  d.noteOff();
  d.noteOn(plain({ osc1: 'saw' }), 57);
  for (let t = 0; t < 20; t++) { d.tick(69); d.render(l, r, 960); }
  assert.ok(Math.abs(frequency(l) - 440) < 30, `${frequency(l)} Hz`);
  d.noteOff();
  for (let t = 0; t < 200; t++) { d.tick(69); d.render(l, r, 960); }
  assert.ok(energy(l) < 1e-8, 'silent after the release');
});

test('the editor is the device\'s, and builds with the kit it is given', async () => {
  const editor = (await import('../src/editor.js')).default;
  assert.equal(editor.id, device.id);
  assert.equal(typeof editor.build, 'function');
});

test('the demo songs compile', async () => {
  const { PATCHES, SONGS } = await import('../examples/demo.js');
  for (const [name, song] of Object.entries(SONGS)) {
    const compiled = compileSong(song, PATCHES, { name });
    assert.ok(compiled.parts[0].length > 0, name);
  }
});

// Changes only when the synthesis changes on purpose: update it in the same
// commit and say so in the message.
test('a ringing note survives a change of oscillator 1', () => {
  for (const to of OSC1_WAVES) {
    const synth = new Synth(RATE);
    const l = new Float32Array(4096);
    const r = new Float32Array(4096);
    synth.setPatch(defaultPatch({ osc1: 'triangle', ampR: 2000 }));
    synth.noteOn(72);
    synth.render(l, r, 1000);
    synth.noteOff(72);
    synth.setPatch(defaultPatch({ osc1: to }));
    synth.noteOn(60);
    synth.render(l, r, 4096);
    assert.ok(l.every(Number.isFinite) && r.every(Number.isFinite), `triangle to ${to}`);
  }
});

test('golden hash of a fixed render', () => {
  const { left, right } = renderNotes(presetPatch('Trance pluck'), [57, 64, 69], 0.5, 1);
  const pcm = new Int16Array(left.length * 2);
  for (let i = 0; i < left.length; i++) {
    pcm[i * 2] = Math.round(left[i] * 32767);
    pcm[i * 2 + 1] = Math.round(right[i] * 32767);
  }
  const hash = createHash('sha256').update(Buffer.from(pcm.buffer)).digest('hex');
  assert.equal(hash, '4ae9216ef948f05be965ff527d3d6586b98acc85da549383a29cfca2c6592078');
});
