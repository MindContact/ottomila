// Songs written as text, one string of rows per part, compiled to the rows
// Player reads. A part is one synth with its own patch, and it is
// polyphonic: a row can strike a chord.
//
// Row tokens (whitespace-separated, one per row; a row is 1/rows of a beat):
//   C4 D#5 ...    note (C4 = MIDI 60), played with the part's current patch
//   C4+E4+G4      chord
//   C4!           accent (full velocity)
//   C4~           tie: the new note starts before the old ones are released,
//                 which a mono legato patch plays as a glide
//   .             hold
//   -             release
//   @name         switch the part's patch (takes no row)
//
// A song: { bpm, rows, sections: [{ p: [part1, part2, ...] }], loop }, where
// `rows` is rows per beat (4 = sixteenth notes) and `loop` is the section to
// loop back to, or -1 to play once.

export const HOLD = -1;
export const OFF = -2;

const NOTE_RE = /^([A-G])(#?)(-?\d)$/;
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const VELOCITY = 0.75;

export function parseNote(text) {
  const m = NOTE_RE.exec(text);
  if (!m) return -1;
  return (Number(m[3]) + 1) * 12 + SEMITONE[m[1]] + (m[2] ? 1 : 0);
}

function parsePart(text, patches, patchIndex, songName) {
  const cells = [];
  let current = null;
  for (const tok of text.trim().split(/\s+/)) {
    if (tok === '') continue;
    if (tok === '.') { cells.push(HOLD); continue; }
    if (tok === '-') { cells.push(OFF); continue; }
    if (tok.startsWith('@')) {
      current = tok.slice(1);
      if (!(current in patches)) throw new Error(`${songName}: unknown patch ${tok}`);
      continue;
    }
    const m = /^(.*?)([!~]*)$/.exec(tok);
    const notes = m[1].split('+').map(parseNote);
    if (!notes.length || notes.some((n) => n < 0 || n > 127)) throw new Error(`${songName}: bad token "${tok}"`);
    if (!current) throw new Error(`${songName}: note ${tok} has no patch`);
    cells.push({
      patch: patchIndex(current),
      velocity: m[2].includes('!') ? 1 : VELOCITY,
      tie: m[2].includes('~'),
      notes,
    });
  }
  return cells;
}

// `patches` maps names to patches (see patch.js). Options: `defaults` names
// the patch each part starts every section with; `name` labels errors.
export function compileSong(song, patches, { defaults = [], name = 'song' } = {}) {
  const names = [];
  const patchIndex = (n) => {
    let i = names.indexOf(n);
    if (i < 0) { i = names.length; names.push(n); }
    return i;
  };
  const count = Math.max(...song.sections.map((s) => s.p.length));
  const parts = Array.from({ length: count }, () => []);
  let loopRow = -1;
  song.sections.forEach((section, si) => {
    if (si === song.loop) loopRow = parts[0].length;
    const parsed = parts.map((_, pi) => {
      const start = defaults[pi] ? `@${defaults[pi]} ` : '';
      return parsePart(start + (section.p[pi] || ''), patches, patchIndex, name);
    });
    const len = Math.max(...parsed.map((p) => p.length));
    parsed.forEach((p, pi) => {
      while (p.length < len) p.push(HOLD);
      parts[pi].push(...p);
    });
  });
  return {
    bpm: song.bpm,
    rowsPerBeat: song.rows || 4,
    parts,
    loopRow,
    patches: names.map((n) => patches[n]),
  };
}
