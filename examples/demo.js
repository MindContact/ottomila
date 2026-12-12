// Example songs for the demo page, written for it.

import { presetPatch } from '../src/index.js';

export const PATCHES = {
  lead: presetPatch('Super saw lead'),
  pluck: presetPatch('Trance pluck'),
  pad: presetPatch('Warm pad'),
  bass: presetPatch('Square bass'),
  hoover: presetPatch('Hoover'),
  bell: presetPatch('Ring bell'),
};

export const SONGS = {
  uplift: {
    bpm: 138, rows: 4, loop: 0,
    sections: [
      { p: [
        '@pluck A4 E5 A5 E5 C5 E5 A5 E5 A4 E5 A5 E5 C5 E5 A5 E5 F4 C5 F5 C5 A4 C5 F5 C5 F4 C5 F5 C5 A4 C5 F5 C5',
        '@bass A1 . A2 A1 . A2 A1 . A1 . A2 A1 . A2 A1 . F1 . F2 F1 . F2 F1 . F1 . F2 F1 . F2 F1 .',
        '@pad A3+C4+E4 . . . . . . . . . . . . . . . F3+A3+C4 . . . . . . . . . . . . . . .',
      ] },
      { p: [
        '@pluck C5 G5 C6 G5 E5 G5 C6 G5 C5 G5 C6 G5 E5 G5 C6 G5 G4 D5 G5 D5 B4 D5 G5 D5 G4 D5 G5 D5 B4 D5 G5 D5',
        '@bass C2 . C3 C2 . C3 C2 . C2 . C3 C2 . C3 C2 . G1 . G2 G1 . G2 G1 . G1 . G2 G1 . G2 G1 .',
        '@pad C4+E4+G4 . . . . . . . . . . . . . . . G3+B3+D4 . . . . . . . . . . . . . . .',
      ] },
    ],
  },
  anthem: {
    bpm: 140, rows: 4, loop: 0,
    sections: [
      { p: [
        '@lead A4+C5+E5! . . A4+C5+E5 . . A4+C5+E5 . G4+B4+D5! . . G4+B4+D5 . . F4+A4+C5 . F4+A4+C5! . . F4+A4+C5 . . G4+B4+D5 . G4+B4+D5! . . . - . . .',
        '@bass A1 A1 A2 A1 A1 A2 A1 A1 G1 G1 G2 G1 G1 G2 G1 G1 F1 F1 F2 F1 F1 F2 F1 F1 G1 G1 G2 G1 G1 G2 G1 G1',
      ] },
    ],
  },
  rave: {
    bpm: 150, rows: 4, loop: 0,
    sections: [
      { p: [
        '@hoover C3 . . D#3~ . . F3~ . C3 . . G3~ . F3~ D#3~ . C3 . . D#3~ . . F3~ . G#3~ . G3~ . F3~ . D#3~ -',
        '@bass C1 . C2 . C1 . C2 . C1 . C2 . C1 . C2 . C1 . C2 . C1 . C2 . G#0 . G#1 . A#0 . A#1 .',
      ] },
    ],
  },
  bells: {
    bpm: 96, rows: 4, loop: -1,
    sections: [
      { p: [
        '@bell E5 . B4 . G5 . E5 . D5 . A4 . F#5 . D5 . C5 . G4 . E5 . C5 . B4 . . . . . . . - . . . . . . .',
        '@pad E3+G3+B3 . . . . . . . D3+F#3+A3 . . . . . . . C3+E3+G3 . . . . . . . B2+E3+G3 . . . . . . . - . . . . . . .',
      ] },
    ],
  },
};
