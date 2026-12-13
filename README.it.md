# ottomila

*[English](README.md)*

Un sintetizzatore polifonico virtual analog in JavaScript puro, costruito
come il Roland JP-8000, il synth del 1996 la cui "super saw" è diventata il
suono della trance: due oscillatori per voce, sync, ring e cross modulation,
un filtro multimodo, tre inviluppi, due LFO, controllo di tono, chorus e
delay. Sopra il synth ci sono un player di brani e un formato di testo per
scriverli, con gli accordi.

Nessuna dipendenza, nessuna build: moduli ES che girano in un AudioWorklet
nel browser e in Node, dove si può provare e renderizzare offline.

Il nome: *ottomila*, come il numero nel nome dello strumento.

ottomila è un progetto indipendente, non affiliato a Roland Corporation né
approvato da essa; JP-8000 è un marchio del suo proprietario, citato qui solo
per dire su cosa è modellato il synth. È scritto a partire dal manuale d'uso
e dalle analisi pubbliche dello strumento, non dal suo firmware, e non carica
le patch dell'originale.

## Cosa fa

* **Oscillatore 1.** Super saw (sette dente di sega scordate, con le curve di
  detune e di mix dello strumento), triangle mod, rumore con il suo filtro,
  oscillatore a feedback, quadra con modulazione della larghezza d'impulso,
  dente di sega, triangolare. Due controlli il cui significato segue la forma
  d'onda.
* **Oscillatore 2.** Quadra a larghezza variabile, dente di sega,
  triangolare, rumore; estensione di ±24 semitoni e accordatura fine; hard
  sync sull'oscillatore 1, ring modulation, cross modulation
  dell'oscillatore 1.
* **Filtro e amplificatore.** Passa-basso, passa-banda, passa-alto a 12 o 24
  dB per ottava, risonanza, key follow, ognuno con il suo inviluppo ADSR; un
  inviluppo di pitch; LFO 1 per nota con fade-in, LFO 2 per tutto il synth.
* **Effetti.** Bassi e alti, poi chorus, flanger o distorsione, poi un
  delay.
* **Tastiera.** Fino a 16 voci, oppure mono con legato e portamento.
* **Player.** Brani fatti di parti, un synth e una patch per parte, accordi,
  accenti e legature; i brani girano in loop o suonano una volta.

## Per cominciare

Copia la cartella `src/` (o aggiungi il repository come submodule git) e
importala con un percorso relativo.

```js
import { createOttomilaNode, compileSong, presetPatch } from './ottomila/src/index.js';

const patches = { pluck: presetPatch('Trance pluck'), pad: presetPatch('Warm pad') };
const song = {
  bpm: 138, rows: 4,
  sections: [{ p: ['@pluck A4 E5 A5 E5 C5 E5 A5 E5', '@pad A3+C4+E4 . . . . . . .'] }],
  loop: 0,
};

// Dopo un gesto dell'utente: i browser tengono l'audio sospeso fino ad allora.
const ctx = new AudioContext();
const node = await createOttomilaNode(ctx);
node.connect(ctx.destination);
node.port.postMessage({ type: 'songs', songs: { theme: compileSong(song, patches) } });
node.port.postMessage({ type: 'play', name: 'theme' });
node.port.postMessage({ type: 'patch', patch: presetPatch('Super saw lead') });
node.port.postMessage({ type: 'noteOn', note: 69, velocity: 0.9 });
```

La pagina in `examples/` suona quattro brani di esempio (scritti per lei, in
`examples/demo.js`) e lascia suonare i preset dalla tastiera e muovere alcuni
parametri: `npm run demo`, poi apri `http://localhost:8145/examples/`.

## Il worklet

`createOttomilaNode(ctx)` carica `src/worklet.js` e restituisce un
`AudioWorkletNode` (registrato come `'ottomila'`, uscita stereo, nessun
ingresso), non collegato a niente. Contiene un player di brani e un synth da
suonare dal vivo. Gli si parla con `node.port.postMessage`:

| Messaggio | Effetto |
|---|---|
| `{ type: 'songs', songs }` | brani compilati, per nome |
| `{ type: 'play', name }` | avvia un brano dalla prima riga |
| `{ type: 'stop' }` | ferma il brano |
| `{ type: 'pause', paused }` | mette in pausa o riprende il brano |
| `{ type: 'patch', patch }` | la patch del synth dal vivo |
| `{ type: 'noteOn', note, velocity }` | preme un tasto del synth dal vivo (velocity 0–1) |
| `{ type: 'noteOff', note }` | lo rilascia |
| `{ type: 'allNotesOff' }` | rilascia tutti i tasti |
| `{ type: 'bend', semitones }` | pitch bend del synth dal vivo |
| `{ type: 'gain', music, live }` | guadagni lineari in uscita (0.8 ciascuno in partenza) |

Il nodo risponde con `{ type: 'songEnd' }` quando finisce un brano che non
gira in loop.

## Brani

Un brano è dati puri:

```js
{
  bpm: 138,
  rows: 4,                  // righe per battito: 4 = sedicesimi
  sections: [{ p: [parte1, parte2, ...] }, ...],
  loop: 0,                  // sezione a cui tornare; -1 suona una volta
}
```

Ogni parte è una stringa di token separati da spazi, uno per riga:

| Token | Significato |
|---|---|
| `C4`, `D#5` | nota (C4 = MIDI 60) con la patch corrente della parte |
| `C4+E4+G4` | accordo |
| `C4!` | accento: velocity piena |
| `C4~` | legatura: la nota parte prima che le vecchie siano rilasciate (un glide su una patch mono legato) |
| `.` | tieni |
| `-` | rilascia |
| `@nome` | cambia la patch della parte (non occupa una riga) |

