let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(next: boolean) {
  muted = next;
}

export function isMuted() {
  return muted;
}

export function unlockAudio() {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  if (!ctx) ctx = new AC({ latencyHint: "interactive" });
  if (ctx.state === "suspended") void ctx.resume();
}

export function resumeAudio() {
  if (ctx && ctx.state === "suspended") void ctx.resume();
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function sfxTick(fat: number) {
  tone(150 - fat * 36, 0.032, "square", 0.012);
}

export function sfxEat(eaten: number) {
  tone(480 + eaten * 16, 0.07, "square", 0.035);
  tone(720 + eaten * 14, 0.09, "square", 0.022, 0.04);
}

export function sfxTier() {
  tone(392, 0.08, "square", 0.03);
  tone(523, 0.1, "square", 0.03, 0.07);
}

export function sfxDie() {
  tone(196, 0.16, "sawtooth", 0.04);
  tone(110, 0.28, "square", 0.04, 0.1);
}

export function sfxWin() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, "square", 0.032, i * 0.09));
}
