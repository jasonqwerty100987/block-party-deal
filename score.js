// An original sixteen-bar lounge theme in Eb. All three stems share one transport.
export const beatSeconds = 60 / 94;
const sixteenth = beatSeconds / 4;

// Bass, alternate bass, then a compact three-note keyboard voicing.
const eb = [39, 46, 55, 60, 65];
const fm = [41, 48, 56, 63, 67];
const bb = [46, 41, 56, 62, 67];
const changes = [
  eb, [48, 43, 51, 58, 62], fm, bb,
  [43, 50, 53, 58, 62], [48, 43, 52, 58, 62], fm, bb,
  [44, 51, 55, 60, 63], [43, 46, 51, 58, 62],
  [43, 49, 53, 58, 61], [48, 43, 52, 58, 61],
  fm, bb, eb, [46, 41, 56, 60, 62]
];

// Each gesture gives the sixteenth, MIDI note and held length in sixteenths.
const theme = [
  [[2,67,1.5],[4,70,2.5],[8,77,2.5],[12,75,3.5]],
  [[2,74,2.5],[6,70,2],[8,67,4]],
  [[2,68,1.5],[4,72,2],[7,75,2.5],[12,77,3]],
  [[0,74,5],[8,70,2],[10,67,2.5]],
  [[4,70,2.5],[8,74,2],[11,77,3]],
  [[0,76,4],[6,72,2],[8,70,4]],
  [[2,68,2],[6,72,2],[8,75,4]],
  [[0,74,6]],
  [[2,72,2],[4,75,3],[10,79,3]],
  [[0,77,3],[4,74,2.5],[10,70,4]],
  [[2,73,2],[6,70,2],[8,77,3]],
  [[0,76,4],[6,73,2],[8,72,3]],
  [[2,68,1.5],[4,72,2.5],[8,77,2.5],[12,75,3]],
  [[0,74,4],[6,70,2],[8,67,4]],
  [[0,67,2],[3,65,2],[6,63,6]],
  [[10,65,2],[14,67,1.5]]
];
const secondPass = {
  1: [[2,74,3],[8,72,1.5],[10,70,3]],
  3: [[0,74,5],[10,72,1.5],[12,70,2.5]],
  7: [[0,74,4],[6,72,2],[8,70,3]],
  9: [[0,77,4],[6,75,2],[8,74,4]],
  15: [[6,70,2],[10,68,2],[14,65,1.5]]
};

const voicing = {
  bass: {partials:[1,.52,.22,.1,.045,.018], level:.17, attack:.012, decay:.18, sustain:.45, release:.10},
  keys: {partials:[1,.26,.12,.038,.016], level:.055, attack:.018, decay:.22, sustain:.37, release:.21},
  lead: {partials:[1,.18,.08,.025], level:.115, attack:.011, decay:.19, sustain:.53, release:.19},
  string: {partials:[1,.39,.17,.07,.025], level:.064, attack:.008, decay:.10, sustain:.27, release:.095},
  reply: {partials:[1,.10,.04], level:.084, attack:.014, decay:.13, sustain:.34, release:.21}
};
const resources = new WeakMap();

function palette(ctx) {
  let cached = resources.get(ctx);
  if (cached) return cached;
  const waves = {};
  for (const [name, voice] of Object.entries(voicing)) {
    const harmonics = Float32Array.from([0, ...voice.partials]);
    waves[name] = ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
  }
  const brush = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .15), ctx.sampleRate);
  const samples = brush.getChannelData(0);
  let smooth = 0, body = 0, seed = 4711;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    smooth += .44 * (white - smooth);
    body += .12 * (smooth - body);
    const phase = i / samples.length;
    samples[i] = (smooth - body) * Math.min(1, phase * 37) * (1 - phase) ** 4;
  }
  cached = {waves, brush};
  resources.set(ctx, cached);
  return cached;
}