`compileSong(song, patches, options)` lo trasforma nelle righe che il player
legge, e lancia un errore su token o patch sconosciuti. Opzioni:

* `defaults`: la patch con cui ogni parte comincia ogni sezione, per esempio
  `['lead', 'bass']`. Senza, una parte deve nominare la sua patch.
* `name`: usato nei messaggi di errore.

Le sezioni sono allungate fino alla parte più lunga con dei "tieni".

## Patch

Una patch è un oggetto semplice; `defaultPatch(fields)` ne dà una con tutto
impostato, `presetPatch(name)` una copia di un preset di fabbrica (`PRESETS`
li elenca).

| Campo | Significato |
|---|---|
| `osc1` | `supersaw`, `trimod`, `noise`, `feedback`, `square`, `saw`, `triangle` |
| `ctrl1`, `ctrl2` | 0–1, secondo la forma d'onda: detune e mix (super saw), larghezza d'impulso e sua modulazione da LFO 1 (quadra), offset e sua modulazione (triangle mod), cutoff e risonanza (rumore), armonica e quantità di feedback (feedback) |
| `osc2` | `square`, `saw`, `triangle`, `noise` |
| `osc2Range`, `osc2Fine` | semitoni (±24) e centesimi |
| `osc2Pw`, `osc2Pwm` | larghezza d'impulso dell'oscillatore 2 e sua modulazione da LFO 1 |
| `sync`, `ring` | l'oscillatore 1 fa ripartire l'oscillatore 2; l'oscillatore 2 è moltiplicato per l'oscillatore 1 |
| `xmod` | 0–1, l'oscillatore 2 modula la frequenza dell'oscillatore 1 |
| `balance` | −1 solo oscillatore 1, 0 entrambi, 1 solo oscillatore 2 |
| `pitchEnvDepth`, `pitchEnvA`, `pitchEnvD` | inviluppo di pitch: semitoni, attacco e decadimento in ms |
| `lfo1Wave`, `lfo1Rate`, `lfo1Fade` | `triangle`, `saw`, `square`, `sh`; Hz; fade-in in ms |
| `lfo1Pitch`, `lfo1Filter`, `lfo1Amp` | profondità di LFO 1: semitoni, ottave, 0–1 |
| `lfo2Rate`, `lfo2Pitch`, `lfo2Filter`, `lfo2Amp` | lo stesso per LFO 2 (una sinusoide) |
| `filterType`, `filterSlope` | `lpf`, `bpf`, `hpf`; 12 o 24 |
| `cutoff`, `resonance`, `keyFollow` | Hz su C4; 0–1; ottave di cutoff per ottava di tastiera |
| `filterEnvDepth`, `filterA`, `filterD`, `filterS`, `filterR` | ottave; ms, ms, 0–1, ms |
| `ampLevel`, `ampA`, `ampD`, `ampS`, `ampR` | 0–1; ms, ms, 0–1, ms |
| `pan` | −1 sinistra, 1 destra |
| `bass`, `treble` | dB |
| `fx`, `fxLevel` | `off`, `chorus`, `flanger`, `distortion`; 0–1 |
| `delayTime`, `delayFeedback`, `delayLevel` | ms; 0–0.95; 0–1 |
| `voices`, `mono`, `legato`, `portamento` | polifonia (1–16); una voce sola; niente riattacco mentre un tasto è tenuto; glide in ms |

## Usare il synth direttamente

Tutto ciò che sta sopra il synth è facoltativo. `Synth` riceve note e
renderizza blocchi stereo:

```js
import { Synth, presetPatch } from './ottomila/src/index.js';

const synth = new Synth(48000, presetPatch('Warm pad'));
synth.noteOn(57);                       // nota MIDI, velocity 0–1 (1 se manca)
synth.noteOn(64, 0.7);
const left = new Float32Array(128);
const right = new Float32Array(128);
synth.render(left, right, 128);         // in [-1, 1]
synth.noteOff(57);
```

Inoltre: `setPatch` (la patch è letta durante il render, quindi un campo
cambiato si sente subito), `allNotesOff`, `bend` (semitoni), `active`.
`Player` riceve una frequenza di campionamento e suona brani compilati con
`play`, `stop`, `setPaused` e `render`; in Node è così che si renderizza su
file (vedi `test/render.mjs`).

## Come device di un tracker

`src/device.js` esporta il synth nell'interfaccia dei device di
[Hexline](https://github.com/MindContact/hexline) (`docs/devices.md`, api 1):
lo strumento è una patch, una traccia suona una nota per riga e `Hxy`
aggiunge due note per un accordo.

```js
import ottomila from './ottomila/src/device.js';     // il synth, per il thread audio
import editor from './ottomila/src/editor.js';       // l'editor della patch, per la pagina
```

L'editor esporta `{ id, build(kit, instrument) }`: `build` restituisce i
controlli di una patch, fatti con il kit di controlli che l'host gli passa
(descritto in `docs/devices.md` di Hexline), quindi non porta stili né
framework. I due moduli insieme fanno della libreria un plugin per Hexline e
per qualsiasi host che parli la stessa interfaccia.

## Sviluppo

```bash
npm test        # node:test, nessuna dipendenza
npm run demo    # serve il repo su :8145, apri /examples/ (node tools/serve.mjs [porta])
```

Il server della demo manda `Cache-Control: no-store`: con un server statico
qualsiasi Chrome tiene in cache i moduli e il worklet, e un ricaricamento non
prende una modifica.

I test contengono l'impronta di una patch fissa renderizzata offline: se
cambia, è cambiata la sintesi. Va bene quando è voluto; l'impronta si
aggiorna nello stesso commit.

## Licenza

[MIT](LICENSE) © MindContact | Roberto Luttino
