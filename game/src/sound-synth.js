// sound-synth.js — suara LANGIT SENJA tersintesis WebAudio: dengung mesin
// mengikuti throttle, denting ring emas, thud touchdown, beep stall.
// Tanpa file eksternal; konteks audio dibuat setelah interaksi pertama.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let lastStallBeep = 0;

export function initAudio() {
  if (ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
  } catch (err) {
    ctx = null;
  }
}

export function updateEngine(throttle, speed, airborne) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(48 + throttle * 85 + speed * 0.12, t, 0.08);
  engineGain.gain.setTargetAtTime(airborne ? 0.028 + throttle * 0.05 : 0.012, t, 0.1);
}

function tone(freq, dur, type, gainValue, delay) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(gainValue || 0.12, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function playRing() {
  tone(880, 0.16, "sine", 0.14, 0);
  tone(1318, 0.22, "sine", 0.12, 0.07);
}

export function playPhoto() {
  tone(1568, 0.08, "square", 0.06, 0);
  tone(1046, 0.12, "sine", 0.1, 0.05);
}

export function playTouchdown(grade) {
  if (grade === "crash") {
    tone(70, 0.5, "sawtooth", 0.2, 0);
    tone(48, 0.7, "sine", 0.22, 0.03);
  } else if (grade === "keras") {
    tone(95, 0.3, "sine", 0.18, 0);
    tone(523, 0.2, "sine", 0.08, 0.12);
  } else {
    tone(110, 0.22, "sine", 0.14, 0);
    tone(659, 0.18, "sine", 0.1, 0.1);
    tone(880, 0.26, "sine", 0.1, 0.2);
  }
}

export function playStallBeep(timeSec) {
  if (!ctx || timeSec - lastStallBeep < 0.55) return;
  lastStallBeep = timeSec;
  tone(1175, 0.1, "square", 0.05, 0);
}

export function playClick() {
  tone(740, 0.06, "sine", 0.07, 0);
}

// Redam dengung mesin saat kembali ke menu / selesai terbang.
export function stopEngine() {
  if (!ctx || !engineGain) return;
  engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
}