function note(ctx, bus, waves, name, midi, start, hold, touch = 1) {
  const voice = voicing[name];
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(waves[name]);
  osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  const envelope = ctx.createGain();
  const gain = envelope.gain;
  const level = voice.level * touch;
  const lifted = start + hold;
  const end = lifted + voice.release;
  gain.setValueAtTime(0, start);
  gain.linearRampToValueAtTime(level, start + voice.attack);
  gain.exponentialRampToValueAtTime(level * voice.sustain, start + Math.min(hold * .7, voice.decay));
  gain.exponentialRampToValueAtTime(level * voice.sustain * .76, lifted);
  gain.exponentialRampToValueAtTime(.00008, end);
  gain.linearRampToValueAtTime(0, end + .012);
  osc.connect(envelope).connect(bus);
  osc.start(start);
  osc.stop(end + .013);
}

function sweep(ctx, bus, buffer, time, level, rate) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const envelope = ctx.createGain();
  envelope.gain.value = level;
  source.connect(envelope).connect(bus);
  source.start(time);
}

export function scheduleScoreStep(ctx, buses, step, time) {
  const bar = Math.floor(step / 16) % changes.length;
  const pulse = step % 16;
  const chord = changes[bar];
  const {waves, brush} = palette(ctx);
  const play = (stem, name, midi, when, length, touch) =>
    note(ctx, buses[stem], waves, name, midi, when, length * sixteenth, touch);
  // Gently lean behind the beat on off-eighths; downbeats always fall on the grid.
  const swung = time + (pulse % 4 === 2 ? beatSeconds * .064 : 0);
  const melody = (Math.floor(step / 256) % 2 && secondPass[bar]) || theme[bar];
  const phrase = melody.find(([at]) => at === pulse);

  if (pulse === 0 || (pulse === 8 && bar % 4 !== 3)) {
    play('base', 'bass', chord[pulse === 0 ? 0 : 1], time, pulse === 0 ? 5.2 : 3.4, pulse === 0 ? 1 : .75);
  }
  // Leave space at the end of every phrase. Slightly roll the keyboard voicing.
  if (pulse === (bar % 2 ? 2 : 0) || (pulse === 10 && bar % 4 === 0)) {
    for (let i = 2; i < chord.length; i++) {
      play('base', 'keys', chord[i], swung + (i - 2) * .011, pulse === 10 ? 2.2 : 5, i === 4 ? .82 : 1);
    }
  }
  if (phrase) play('base', 'lead', phrase[1], swung, phrase[2], pulse % 4 === 0 ? 1 : .85);

  if (pulse === 6 || (pulse === 14 && bar % 2 === 0)) {
    for (const pitch of [chord[2], chord[4]]) play('motion', 'string', pitch, swung, 1.3, .79);
  }
  if (pulse === 4 || pulse === 12) {
    sweep(ctx, buses.motion, brush, time + .012, pulse === 4 ? .19 : .23, pulse === 4 ? 1.05 : .84);
  }
  if (pulse === 14 && bar % 2 === 1) {
    const nextRoot = changes[(bar + 1) % changes.length][0];
    play('motion', 'bass', nextRoot - 1, swung, 1.35, .52);
  }

  // A quiet pitched answer slips into the gaps in the lead near each cadence.
  if ((bar % 4 === 3 && (pulse === 8 || pulse === 12)) || (bar % 4 === 1 && pulse === 14)) {
    play('accent', 'reply', chord[pulse === 12 ? 3 : 4] + 12, swung, 1.7, .76);
  }
  if (pulse % 4 === 2) {
    sweep(ctx, buses.accent, brush, swung, pulse === 14 ? .15 : .11, pulse === 6 ? 1.7 : 2.05);
  }
  if (pulse === 4 || (pulse === 12 && bar % 4 !== 3)) {
    play('accent', 'bass', pulse === 4 ? chord[1] : chord[0] + 12, time, 1.6, .43);
  }
}
