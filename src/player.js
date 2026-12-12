// The player: one Synth per part of a compiled song (see song.js), rows read
// at the song's tempo with sample accuracy, everything mixed to stereo.

import { Synth } from './synth.js';
import { HOLD, OFF } from './song.js';

export class Player {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.synths = [];
    this.held = [];
    this.song = null;
    this.paused = false;
    this.onEnd = null;
    this.bufL = new Float32Array(128);
    this.bufR = new Float32Array(128);
  }

  play(song) {
    this.stop();
    this.song = song;
    this.row = 0;
    this.countdown = 0;
    this.paused = false;
    this.rowLength = (this.sr * 60) / (song.bpm * song.rowsPerBeat);
    while (this.synths.length < song.parts.length) {
      this.synths.push(new Synth(this.sr));
      this.held.push([]);
    }
  }

  // The notes go into release; tails keep ringing while render is called.
  stop() {
    this.song = null;
    this.releaseAll();
  }

  setPaused(paused) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) this.releaseAll();
  }

  releaseAll() {
    this.synths.forEach((s, i) => {
      s.allNotesOff();
      this.held[i] = [];
    });
  }

  readRow() {
    const song = this.song;
    song.parts.forEach((rows, i) => {
      const cell = rows[this.row];
      const synth = this.synths[i];
      if (cell === HOLD) return;
      const old = this.held[i];
      if (cell === OFF) {
        for (const n of old) synth.noteOff(n);
        this.held[i] = [];
        return;
      }
      synth.setPatch(song.patches[cell.patch]);
      if (!cell.tie) for (const n of old) synth.noteOff(n);
      for (const n of cell.notes) synth.noteOn(n, cell.velocity);
      if (cell.tie) for (const n of old) if (!cell.notes.includes(n)) synth.noteOff(n);
      this.held[i] = cell.notes;
    });
    this.row++;
    if (this.row >= song.parts[0].length) {
      if (song.loopRow >= 0) {
        this.row = song.loopRow;
      } else {
        this.stop();
        if (this.onEnd) this.onEnd();
      }
    }
  }

  // Adds `n` stereo samples to the buffers (it does not clear them).
  render(left, right, n) {
    let done = 0;
    while (done < n) {
      let chunk = n - done;
      if (this.song && !this.paused) {
        if (this.countdown <= 0) {
          this.countdown += this.rowLength;
          this.readRow();
        }
        chunk = Math.min(chunk, Math.max(1, Math.ceil(this.countdown)));
        this.countdown -= chunk;
      }
      if (this.bufL.length < chunk) {
        this.bufL = new Float32Array(chunk);
        this.bufR = new Float32Array(chunk);
      }
      for (const synth of this.synths) {
        synth.render(this.bufL, this.bufR, chunk);
        for (let i = 0; i < chunk; i++) {
          left[done + i] += this.bufL[i];
          right[done + i] += this.bufR[i];
        }
      }
      done += chunk;
    }
  }
}
