// All sounds are synthesised, so there are no audio files to load.
let ac, out, noise; export const sound = { on: true };
export function unlock() { if (ac) { if (ac.state === 'suspended') ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createGain(); out.gain.value = .7; out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
const ok = () => ac && sound.on;
function hiss({ f0, f1, q = 2, t = .3, g = .3, type = 'bandpass', at = 0 }) { const T = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, T); f.frequency.exponentialRampToValueAtTime(f1, T + t); v.gain.setValueAtTime(0, T); v.gain.linearRampToValueAtTime(g, T + .012); v.gain.exponentialRampToValueAtTime(.0008, T + t); s.connect(f).connect(v).connect(out); s.start(T, Math.random()); s.stop(T + t + .05); }
function tone({ f0, f1 = f0, t = .1, g = .3, type = 'sine', at = 0 }) { const T = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(f1, T + t); v.gain.setValueAtTime(0, T); v.gain.linearRampToValueAtTime(g, T + .006); v.gain.exponentialRampToValueAtTime(.0008, T + t); o.connect(v).connect(out); o.start(T); o.stop(T + t + .05); }
export const sfx = {
  strain(p) { if (ok()) { hiss({ f0: 260 + p * 500, f1: 180 + p * 300, q: 7, t: .09, g: .05 + p * .07 }); if (Math.random() < .4) tone({ f0: 130 + p * 120, f1: 95, t: .06, g: .035, type: 'triangle' }); } },
  pop(big) { if (ok()) { tone({ f0: 520 - big * 180, f1: 70, t: .10 + big * .06, g: .55 }); hiss({ f0: 3200, f1: 500, q: .8, t: .13 + big * .1, g: .4 }); hiss({ f0: 900, f1: 220, q: 5, t: .32 + big * .2, g: .32, at: .03 }); } },
  squish() { if (ok()) hiss({ f0: 380 + Math.random() * 500, f1: 170 + Math.random() * 120, q: 6, t: .12 + Math.random() * .08, g: .13 }); },
  suck() { if (ok()) hiss({ f0: 1300, f1: 1700, q: 1.2, t: .12, g: .06 }); },
  done() { if (ok()) { tone({ f0: 660, t: .22, g: .09 }); tone({ f0: 990, t: .32, g: .08, at: .07 }); } },
  cream() { if (ok()) hiss({ f0: 700 + Math.random() * 300, f1: 420, q: 1.5, t: .15, g: .045 }); },
  stick() { if (ok()) { hiss({ f0: 2200, f1: 800, q: 1, t: .06, g: .15 }); tone({ f0: 240, f1: 150, t: .07, g: .12 }); } },
  tap() { if (ok()) tone({ f0: 420, f1: 330, t: .05, g: .08 }); },
  // hair removal
  pluck(k) { if (ok()) { tone({ f0: 900 + Math.random() * 500, f1: 260, t: .035, g: .10 + k * .14, type: 'triangle' }); hiss({ f0: 3600, f1: 1500, q: 1.4, t: .05 + k * .05, g: .10 + k * .14 }); } },
  scrape() { if (ok()) hiss({ f0: 2600 + Math.random() * 1600, f1: 1900, q: 1.1, t: .11, g: .09 }); },
  snip() { if (ok()) { hiss({ f0: 5200, f1: 3000, q: 3, t: .05, g: .22 }); hiss({ f0: 6400, f1: 4200, q: 4, t: .04, g: .25, at: .09 }); } },
  tug() { if (ok()) { hiss({ f0: 420, f1: 260, q: 5, t: .22, g: .16 }); tone({ f0: 150, f1: 90, t: .14, g: .1, type: 'triangle' }); } },
  rip(k) { if (ok()) { hiss({ f0: 1300, f1: 6200, q: .7, t: .17 * k + .05, g: .7 }); for (let i = 0; i < 9; i++) hiss({ f0: 2400 + i * 330, f1: 1500, q: 2, t: .03, g: .32, at: i * .016 * k }); tone({ f0: 210, f1: 60, t: .12, g: .4, at: .13 * k }); } },
  // breath only, never a voice: air through a mouth shape, shaky when they are crying
  breathe(inn, len, g, shaky) { if (ok()) air(inn ? [1150, 2500] : [620, 1500], inn ? [1700, 3300] : [430, 1150], len, g * (inn ? .15 : .20), shaky, 0); },
  gasp(k) { if (ok()) { air([4300, 6500], [5200, 7600], .42, .17 * k, false, .06); air([1300, 2800], [1900, 3500], .4, .14 * k, false, .06); } },
  sniff(at) { if (ok()) { hiss({ f0: 1700, f1: 3300, q: 1.6, t: .10, g: .12, at }); hiss({ f0: 1900, f1: 3600, q: 1.6, t: .13, g: .13, at: at + .14 }); } },
  finale() { if (ok()) [523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, t: .7, g: .08, at: i * .11, type: 'triangle' })); },
};

function air(a, b, len, g, shaky, at) { const T = ac.currentTime + at, s = ac.createBufferSource(), v = ac.createGain(); s.buffer = noise; s.loop = true; v.gain.setValueAtTime(.0001, T); const n = 24; for (let i = 1; i <= n; i++) { const t = i / n, e = Math.pow(Math.sin(Math.PI * Math.pow(t, .72)), 1.2); v.gain.linearRampToValueAtTime(Math.max(.0001, g * e * (shaky ? .62 + .38 * Math.sin(t * len * 58 + 1) : 1)), T + t * len); } a.forEach((f, i) => { const q = ac.createBiquadFilter(); q.type = 'bandpass'; q.Q.value = i ? 1.6 : 1.1; q.frequency.setValueAtTime(f, T); q.frequency.linearRampToValueAtTime(b[i], T + len); const m = ac.createGain(); m.gain.value = i ? .55 : 1; s.connect(q).connect(m).connect(v); }); v.connect(out); s.start(T, Math.random()); s.stop(T + len + .05); }
let hum = null; // running motor for the electric tools
export function buzz(on, k = 1) { if (hum) { const h = hum; hum = null; h.v.gain.setTargetAtTime(0, ac.currentTime, .03); h.o.forEach(o => o.stop(ac.currentTime + .25)); } if (!on || !ok()) return; const v = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500 * k; v.gain.value = 0; v.gain.setTargetAtTime(.055, ac.currentTime, .03); f.connect(v).connect(out); const o = [96, 98.5, 192].map((q, i) => { const x = ac.createOscillator(); x.type = i < 2 ? 'sawtooth' : 'square'; x.frequency.value = q * k; const g = ac.createGain(); g.gain.value = i < 2 ? .7 : .25; x.connect(g).connect(f); x.start(); return x; }); hum = { v, o }; }
