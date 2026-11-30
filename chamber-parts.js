// Each row is a bar. Left of the first barline is the bowed inner voice;
// right is the answering desk. Two optional columns fit the returning head.
// 6:ab3/9 enters on sixteenth 6 and holds for nine. A little > leans into a
// phrase; ~ lifts away. Durations can cross the barline under the next entrance.
const pitchClass={c:0,d:2,e:4,f:5,g:7,a:9,b:11};
function voice(text,level){
  if(!text||text==='-')return [];
  return text.split(/\s+/).map(token=>{
    const [,at,letter,accidental,octave,length,mark]=/^(\d+):([a-g])([b#]?)(\d)\/(\d+)([>~]?)$/.exec(token);
    const pitch=(Number(octave)+1)*12+pitchClass[letter]+(accidental==='b'?-1:accidental==='#'?1:0);
    return [Number(at),pitch,Number(length),level+(mark==='>'?.07:mark==='~'?-.08:0)];
  });
}
function parts(sections){
  return sections.flatMap(section=>section.trim().split('\n').map(line=>{
    const [cello,answer,otherCello,otherAnswer]=line.split('|').map(s=>s.trim());
    const head={cello:voice(cello,.69),answer:voice(answer,.65)};
    return [head,{
      cello:otherCello===undefined?head.cello:voice(otherCello,.69),
      answer:otherAnswer===undefined?head.answer:voice(otherAnswer,.65)
    }];
  }));
}

const book={
  // A-flat. The lower line eases from C to B-flat to A-flat, while the
  // answer first shows up as a breath between the guitar's anticipations.
  bossa:parts([`
  5:c4/7> 13:bb3/5~        | -
  3:ab3/7 12:g3/3~         | 5:eb4/2 7:g4/2~                        | 3:ab3/12~ | 9:eb4/2 11:g4/2~
  5:f3/7 13:ab3/3           | -
  1:c4/10~                  | 7:ab4/2> 9:g4/2 11:eb4/2~              | 1:c4/10~ | 8:g4/2 10:eb4/3~
  -                         | -
  3:db4/4 8:e3/5 14:f3/4   | 12:ab4/3~                              | 3:db4/4 8:e3/6~ | 12:f4/3~
  3:ab3/6 10:bb3/3 13:c4/4 | -
  4:g3/10~                  | 0:bb4/2 2:ab4/2 4:g4/2~                | 3:g3/11~ | 0:bb4/2 2:g4/2~
  `,`
  2:db4/9 12:c4/4~         | -
  1:bb3/7~                  | 5:eb4/2 7:g4/2~
  -                         | -
  2:a3/9 12:c4/3           | 9:g4/2 11:gb4/2~
  1:db4/4 5:c4/4 11:bb3/7 | -
  6:ab3/7~                  | 11:f4/3 14:e4/3
  4:eb3/7 12:f3/6~         | 6:ab4/3 10:g4/3 14:f4/2~
  5:g3/8~                   | 0:d4/2 2:f4/3~
  `,`
  2:eb3/7 10:g3/3 13:bb3/6 | 8:d4/2 10:eb4/3~
  5:b3/9~                   | -
  1:c4/8 11:bb3/8          | 5:g4/2 7:f4/2~
  5:a3/7~                   | 6:eb4/2 8:g4/2~
  -                         | -
  2:c4/7 10:eb4/6~         | 5:g4/2 7:eb4/2~
  2:db4/4 7:c4/4 13:bb3/4  | -
  2:g3/12~                  | 6:db4/2 8:f4/2 10:eb4/3~
  `,`
  4:c4/6 12:bb3/7~         | -
  5:bb3/4 11:g3/6~         | 12:eb4/2 14:g4/2                      | 5:bb3/4 11:g3/6~ | 8:eb4/2 10:g4/2~
  4:ab3/9 14:c4/3          | -
  4:db4/6 11:bb3/5~        | 12:gb4/3~                             | 4:db4/9~ | -
  2:ab3/9~                  | 9:f4/2 11:ab4/3~
  -                         | -
  4:bb3/4 9:c4/5~          | 12:f4/2 14:eb4/3~                     | 4:bb3/4 9:c4/5~ | -
  3:ab3/11~                 | 7:c4/3 11:eb4/4~
  `]),
  // G-minor waltz. A rising tenor third pulls against the falling head.
  // The relative-major paragraph opens the voices out and gives the wind
  // the pickup into the bridge. At the end the cello takes the cadence.
  waltz:parts([`
  3:g3/5 9:bb3/5           | -
  3:d4/6~                   | 7:bb4/2 9:d5/2~                       | 3:d4/7~ | -
  1:eb4/5 7:d4/5           | -
  2:c4/7 10:a3/3~          | 4:a4/2 6:g4/2~                        | 2:c4/8~ | -
  -                         | -
  3:c4/6 10:g3/3           | 8:g4/2 10:bb4/3~                      | 3:c4/6 10:g3/3 | 8:g4/2 10:eb4/2~
  3:a3/4 8:c4/5            | -
  3:a3/7~                   | 7:d4/2 9:f#4/2~                       | 2:a3/7~ | 8:f#4/2 10:a4/2~
  `,`
  3:f3/6 10:a3/4           | -
  3:c4/8>                   | -
  2:bb3/5 8:d4/7~          | 8:g4/3~
  4:a3/6~                   | 7:f4/2 9:a4/3~
  2:g3/4 7:bb3/5           | -
  -                         | 6:g4/3~
  1:c4/5 7:bb3/6           | 8:eb4/3
  2:a3/7~                   | 4:g4/2 6:f4/2 8:d4/3~
  `,`
  2:f3/7 10:g3/3           | 5:bb4/2 7:a4/2~
  -                         | -
  3:eb4/8                   | -
  2:d4/5 8:bb3/5~          | 7:f4/2 9:g4/3~
  1:g3/4 6:bb3/4 10:c4/5  | -
  5:d4/6~                   | 3:f4/2 5:g4/2~
  2:c4/5 8:a3/6            | -
  3:a3/7~                   | 6:eb4/2 8:d4/3~
  `,`
  2:g3/6 9:bb3/6           | -
  4:d4/6~                   | 9:f4/3~                               | 4:d4/6~ | 6:a4/2 9:f4/2~
  2:eb4/6 9:bb3/4          | -
  2:a3/9                    | 7:f#4/2 9:a4/2~                       | 2:a3/9 | -
  2:bb3/5 8:d4/6           | -
  3:eb4/5 9:c4/4           | 8:g4/2 10:bb4/2~                      | 3:eb4/5 9:c4/4 | 4:g4/2~
  2:c4/4 7:a3/5            | -
  1:bb3/6 8:g3/4~          | 7:d4/4~
  `]),
  // E-flat. The bowed notes are floating tenths against the walking bass.
  // The answers are compact pickups rather than doubled repeated lead notes.
  swing:parts([`
  2:g3/5 10:bb3/6          | 0:eb4/2 2:f4/2~
  3:c4/9~                   | 8:g4/2 10:bb4/2~                       | 3:c4/9~ | 10:g4/2 12:bb4/2~
  5:ab3/7 14:c4/4          | -
  4:d4/8~                   | 7:ab4/2 9:g4/2 11:f4/2~               | 4:d4/8~ | 11:g4/2 13:f4/2~
  3:bb3/6 11:g3/5          | -
  1:e3/6 10:g3/5           | 8:db5/2 10:bb4/2~                      | 1:e3/6 10:g3/5 | -
  -                         | -
  3:d4/10~                  | 6:f4/2 8:ab4/2~                       | 3:d4/10~ | 9:g4/2~
  `,`
  2:bb3/9 12:d4/5          | 8:f4/2 10:g4/2~
  3:e4/8 12:c4/3~          | -
  1:c4/7 9:ab3/7           | 5:eb4/2 7:c4/3~
  3:f3/7 11:ab3/7          | 5:f4/2 7:ab4/2~
  4:g3/6 12:bb3/5          | -
  -                         | 7:g4/3 11:bb4/2~
  1:c4/6 8:bb3/3 12:ab3/4 | -
  1:gb3/10~                 | 10:c4/2 12:eb4/2~
  `,`
  3:d4/7 11:bb3/6          | -
  3:a3/8~                   | 11:f#4/2 13:a4/2~
  1:g3/6 8:bb3/5           | -
  3:e3/6 11:g3/7           | 0:c5/2 2:bb4/2~
  4:ab3/8 13:c4/4          | 8:eb4/2 10:c4/2~
  -                         | -
  4:bb3/6 11:g3/4          | 10:bb4/2 12:g4/2~
  1:ab3/6 8:f3/7~          | 8:d5/2 10:bb4/2~
  `,`
  2:g3/7 11:bb3/6          | 0:eb4/2 2:f4/2~                       | 2:g3/7 11:bb3/6 | -
  3:c4/9~                   | -
  2:ab3/7 10:c4/6          | 8:eb4/2 10:c4/2~                      | 2:ab3/7 10:c4/6 | 0:eb4/2 2:c4/2~
  3:d4/6 10:f4/5           | 12:bb4/3~                             | 3:d4/6 10:f4/5 | 9:g4/2 11:f4/2~
  2:d4/8 12:bb3/5          | -
  3:bb3/7 12:e3/5~         | 12:e4/2 14:bb4/2~
  3:f3/5 9:ab3/7           | -
  1:g3/5 7:f3/3 11:eb3/5~ | 11:bb4/2 13:g4/3~
  `]),
  // C-minor ballad. The cello's longer suspensions pass under the melody's
  // held notes. In the E-flat middle eight it becomes a second singing line.
  ballad:parts([`
  3:eb3/11>                 | -
  2:g3/7 10:ab3/6          | 4:eb4/3 11:c4/3~
  2:bb3/8 12:d4/6          | -
  3:f3/7 11:ab3/5~         | 6:b4/3 12:ab4/3~                      | 3:f3/7 11:ab3/5~ | 5:ab4/3 12:d4/3~
  2:g3/7 10:bb3/8          | 8:g4/4~
  -                         | -
  2:eb4/6 9:c4/8           | 8:ab4/3 13:eb4/3~
  3:b3/11~                  | 7:f4/3 11:d4/3~                       | 3:b3/11~ | 9:f4/3 13:d4/2~
  `,`
  2:bb3/7 11:g3/7          | -
  4:a3/6 11:c4/5           | 3:eb4/3 9:g4/4~
  -                         | -
  2:d4/7 10:bb3/7          | 9:eb4/3 14:f4/2~
  2:ab3/5 8:c4/8           | -
  1:d4/5 7:c4/4 12:ab3/5  | 8:f4/4~
  2:g3/6 10:b3/6           | -
  3:c4/11~                  | 8:eb4/2 10:g4/3~
  `,`
  2:g3/5 8:bb3/4 13:d4/5  | -
  4:f4/7 12:d4/5           | 7:bb4/3~
  2:eb4/7 11:g3/6          | 9:g4/3 13:bb4/2~
  -                         | -
  3:db4/6 10:f3/6          | 6:ab4/3 11:eb4/3~
  1:ab3/5 7:c4/4 13:eb4/4 | -
  3:eb4/7 12:c4/6          | 5:g4/3 10:f4/3~
  3:d4/9 13:bb3/4~         | 11:f4/4~
  `,`
  2:g3/7 10:bb3/6          | -
  1:c4/6 9:eb4/7           | 10:c4/2 13:eb4/3~                     | 1:c4/6 9:eb4/7 | 10:eb4/3 14:ab4/2~
  2:c4/8 12:ab3/5          | -
  2:cb4/10~                 | 8:f4/3 12:eb4/3~
  2:bb3/5 8:c4/9           | -
  3:ab3/6 10:f3/7          | 8:c4/3 12:f4/3~
  2:g3/6 9:b3/6            | -
  1:c4/10> 12:g3/4~        | 9:eb4/3 13:d4/2~
  `])
};

export function chamberParts(style,barIndex,visit){
  const section=Math.floor(barIndex/8);
  const returning=visit===1||(visit===2&&section%2===1);
  return book[style][barIndex][returning?1:0];
}
