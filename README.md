# ottomila

*[Italiano](README.it.md)*

A virtual analog polysynth in plain JavaScript, laid out like the Roland
JP-8000, the 1996 synthesizer whose "super saw" became the sound of trance:
two oscillators per voice, sync, ring and cross modulation, a multimode
filter, three envelopes, two LFOs, tone control, chorus and delay. On top of
the synth it has a song player and a text format for writing songs, with
chords.

No dependencies, no build: ES modules that run in an AudioWorklet in the
browser and in Node, where you can test and render offline.

The name: *ottomila* is "eight thousand" in Italian.

ottomila is an independent project, not affiliated with or endorsed by Roland
Corporation; JP-8000 is a trademark of its owner, named here only to say what
the synth is modelled on. It is written from the owner's manual and public
analyses of the instrument, not from its firmware, and it does not load the
original's patches.

## What it does

* **Oscillator 1.** Super saw (seven detuned saws with the instrument's
  detune and mix curves), triangle mod, noise with its own filter, feedback
  oscillator, square with pulse-width modulation, saw, triangle. Two controls
  whose meaning follows the waveform.
* **Oscillator 2.** Square with variable width, saw, triangle, noise; range
  of ±24 semitones and fine tune; hard sync to oscillator 1, ring modulation,
  cross modulation of oscillator 1.
* **Filter and amplifier.** Low-pass, band-pass, high-pass at 12 or 24 dB per
  octave, resonance, key follow, each with its ADSR envelope; a pitch
  envelope; LFO 1 per note with fade-in, LFO 2 for the whole synth.
* **Effects.** Bass and treble, then chorus, flanger or distortion, then a
  delay.
* **Keyboard.** Up to 16 voices, or mono with legato and portamento.
* **Player.** Songs of parts, one synth and one patch per part, chords,
  accents and ties; songs loop or play once.

## Quick start

Copy the `src/` folder (or add the repository as a git submodule) and import
it by relative path.

```js
import { createOttomilaNode, compileSong, presetPatch } from './ottomila/src/index.js';

const patches = { pluck: presetPatch('Trance pluck'), pad: presetPatch('Warm pad') };
const song = {
  bpm: 138, rows: 4,
  sections: [{ p: ['@pluck A4 E5 A5 E5 C5 E5 A5 E5', '@pad A3+C4+E4 . . . . . . .'] }],
  loop: 0,
};

// After a user gesture: browsers keep audio suspended until one.
const ctx = new AudioContext();
const node = await createOttomilaNode(ctx);
node.connect(ctx.destination);
node.port.postMessage({ type: 'songs', songs: { theme: compileSong(song, patches) } });
node.port.postMessage({ type: 'play', name: 'theme' });
node.port.postMessage({ type: 'patch', patch: presetPatch('Super saw lead') });
node.port.postMessage({ type: 'noteOn', note: 69, velocity: 0.9 });
```

The page in `examples/` plays four example songs (written for it, in
`examples/demo.js`) and lets you play the presets from the keyboard and move
a few parameters: `npm run demo`, then open
`http://localhost:8145/examples/`.

## The worklet

`createOttomilaNode(ctx)` loads `src/worklet.js` and returns an
`AudioWorkletNode` (registered as `'ottomila'`, stereo output, no inputs),
connected to nothing. It holds a song player and one live synth. You talk to
it with `node.port.postMessage`:

| Message | Effect |
|---|---|
| `{ type: 'songs', songs }` | compiled songs by name |
| `{ type: 'play', name }` | start a song from its first row |
| `{ type: 'stop' }` | stop the song |
| `{ type: 'pause', paused }` | pause or resume the song |
| `{ type: 'patch', patch }` | the live synth's patch |
| `{ type: 'noteOn', note, velocity }` | press a key of the live synth (velocity 0–1) |
| `{ type: 'noteOff', note }` | release it |
| `{ type: 'allNotesOff' }` | release every key |
| `{ type: 'bend', semitones }` | pitch bend of the live synth |
| `{ type: 'gain', music, live }` | linear output gains (default 0.8 each) |

The node posts back `{ type: 'songEnd' }` when a song that does not loop
finishes.

## Songs

A song is plain data:

```js
{
  bpm: 138,
  rows: 4,                  // rows per beat: 4 = sixteenth notes
  sections: [{ p: [part1, part2, ...] }, ...],
  loop: 0,                  // section to loop back to; -1 plays once
}
```

Each part is a string of whitespace-separated tokens, one per row:

| Token | Meaning |
|---|---|
| `C4`, `D#5` | note (C4 = MIDI 60) with the part's current patch |
| `C4+E4+G4` | chord |
| `C4!` | accent: full velocity |
| `C4~` | tie: the note starts before the old ones are released (a glide on a mono legato patch) |
| `.` | hold |
| `-` | release |
| `@name` | switch the part's patch (takes no row) |

`compileSong(song, patches, options)` turns it into the rows the player
reads, and throws on unknown tokens or patches. Options:

