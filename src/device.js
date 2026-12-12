// The synth as a tracker device, in the device interface of Hexline
// (https://github.com/MindContact/hexline, docs/devices.md, api 1): one
// instance per track, the instrument is a patch. A track plays one note per
// row, but notes ring out over each other in the synth's voices; Hxy on the
// note row adds two more notes for a chord.

import { Synth } from './synth.js';
import { defaultPatch, PRESETS } from './patch.js';

class OttomilaDevice {
  constructor(sampleRate) {
    this.synth = new Synth(sampleRate);
    this.pitch = 60;
    this.notes = [];
    this.justStarted = false;
  }

  configure() {}

  noteOn(instrument, pitch) {
    this.synth.setPatch(instrument);
    this.synth.bend = 0;
    // A mono patch glides from the note still held; a poly one releases it.
    if (!instrument.mono) for (const n of this.notes) this.synth.noteOff(n);
    this.synth.noteOn(pitch);
    if (instrument.mono) for (const n of this.notes) if (n !== pitch) this.synth.noteOff(n);
    this.notes = [pitch];
    this.pitch = pitch;
    this.justStarted = true;
  }

  noteOff() {
    for (const n of this.notes) this.synth.noteOff(n);
    this.notes = [];
  }

  command(letter, param) {
    if (letter !== 'H' || !this.justStarted || this.synth.patch.mono) return;
    for (const interval of [param >> 4, param & 15]) {
      if (!interval) continue;
      this.synth.noteOn(this.pitch + interval);
      this.notes.push(this.pitch + interval);
    }
  }

  // The pattern's slides, arpeggio and vibrato arrive as a fractional pitch.
  tick(pitch) {
    this.justStarted = false;
    this.synth.bend = pitch - this.pitch;
  }

  render(left, right, n) {
    this.synth.render(left, right, n);
  }
}

export default {
  api: 1,
  id: 'ottomila',
  name: 'Ottomila',
  tag: '8K',
  channels: 2,
  createInstrument() { return defaultPatch(); },
  presets() { return structuredClone(PRESETS); },
  commands: {
    H: { name: 'chord', describe: (p) => `chord: note +${p >> 4} +${p & 15} semitones` },
  },
  create(sampleRate) { return new OttomilaDevice(sampleRate); },
};
