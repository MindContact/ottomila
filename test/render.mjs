// Offline rendering shared by the tests: a synth or a player into two
// Float32Arrays, in blocks like the worklet's.

import { Synth, Player } from '../src/index.js';

export const RATE = 48000;
const BLOCK = 128;

function blocks(seconds, fill) {
  const n = Math.floor(seconds * RATE);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (let i = 0; i < n; i += BLOCK) {
    const len = Math.min(BLOCK, n - i);
    fill(left.subarray(i, i + len), right.subarray(i, i + len), len, i);
  }
  return { left, right };
}

// Plays `notes` for `held` seconds, then releases and renders the rest.
export function renderNotes(patch, notes, held, seconds) {
  const synth = new Synth(RATE, patch);
  for (const n of notes) synth.noteOn(n);
  let released = false;
  return blocks(seconds, (l, r, len, i) => {
    if (!released && i >= held * RATE) {
      released = true;
      synth.allNotesOff();
    }
    synth.render(l, r, len);
  });
}

export function renderSong(song, seconds) {
  const player = new Player(RATE);
  let ended = false;
  player.onEnd = () => { ended = true; };
  player.play(song);
  const out = blocks(seconds, (l, r, len) => player.render(l, r, len));
  return { ...out, ended };
}

export function energy(a, from = 0, to = a.length) {
  let e = 0;
  for (let i = from; i < to; i++) e += a[i] * a[i];
  return e / Math.max(1, to - from);
}

// Rising zero crossings per second.
export function frequency(buf) {
  let n = 0;
  for (let i = 1; i < buf.length; i++) if (buf[i - 1] <= 0 && buf[i] > 0) n++;
  return n / (buf.length / RATE);
}
