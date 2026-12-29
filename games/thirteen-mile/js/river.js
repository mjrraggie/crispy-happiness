/* The Bighorn, thirteen miles of it squeezed into one: a bending channel described by distance downstream (s)
   and distance across (d, positive to the left bank). Depth, speed, weed and riffle all come from here. */
(() => {
  const { clamp, lerp, ss, noise, fbm, rng } = BH, LEN = 1560, DS = 2, N = LEN / DS + 1, PX = new Float32Array(N), PZ = new Float32Array(N), TH = new Float32Array(N), HALF = 40;
  const head = s => .62 * Math.sin(s / 205 + .2) + .26 * Math.sin(s / 118 + 1.3) - .12;
  { let x = 0, z = 0; for (let i = 0; i < N; i++) { const h = head(i * DS); PX[i] = x; PZ[i] = z; TH[i] = h; x += Math.sin(h) * DS; z += Math.cos(h) * DS; } }
  const at = (A, s) => { const f = clamp(s / DS, 0, N - 1.001), i = f | 0; return lerp(A[i], A[i + 1], f - i); };
  const curv = s => (head(s + 6) - head(s - 6)) / 12; // + turns toward +x (the left bank side, since left = +x when facing +z)
  const BEATS = [
    { id: 'afterbay', name: 'Afterbay', sub: 'Below Yellowtail Dam', time: '9:10 am', s0: 40, s1: 330, tod: 0, hatch: 'midge', tip: 'Clear, cold, slow. Midges are up and the sowbugs are always on.' },
    { id: 'redcliffs', name: 'Red Cliffs', sub: 'Mile 2', time: '11:45 am', s0: 330, s1: 630, tod: .25, hatch: 'bwo', tip: 'Blue-winged olives are coming off. Watch the seam for noses.' },
    { id: 'greycliffs', name: 'Grey Cliffs', sub: 'Mile 5', time: '2:30 pm', s0: 630, s1: 930, tod: .5, hatch: 'none', tip: 'Deep shelf on the outside. Big browns sit under it.' },
    { id: 'corral', name: 'The Corral', sub: 'Mile 8', time: '5:50 pm', s0: 930, s1: 1220, tod: .75, hatch: 'bwo', tip: 'Weed beds and gravel lanes. Drift the lanes, stay out of the salad.' },
    { id: 'bighorn', name: 'Bighorn Access', sub: 'Mile 13, last light', time: '8:05 pm', s0: 1220, s1: 1510, tod: 1, hatch: 'midge', tip: 'Last light. This is when the old ones come out.' }];
  const half = s => 24.5 + 3.4 * Math.sin(s / 71) + 2.4 * Math.sin(s / 33 + 2);
  // where the deep water runs: outside of the bends
  const thal = s => clamp(-curv(s) * 105, -.55, .55) + .1 * Math.sin(s / 60);
  // gravel bars standing out of the river
  const BARS = [{ s: 214, d: -11, a: 34, b: 5.2 }, { s: 505, d: 12, a: 40, b: 5.6 }, { s: 1010, d: 13, a: 30, b: 5 }, { s: 1122, d: -13, a: 34, b: 5.4 }, { s: 1345, d: 12.5, a: 38, b: 5.5 }];
  const ROCKS = []; { const r = rng(77); for (let i = 0; i < 46; i++) { const s = 60 + r() * 1440, t = r() * 1.3 - .65; ROCKS.push({ s, d: t * half(s), r: .35 + r() * .6 }); } }
  function depth(s, d) { // metres of water; negative is dry ground
    const h = half(s), t = d / h, tt = thal(s), k = t < tt ? (t + 1) / (tt + 1) : (1 - t) / (1 - tt), cut = Math.abs(tt), outside = cut * Math.tanh((t - tt) * Math.sign(tt || 1) * 5);
    if (k < 0) return k * h * lerp(.075, .55, clamp(outside * 1.6 + .25, 0, 1));
    const p = lerp(1.25, .42, clamp(outside + .5, 0, 1)); let D = Math.pow(clamp(k, 0, 1), p) * (2.3 + .55 * Math.sin(s / 47 + 1) + .35 * noise(s * .013, 4));
    const shelf = ss(.32, .62, fbm(s * .02 + 3, d * .05, 3) + .5); D *= lerp(.5, 1.12, shelf);
    D += .16 * noise(s * .16, d * .22) * Math.min(1, D * 2); D = Math.min(D, k * h * lerp(.09, 1.1, clamp(outside * 1.6 + .3, 0, 1)));
    for (const b of BARS) { const e = Math.hypot((s - b.s) / b.a, (d - b.d) / b.b); if (e < 2.4) D = Math.min(D, lerp(-.38, 1.5, ss(.55, 2.3, e)) + (e < 1.2 ? .1 * noise(s * .3, d * .4) : 0)); } return D;
  }
  const weed = (s, d, D = depth(s, d)) => ss(.02, .22, fbm(s * .035 + 40, d * .16, 3)) * ss(.35, .6, D) * (1 - ss(1.7, 2.3, D));
  function speed(s, d, D = depth(s, d)) { if (D <= .02) return 0; let v = 1.45 * Math.pow(clamp(D / 1.9, 0, 1.25), .55) * (1 - .3 * weed(s, d, D)); v *= .82 + .3 * ss(-.2, .5, fbm(d * .13 + 9, s * .006, 2)); return clamp(v, .06, 1.6); }
  const riffle = (s, d, D) => ss(.75, .28, D) * ss(.0, .2, D) * ss(-.05, .35, noise(s * .021, 7)) + .5 * ss(.35, .75, noise(s * .017 + 9, d * .08));
  // baked for the shader: depth, weed, speed, riffle
  const MW = 1024, MH = 80, map = new Uint8Array(MW * MH * 4); function bake() { for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { const s = (i + .5) / MW * LEN, d = ((j + .5) / MH * 2 - 1) * HALF, D = depth(s, d), k = (j * MW + i) * 4; map[k] = clamp((D + .6) / 3.6, 0, 1) * 255; map[k + 1] = weed(s, d, D) * 255; map[k + 2] = speed(s, d, D) / 1.7 * 255; map[k + 3] = clamp(riffle(s, d, D), 0, 1) * 255; } }
  bake();
  const pos = (s, d, o) => { const x = at(PX, s), z = at(PZ, s), h = at(TH, s); o = o || {}; o.x = x + Math.cos(h) * d; o.z = z - Math.sin(h) * d; return o; };
  // world → river, starting from a guess
  function locate(x, z, s) { s = s == null ? 0 : s; for (let i = 0; i < 6; i++) { const h = at(TH, s), dx = x - at(PX, s), dz = z - at(PZ, s), a = dx * Math.sin(h) + dz * Math.cos(h); s = clamp(s + a, 0, LEN); if (Math.abs(a) < .02) break; } const h = at(TH, s); return { s, d: (x - at(PX, s)) * Math.cos(h) - (z - at(PZ, s)) * Math.sin(h) }; }
  // the guide's line down the river
  const lane = s => { let d = thal(s) * half(s) * .25; for (const b of BARS) { const k = ss(b.a * 2.2, b.a * .6, Math.abs(s - b.s)); d = lerp(d, b.d + (b.d > 0 ? -1 : 1) * 13, k); } return d; };
  Object.assign(BH, { river: { LEN, HALF, N, DS, BEATS, BARS, ROCKS, MW, MH, map, half, depth, weed, speed, riffle, pos, locate, heading: s => at(TH, s), curv, thal, lane } });
})();
