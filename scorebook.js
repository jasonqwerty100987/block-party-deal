// Concert pitch, with note lengths in sixteenths. A bare note is a quarter;
// a dash is a rest. Unused time at the end of a bar is silence.
const semitones = {c:0, d:2, e:4, f:5, g:7, a:9, b:11};
function pitch(spelling) {
  const [, letter, accidental, octave] = /^([a-g])([b#]?)(\d)$/.exec(spelling);
  return 12 * (Number(octave) + 1) + semitones[letter] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
}

function phrase(line) {
  let offset = 0;
  const notes = [];
  for (const token of line.trim().split(/\s+/)) {
    const [spelling, length] = token.split('/');
    const duration = length ? Number(length) : 4;
    if (spelling !== '-') notes.push([offset, pitch(spelling), duration]);
    offset += duration;
  }
  return notes;
}

// The first pitch belongs to the bass. Inner voices stay close enough for
// the player to hear a line moving through successive harmonies.
const harmony = {
  'Ab69':      'ab2 eb3 bb3 c4 f4',
  'AbM9':      'ab2 g3 bb3 c4 eb4',
  'AbM7/G':    'g2 ab3 c4 eb4',
  'Ab/C':      'c3 ab3 bb3 eb4 f4',
  'Ab/Eb':     'eb2 ab3 bb3 c4 f4',
  'Abm6':      'ab2 f3 ab3 cb4 eb4',
  'Adim7':     'a2 gb3 a3 c4 eb4',
  'Am7b5':     'a2 g3 c4 eb4',
  'Bb6':       'bb2 f3 g3 bb3 d4',
  'BbM9':      'bb2 a3 c4 d4 f4',
  'Bb/F':      'f2 g3 bb3 d4 f4',
  'Bb13':      'bb2 ab3 c4 d4 g4',
  'Bb7b9':     'bb2 ab3 cb4 d4 f4',
  'Bb13sus':   'bb2 ab3 c4 eb4 g4',
  'Bbm9':      'bb2 ab3 c4 db4 f4',
  'Bdim7':     'b2 ab3 b3 d4 f4',
  'Cm9':       'c3 g3 bb3 d4 eb4',
  'Cm69':      'c3 g3 a3 d4 eb4',
  'Cm7/Bb':    'bb2 g3 c4 eb4',
  'Cm7/G':     'g2 bb3 c4 eb4',
  'Cm/G':      'g2 g3 c4 d4 eb4',
  'C9':        'c3 g3 bb3 d4 e4',
  'C7b9':      'c3 g3 bb3 db4 e4',
  'DbM9':      'db2 f3 ab3 c4 eb4',
  'Dbm6':      'db2 e3 ab3 bb3 e4',
  'D7':        'd2 a3 c4 d4 f#4',
  'D7/F#':     'f#2 a3 c4 d4',
  'D7b9':      'd2 a3 c4 eb4 f#4',
  'Dm7/F':     'f2 a3 c4 d4 f4',
  'Dm7/A':     'a2 f3 a3 c4 d4',
  'Dm7b5':     'd2 ab3 c4 d4 f4',
  'Eb69':      'eb2 g3 bb3 c4 f4',
  'EbM9':      'eb2 g3 bb3 d4 f4',
  'Eb/G':      'g2 bb3 d4 eb4 g4',
  'Eb/Bb':     'bb2 g3 bb3 eb4',
  'Eb7':       'eb2 g3 bb3 db4 f4',
  'Ebm9':      'eb2 gb3 bb3 db4 f4',
  'Edim7':     'e2 g3 bb3 db4 e4',
  'Fm9':       'f2 ab3 c4 eb4 g4',
  'Fm7/Eb':    'eb2 ab3 c4 f4',
  'Fm7/Ab':    'ab2 g3 c4 eb4 f4',
  'F9/A':      'a2 g3 c4 eb4 f4',
  'F7/A':      'a2 g3 c4 eb4 f4',
  'F7b9':      'f2 a3 c4 eb4 gb4',
  'F13':       'f2 a3 d4 eb4 g4',
  'F13sus':    'f2 bb3 d4 eb4 g4',
  'Gm9':       'g2 f3 a3 bb3 d4',
  'Gm6':       'g2 e3 a3 bb3 d4',
  'Gm/F':      'f2 g3 bb3 d4',
  'Gm/Bb':     'bb2 f3 g3 a3 d4',
  'Gm7/D':     'd2 f3 g3 bb3 d4',
  'G7/B':      'b2 f3 g3 b3 d4',
  'G7b13':     'g2 f3 b3 d4 eb4',
  'G7b9':      'g2 f3 ab3 b3 d4',
  'AbM7/C':    'c3 g3 ab3 c4 eb4',
};

const chords = Object.fromEntries(Object.entries(harmony).map(([symbol, spelling]) => {
  const [bass, ...voicing] = spelling.split(' ').map(pitch);
  return [symbol, {bass, voicing}];
}));

function piece(style, beats, sections) {
  const bars = sections.flatMap(section => section.trim().split('\n').map(row => {
    const [symbol, head, answer] = row.split('|').map(field => field.trim());
    const bar = {...chords[symbol], melody:phrase(head)};
    if (answer) bar.alternate = phrase(answer);
    return bar;
  }));
  return {style, beats, bars};
}

// A-flat bossa. The first phrase anticipates the downbeat, and answers
// itself a third lower. The middle eight follows a descending minor bass.
const bossa = piece('bossa', 4, [
  `
  Ab69   | -/2 c5/3 eb5/5 c5 bb4/2              | -/2 c5/2 eb5/3 f5/2 eb5/3 c5
  AbM7/G | ab4/6 -/2 bb4/3 c5/3                 | bb4/3 ab4/6 -/3 g4/2 ab4/2
  Fm9    | -/2 ab4/3 c5/5 g4 f4/2               | c5/6 -/2 eb5/3 c5/2 ab4/3
  Fm7/Eb | f4/7 -/5 eb4/2 f4/2                  | f4/8 -/3 ab4/2 bb4/3
  DbM9   | ab4/3 f5/5 eb5 c5/2 db5/2            | c5/3 db5/5 f5/3 eb5/3 db5/2
  Dbm6   | e5/6 db5/3 bb4/5                     | bb4/3 ab4/3 e4/6 -/2 ab4/2
  Ab/C   | c5/3 bb4/3 ab4/8                     | c5/5 eb5/3 c5/3 ab4/3
  Eb7    | -/6 g4/2 bb4/3 db5/3                 | -/4 g4/3 bb4/3 db5/2 eb5/2
  `, `
  Bbm9   | f5/6 eb5/2 db5/5 c5/2
  Eb7    | bb4/6 -/2 g4/3 bb4/2 db5/3
  Cm9    | d5/3 eb5/5 g5/4 eb5/3
  F7b9   | c5/5 a4/5 -/2 c5/2 eb5/2
  Bbm9   | db5/7 -/1 c5/3 bb4/3
  Dbm6   | ab4/3 bb4/3 db5/5 e5/3
  Ab69   | eb5/8 c5/5
  G7b13  | -/6 d5/2 b4/3 g4/3
  `, `
  Cm9    | g4/9 -/3 bb4/2 c5/2
  G7/B   | d5/6 b4/4 g4/4
  Cm7/Bb | eb5/7 d5/2 c5/5
  F9/A   | a4/6 -/2 c5/3 eb5/3
  AbM9   | g5/6 eb5/3 c5/5
  Am7b5  | c5/6 -/2 eb5/3 g5/3
  Bbm9   | f5/3 db5/5 c5 bb4/3
  Eb7    | g4/7 -/3 bb4/2 db5/2
  `, `
  Ab69   | c5/3 eb5/5 ab5/3 g5/2 eb5/3           | -/2 c5/3 eb5/3 ab5/4 f5/3
  Cm7/G  | g5/6 eb5/3 c5/5                      | g5/3 eb5/5 -/2 d5/2 c5/3
  Fm9    | -/2 ab4/3 c5/5 f5/3 eb5/2            | ab4/3 c5/3 eb5/6 g5/3
  Ebm9   | gb5/5 f5/3 db5/6                     | f5/5 gb5/3 bb5/2 gb5/2 db5/3
  DbM9   | f5/7 eb5/3 db5/4                     | ab5/6 f5/4 eb5/3 db5/2
  Dbm6   | e5/4 db5/3 bb4/7                     | e5/7 -/2 db5/2 bb4/3
  Ab/Eb  | c5/4 eb5/2 c5/3 bb4/5                | ab4/3 c5/3 eb5/4 bb4/3
  Ab69   | ab4/11                               | c5/4 ab4/9
  `
]);

// G-minor waltz. A descending three-note sigh gives way to a more open,
// rising B-flat phrase. The long notes leave the second and third beats free.
const waltz = piece('waltz', 3, [
  `
  Gm9    | d5/7 bb4/3 a4/2                      | -/2 d5/5 bb4/3 d5/2
  Gm/F   | g4/8 -/2 a4/2                        | g5/6 d5/4 bb4/2
  EbM9   | bb4/3 d5/3 g5/5                      | g4/5 bb4/3 eb5/4
  D7b9   | f#5/6 eb5/2 d5/3                     | d5/7 c5/3 a4/2
  Gm/Bb  | d5/6 g4/4 a4/2                       | bb4/2 d5/4 g5/5
  Cm9    | eb5/7 d5/3                           | eb5/6 c5/3 bb4/2
  Am7b5  | c5/3 a4/3 g4/5                       | a4/4 c5/6 eb5/2
  D7     | f#4/8 -/2 a4/2                       | d5/6 a4/4
  `, `
  BbM9   | bb4/2 d5/4 f5/6
  F7/A   | g5/3 f5/3 c5/6
  Gm9    | d5/2 g5/4 a5/5
  Dm7/F  | f5/8 -/2 d5/2
  EbM9   | g5/3 f5/3 eb5/5
  Edim7  | e5/6 db5/4 bb4/2
  F13sus | c5/8 d5/3
  F13    | a4/7 -/3 c5/2
  `, `
  Bb6    | d5/8 f5/4
  Dm7/A  | a5/6 f5/4 d5/2
  AbM9   | eb5/7 c5/3 bb4/2
  Eb/G   | g4/9
  Cm9    | -/2 g4/3 c5/5 d5/2
  Gm/Bb  | d5/6 bb4/3 a4/3
  Am7b5  | eb5/3 c5/3 a4/4 g4/2
  D7b9   | f#4/8 -/2 a4/2
  `, `
  Gm9    | d5/7 bb4/3 a4/2                      | bb4/3 d5/3 g5/6
  Bb/F   | f5/6 d5/3 bb4/3                      | f5/8 d5/3
  EbM9   | g5/6 f5/2 eb5/3                      | bb4/3 eb5/3 g5/5
  D7/F#  | d5/8 c5/3                            | a5/4 f#5/3 d5/5
  Gm9    | bb4/4 d5/3 g5/5                      | g5/7 d5/3 bb4/2
  Cm9    | eb5/7 c5/4                           | eb5/6 c5/3 g4/3
  D7b9   | a4/3 eb5/3 d5/3 f#4/3                | a4/4 c5/2 eb5/2 d5/2 f#4/2
  Gm6    | g4/10                                | g4/10
  `
]);

// E-flat swing. Short repeated calls and spaces for the band are followed
// by a longer legato line; the bridge moves up through B-flat and G minor.
const swing = piece('swing', 4, [
  `
  Eb69   | -/4 g4/2 g4/2 bb4/3 c5/3             | -/2 bb4/2 g4/2 g4/2 bb4/2 c5/4
  Cm9    | eb5/4 d5/2 c5/2 -/4 g4/2             | d5/2 eb5/4 c5/4 -/4 bb4/2
  Fm9    | ab4/2 ab4/2 c5/4 -/2 eb5/2 f5/2      | ab4/2 c5/2 ab4/2 c5/3 -/3 f5/3
  Bb13   | d5/5 bb4/2 -/5 f4/2                  | d5/3 f5/3 d5/3 bb4/4
  Eb/G   | g4/2 bb4/2 d5/2 eb5/5 -/3 g5/2       | g4/2 bb4/2 c5/2 d5/2 eb5/5
  C7b9   | e5/4 db5/2 bb4/2 -/4 g4/2            | e5/2 g5/3 e5/3 db5/2 bb4/4
  Fm9    | ab4/2 c5/2 eb5/2 g5/3 f5/3 c5/2      | c5/2 eb5/2 f5/3 ab5/3 g5/2 eb5/2
  Bb13   | d5/6 -/4 bb4/2 d5/2                  | d5/4 bb4/5 -/3 d5/2
  `, `
  Gm9    | d5/9 -/3 bb4/2 a4/2
  C9     | g4/4 bb4/2 d5/3 e5/5
  Fm9    | g5/8 f5/2 eb5/4
  Bb7b9  | d5/5 -/3 cb5/3 bb4/3
  EbM9   | bb4/4 d5/2 g5/6 f5/2
  Eb7    | db5/6 bb4/4 g4/4
  Ab69   | c5/8 eb5/4 f5/2
  Adim7  | gb5/2 eb5/2 c5/6 -/4 a4/2
  `, `
  Bb6    | bb4/2 d5/2 f5/3 g5/3 f5/4
  D7b9   | f#5/4 eb5/2 d5/2 a4/4 -/2 c5/2
  Gm9    | bb4/2 d5/2 g5/6 d5/2 bb4/2
  C9     | -/4 g4/2 bb4/2 e5/5
  Fm9    | c5/2 eb5/2 g5/4 -/2 f5/2 c5/3
  Abm6   | cb5/4 eb5/2 f5/3 eb5/3 cb5/2
  Eb/Bb  | bb4/4 g4/2 eb4/4 -/4 g4/2
  Bb13   | ab4/2 f4/2 d4/4 -/4 f4/2 ab4/2
  `, `
  Eb69   | -/4 g4/2 g4/2 bb4/3 c5/3             | -/2 g4/2 bb4/2 g4/2 c5/3 eb5/3
  Cm9    | eb5/4 g5/2 eb5/2 d5/4 c5/2           | g5/5 eb5/3 c5/2 bb4/4
  Fm9    | ab4/2 c5/2 f5/4 -/2 g5/2 ab5/2       | -/4 c5/2 eb5/2 g5/2 ab5/4
  Bb13   | g5/4 f5/3 d5/5                       | f5/2 d5/2 bb4/5 -/3 d5/2
  Gm9    | bb4/2 d5/2 g5/6 -/2 f5/2             | g5/4 d5/2 bb4/2 a4/4
  C7b9   | e5/3 db5/3 bb4/2 g4/5                | e5/2 g5/2 db5/4 bb4/2 g4/4
  Bb13sus| ab4/2 c5/2 eb5/3 c5/2 bb4/3 ab4/2    | c5/3 eb5/3 g5/4 f5/2 bb4/3
  Eb69   | g4/3 eb4/9                           | g4/3 bb4/3 eb5/7
  `
]);

// C-minor ballad. Two-bar breaths and suspensions give way to luminous
// E-flat harmony in the bridge; the final minor sixth softens the return.
const ballad = piece('ballad', 4, [
  `
  Cm9    | g4/4 c5/10                           | -/2 g4/4 d5/3 c5/6
  AbM7/C | bb4/6 ab4/3 g4/6                     | eb5/7 c5/3 g4/5
  Eb/G   | -/3 g4/3 bb4/8                       | -/4 bb4/3 d5/3 eb5/5
  Bdim7  | d5/8 f5/5                            | f5/5 d5/4 b4/6
  Cm9    | eb5/10 d5/3                          | g5/8 eb5/5
  Fm9    | c5/6 g4/4 ab4/5                      | c5/5 eb5/4 g5/5
  AbM9   | g4/8 c5/5                            | eb5/6 c5/4 bb4/4
  G7b13  | b4/9 -/3 g4/3                        | b4/4 d5/8
  `, `
  Cm7/Bb | eb5/8 c5/6
  F9/A   | g5/6 eb5/4 c5/4
  AbM9   | g5/11 f5/3
  Eb/G   | eb5/6 bb4/4 g4/4
  Fm9    | ab4/7 c5/5
  Dm7b5  | f5/6 d5/4 ab4/4
  G7b13  | b4/3 d5/3 eb5/6 d5/2
  Cm9    | c5/9 -/3 g4/3
  `, `
  EbM9   | bb4/3 eb5/5 g5/7
  Gm7/D  | a5/6 g5/4 d5/4
  Cm9    | eb5/11 -/2 g5/2
  AbM9   | c6/6 ab5/4 g5/4
  DbM9   | f5/9 eb5/4
  Fm7/Ab | c5/6 f5/4 g5/4
  Bb13sus| eb5/8 c5/6
  Bb13   | d5/7 bb4/5
  `, `
  Eb/G   | g4/4 eb5/9                           | bb4/4 g5/8
  AbM9   | c5/6 bb4/3 g4/5                      | g5/6 eb5/3 c5/5
  Fm9    | ab4/7 g4/3 f4/4                      | c5/8 ab4/3 g4/3
  Abm6   | cb5/6 ab4/7                          | eb5/6 cb5/4 ab4/4
  Cm/G   | g4/4 c5/9                            | g4/2 c5/5 d5/6
  Dm7b5  | f5/7 d5/3 ab4/5                      | ab4/4 d5/4 f5/6
  G7b9   | b4/5 d5/3 ab4/3 g4/3                 | d5/6 b4/3 ab4/3 g4/2
  Cm69   | c5/12                                | eb5/4 c5/9
  `
]);

export const pieces = [bossa, waltz, swing, ballad];
