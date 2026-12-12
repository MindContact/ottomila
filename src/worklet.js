// The AudioWorklet processor: a Player for songs and one live Synth to play
// from a keyboard, mixed to stereo.
//
// Registered as 'ottomila'. Messages it accepts on its port:
//   { type: 'songs', songs }            compiled songs by name (see song.js)
//   { type: 'play', name }              start a song from its first row
//   { type: 'stop' }                    { type: 'pause', paused }
//   { type: 'patch', patch }            the live synth's patch
//   { type: 'noteOn', note, velocity }  { type: 'noteOff', note }
//   { type: 'allNotesOff' }
//   { type: 'bend', semitones }         pitch bend of the live synth
//   { type: 'gain', music, live }       linear output gains
// and posts back { type: 'songEnd' } when a non-looping song finishes.
//
// Registration is guarded so the file can be imported outside a worklet.

import { Synth } from './synth.js';
import { Player } from './player.js';

if (typeof registerProcessor === 'function') {
  class OttomilaProcessor extends AudioWorkletProcessor {
    constructor() {
      super();
      this.player = new Player(sampleRate);
      this.live = new Synth(sampleRate);
      this.songs = {};
      this.musicGain = 0.8;
      this.liveGain = 0.8;
      this.bufL = new Float32Array(128);
      this.bufR = new Float32Array(128);
      this.player.onEnd = () => this.port.postMessage({ type: 'songEnd' });
      this.port.onmessage = (e) => this.onMessage(e.data);
    }

    onMessage(m) {
      switch (m.type) {
        case 'songs': this.songs = m.songs; break;
        case 'play': {
          const song = this.songs[m.name];
          if (song) this.player.play(song);
          break;
        }
        case 'stop': this.player.stop(); break;
        case 'pause': this.player.setPaused(m.paused); break;
        case 'patch': this.live.setPatch(m.patch); break;
        case 'noteOn': this.live.noteOn(m.note, m.velocity === undefined ? 1 : m.velocity); break;
        case 'noteOff': this.live.noteOff(m.note); break;
        case 'allNotesOff': this.live.allNotesOff(); break;
        case 'bend': this.live.bend = m.semitones; break;
        case 'gain':
          this.musicGain = m.music;
          this.liveGain = m.live;
          break;
        default: break;
      }
    }

    process(_inputs, outputs) {
      const left = outputs[0][0];
      const right = outputs[0][1] || left;
      const n = left.length;
      if (this.bufL.length < n) {
        this.bufL = new Float32Array(n);
        this.bufR = new Float32Array(n);
      }
      const bl = this.bufL;
      const br = this.bufR;
      bl.fill(0, 0, n);
      br.fill(0, 0, n);
      this.player.render(bl, br, n);
      this.live.render(left, right, n);
      for (let i = 0; i < n; i++) {
        const l = left[i] * this.liveGain + bl[i] * this.musicGain;
        right[i] = right[i] * this.liveGain + br[i] * this.musicGain;
        left[i] = l;
      }
      return true;
    }
  }

  registerProcessor('ottomila', OttomilaProcessor);
}
