/* Small shared tools. */
window.BH = window.BH || {};
(() => {
  const M = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = M.imul(s ^ s >>> 15, 1 | s); t = t + M.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const h2 = (x, y) => { let n = M.imul(x, 374761393) + M.imul(y, 668265263) | 0; n = M.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y) => { const i = M.floor(x), j = M.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), f), lerp(h2(i, j + 1), h2(i + 1, j + 1), f), g) * 2 - 1; };
  const fbm = (x, y, o = 4) => { let a = .5, s = 0; for (; o--;) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.3; a *= .5; } return s; };
  const damp = (a, b, k, dt) => lerp(a, b, 1 - M.exp(-k * dt));
  const get = { done: 0, total: 0, on() { }, 
    async json(u) { get.total++; const r = await fetch(u), j = await r.json(); get.done++; get.on(); return j; },
    tex(u, srgb, rep) { get.total++; return new Promise((ok, no) => new THREE.TextureLoader().load(u, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; get.done++; get.on(); ok(t); }, undefined, () => no(new Error('Could not load ' + u)))); } };
  Object.assign(BH, { clamp, lerp, ss, rng, noise, fbm, damp, get });
})();
