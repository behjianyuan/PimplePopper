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
  finale() { if (ok()) [523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, t: .7, g: .08, at: i * .11, type: 'triangle' })); },
};
