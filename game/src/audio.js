// Synthesized sound: short WebAudio effects for every action and a slow
// pentatonic pluck loop under the battle. No audio files, nothing loaded.
// The context is created lazily on the first user gesture; M toggles mute.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.9;
}

export function isMuted() {
  return muted;
}

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  startMusic();
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  env.gain.setValueAtTime(gain, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(env).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain, filterFreq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const env = ctx.createGain();
  env.gain.value = gain;
  src.connect(filter).connect(env).connect(master);
  src.start(t);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.08); },
  move() { noise(0.12, 0.05, 900); },
  swing() { noise(0.14, 0.12, 2400); },
  hit() { tone(180, 0.16, 'square', 0.10, 70); noise(0.1, 0.1, 700); },
  crit() { tone(920, 0.22, 'sawtooth', 0.09, 240); noise(0.18, 0.14, 3200); },
  miss() { noise(0.16, 0.07, 1800); },
  heal() { tone(523, 0.25, 'sine', 0.09); setTimeout(() => tone(784, 0.3, 'sine', 0.08), 90); },
  death() { tone(320, 0.4, 'triangle', 0.12, 60); },
  turn() { tone(392, 0.18, 'triangle', 0.09); setTimeout(() => tone(587, 0.22, 'triangle', 0.09), 110); },
  draft() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.09), i * 100)); },
  win() { [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'triangle', 0.11), i * 140)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.10), i * 180)); },
  boss() { tone(98, 0.7, 'sawtooth', 0.12, 65); setTimeout(() => tone(147, 0.6, 'sawtooth', 0.10, 73), 160); },
};

// A quiet koto-ish pluck pattern in a pentatonic scale, one note every
// 900 ms with rests, so it sits under the battle instead of driving it.
const SCALE = [220, 261.6, 293.7, 329.6, 392, 440, 523.3];
const PATTERN = [0, -1, 2, 4, -1, 3, 2, -1, 1, -1, 4, 3, 2, -1, 0, -1];

function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!ctx || muted) return;
    const note = PATTERN[musicStep % PATTERN.length];
    musicStep += 1;
    if (note < 0) return;
    tone(SCALE[note], 0.9, 'triangle', 0.035);
    tone(SCALE[note] * 2, 0.4, 'sine', 0.012);
  }, 900);
}