* `defaults`: the patch each part starts every section with, e.g.
  `['lead', 'bass']`. Without it, a part must name its patch.
* `name`: used in error messages.

Sections are padded to their longest part with holds.

## Patches

A patch is a plain object; `defaultPatch(fields)` gives one with everything
set, `presetPatch(name)` a copy of a factory preset (`PRESETS` lists them).

| Field | Meaning |
|---|---|
| `osc1` | `supersaw`, `trimod`, `noise`, `feedback`, `square`, `saw`, `triangle` |
| `ctrl1`, `ctrl2` | 0–1, by waveform: detune and mix (super saw), pulse width and its modulation by LFO 1 (square), offset and its modulation (triangle mod), cutoff and resonance (noise), harmonic and feedback amount (feedback) |
| `osc2` | `square`, `saw`, `triangle`, `noise` |
| `osc2Range`, `osc2Fine` | semitones (±24) and cents |
| `osc2Pw`, `osc2Pwm` | pulse width of oscillator 2 and its modulation by LFO 1 |
| `sync`, `ring` | oscillator 1 resets oscillator 2; oscillator 2 is multiplied by oscillator 1 |
| `xmod` | 0–1, oscillator 2 modulates the frequency of oscillator 1 |
| `balance` | −1 oscillator 1 only, 0 both, 1 oscillator 2 only |
| `pitchEnvDepth`, `pitchEnvA`, `pitchEnvD` | pitch envelope: semitones, attack and decay in ms |
| `lfo1Wave`, `lfo1Rate`, `lfo1Fade` | `triangle`, `saw`, `square`, `sh`; Hz; fade-in in ms |
| `lfo1Pitch`, `lfo1Filter`, `lfo1Amp` | LFO 1 depth: semitones, octaves, 0–1 |
| `lfo2Rate`, `lfo2Pitch`, `lfo2Filter`, `lfo2Amp` | the same for LFO 2 (a sine) |
| `filterType`, `filterSlope` | `lpf`, `bpf`, `hpf`; 12 or 24 |
| `cutoff`, `resonance`, `keyFollow` | Hz at C4; 0–1; octaves of cutoff per octave of keyboard |
| `filterEnvDepth`, `filterA`, `filterD`, `filterS`, `filterR` | octaves; ms, ms, 0–1, ms |
| `ampLevel`, `ampA`, `ampD`, `ampS`, `ampR` | 0–1; ms, ms, 0–1, ms |
| `pan` | −1 left, 1 right |
| `bass`, `treble` | dB |
| `fx`, `fxLevel` | `off`, `chorus`, `flanger`, `distortion`; 0–1 |
| `delayTime`, `delayFeedback`, `delayLevel` | ms; 0–0.95; 0–1 |
| `voices`, `mono`, `legato`, `portamento` | polyphony (1–16); one voice; no re-strike while a key is held; glide in ms |

## Using the synth directly

Everything above the synth is optional. `Synth` takes notes and renders
stereo blocks:

```js
import { Synth, presetPatch } from './ottomila/src/index.js';

const synth = new Synth(48000, presetPatch('Warm pad'));
synth.noteOn(57);                       // MIDI note, velocity 0–1 (default 1)
synth.noteOn(64, 0.7);
const left = new Float32Array(128);
const right = new Float32Array(128);
synth.render(left, right, 128);         // in [-1, 1]
synth.noteOff(57);
```

Also: `setPatch` (the patch is read while rendering, so changing a field is
heard at once), `allNotesOff`, `bend` (semitones), `active`. `Player` takes a
sample rate and plays compiled songs with `play`, `stop`, `setPaused` and
`render`; in Node that is how you render to a file (see `test/render.mjs`).

## As a tracker device

`src/device.js` exports the synth in the device interface of
[Hexline](https://github.com/MindContact/hexline) (`docs/devices.md`, api 1):
the instrument is a patch, a track plays one note per row and `Hxy` adds two
notes for a chord.

```js
import ottomila from './ottomila/src/device.js';     // the synth, for the audio thread
import editor from './ottomila/src/editor.js';       // the patch editor, for the page
```

The editor exports `{ id, build(kit, instrument) }`: `build` returns the
controls of a patch, made with the control kit the host passes (described in
Hexline's `docs/devices.md`), so it carries no styles and no framework. The
two modules together make the library a plugin for Hexline and for any host
that speaks the same interface.

## Development

```bash
npm test        # node:test, no dependencies
npm run demo    # serves the repo on :8145, open /examples/ (node tools/serve.mjs [port])
```

The demo server sends `Cache-Control: no-store`: with a default static
server Chrome keeps the modules and the worklet in cache, and a reload does
not pick up an edit.

The tests include a hash of a fixed patch rendered offline: if it changes,
the synthesis changed. That is fine when meant; update the hash in the same
commit.

## License

[MIT](LICENSE) © MindContact | Roberto Luttino
