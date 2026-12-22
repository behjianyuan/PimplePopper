// Graphics level: 0 desktop, 1 phone or tablet, 2 lightest. Drops a level if the graphics ever crash. Force one with ?q=0, 1 or 2.
const KEY = 'pp-quality', forced = new URLSearchParams(location.search).get('q');
let saved = null; try { saved = sessionStorage.getItem(KEY); } catch {}
const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
export const level = Math.min(2, Math.max(0, forced !== null ? +forced || 0 : Math.max(+saved || 0, mobile ? 1 : 0)));
export const Q = [
  { ratio: 2, bake: [4096, 2048], aniso: 8, key: 2048, rim: 1024, hair: 1, snap: [960, 1200], msaa: true },
  { ratio: 1.6, bake: [2048, 1024], aniso: 4, key: 1024, rim: 0, hair: .55, snap: [720, 900], msaa: true },
  { ratio: 1, bake: [1024, 512], aniso: 1, key: 512, rim: 0, hair: .3, snap: [480, 600], msaa: false },
][level];
// Returns true if a lighter level is available to retry with.
export function dropLevel() { if (level >= 2) return false; try { sessionStorage.setItem(KEY, level + 1); return sessionStorage.getItem(KEY) === String(level + 1) && forced === null; } catch { return false; } }
