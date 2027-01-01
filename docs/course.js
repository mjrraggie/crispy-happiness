/* The 18 holes of Harbour Town Golf Links, read from course/h01.json to h18.json (built from map and survey data by tools/build_holes.py and tools/build_course.py).
   Plan metres: x right, y toward the landing area, the tee at the origin. World z = -y. */
(function (G) {
  const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const perm = new Uint8Array(512); { const r = rng(77), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0;[p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const gr = (h, a, b) => { h &= 7; const p = h < 4 ? a : b, q = h < 4 ? b : a; return (h & 1 ? -p : p) + (h & 2 ? -q : q) * 0.7; };
    const a = perm[X] + Y, b = perm[X + 1] + Y;
    return mix(mix(gr(perm[a], xf, yf), gr(perm[b], xf - 1, yf), u), mix(gr(perm[a + 1], xf, yf - 1), gr(perm[b + 1], xf - 1, yf - 1), u), v);
  }

  // route: middle of the hole for the opening flight and for laying up.
  const HOLES = [
    { n: 1, name: 'Hole 1', par: 4, note: 'Out through a chute of overhanging trees. The green runs away from you, with sand at the front left.', fairway: [[0, 60], [0, 194], [-3, 281], [-10, 373]], aim: [0, 194], drop: null, seed: 47, sky: 'morning', stand: null },
    { n: 2, name: 'Hole 2', par: 5, note: 'Reachable in two. Keep left off the tee, and mind the sand left and long of the green.', fairway: [[0, 60], [0, 191], [20, 331], [57, 444]], aim: [0, 191], drop: null, seed: 54, sky: 'morning', stand: null },
    { n: 3, name: 'Hole 3', par: 4, note: 'Tree-lined all the way to a small green with a big bunker across the front.', fairway: [[0, 60], [0, 162], [-19, 318], [-35, 391]], aim: [0, 162], drop: null, seed: 61, sky: 'morning', stand: null },
    { n: 4, name: 'Hole 4', par: 3, note: 'All carry over the lagoon. There is room to the right.', fairway: [[0, 60], [0, 178]], aim: null, drop: null, seed: 68, sky: 'morning', stand: null },
    { n: 5, name: 'Hole 5', par: 5, note: 'Three shots around the bend. Water and sand guard the left side late on.', fairway: [[0, 60], [0, 160], [-39, 280], [-131, 379], [-193, 439]], aim: [0, 160], drop: null, seed: 75, sky: 'day', stand: null },
    { n: 6, name: 'Hole 6', par: 4, note: 'Carry the fairway bunker on the right for the best line in.', fairway: [[0, 60], [0, 160], [26, 280], [81, 362]], aim: [0, 160], drop: null, seed: 82, sky: 'day', stand: null },
    { n: 7, name: 'Hole 7', par: 3, note: 'A green ringed by sand, with trees leaning in from both sides.', fairway: [[0, 60], [0, 184]], aim: null, drop: null, seed: 89, sky: 'day', stand: null },
    { n: 8, name: 'Hole 8', par: 4, note: 'One of the toughest here. Sweeps left, with water waiting beside the green.', fairway: [[0, 60], [0, 236], [-45, 341], [-101, 402]], aim: [0, 236], drop: null, seed: 96, sky: 'day', stand: null },
    { n: 9, name: 'Hole 9', par: 4, note: 'Short, but place it. The heart-shaped green has sand in front and behind.', fairway: [[0, 60], [0, 139], [18, 260], [6, 303]], aim: [0, 139], drop: null, seed: 103, sky: 'day', stand: 0.6 },
    { n: 10, name: 'Hole 10', par: 4, note: 'The widest fairway so far, and a lagoon down the left to go with it.', fairway: [[0, 60], [0, 166], [-6, 264], [-70, 396]], aim: [0, 166], drop: null, seed: 110, sky: 'day', stand: null },
    { n: 11, name: 'Hole 11', par: 4, note: 'Trees and water squeeze the tee shot. Bunkers flank the green.', fairway: [[0, 60], [0, 225], [-20, 314], [-42, 395]], aim: [0, 225], drop: null, seed: 117, sky: 'late', stand: null },
    { n: 12, name: 'Hole 12', par: 4, note: 'Bends right to a deep green between two bunkers.', fairway: [[0, 60], [0, 195], [19, 290], [71, 377]], aim: [0, 195], drop: null, seed: 124, sky: 'late', stand: null },
    { n: 13, name: 'Hole 13', par: 4, note: 'Stay right of the oaks. A timber-faced bunker wraps the front of the green.', fairway: [[0, 60], [0, 170], [-9, 262], [-40, 335]], aim: [0, 170], drop: null, seed: 131, sky: 'late', stand: null },
    { n: 14, name: 'Hole 14', par: 3, note: 'Water from tee to green on the right, and small pot bunkers for the timid.', fairway: [[0, 60], [0, 174]], aim: null, drop: null, seed: 138, sky: 'late', stand: null },
    { n: 15, name: 'Hole 15', par: 5, note: 'The longest hole. Three honest shots, with water left of the green.', fairway: [[0, 60], [0, 279], [-9, 417], [-63, 513]], aim: [0, 279], drop: null, seed: 145, sky: 'late', stand: null },
    { n: 16, name: 'Hole 16', par: 4, note: 'Bends left around the long waste bunker. Mind the lone trees in the fairway.', fairway: [[0, 60], [0, 160], [2, 225], [-6, 272], [-34, 316], [-74, 324], [-100, 321]], aim: [0, 262], drop: null, seed: 11, sky: 'gold', stand: null },
    { n: 17, name: 'Hole 17', par: 3, note: 'Water and sand all down the left, the marsh behind, and the wind off the sound.', fairway: [[4, 60], [15, 136], [11, 148]], aim: null, drop: [15, 135], seed: 23, sky: 'amber', stand: 0.5 },
    { n: 18, name: 'Hole 18', par: 4, note: 'Over the marsh to the wide fairway, then straight at the lighthouse.', fairway: [[52, 128], [30, 190], [6, 250], [8, 312], [20, 364], [6, 408]], aim: [2, 262], drop: null, seed: 37, sky: 'dusk', stand: -0.45 }
  ];
  // every set of tees, back to front: where it stands (x, y) and its yardage. Made by tools/place_tees.py from the mapped tee boxes and the scorecard
  const SETS = [{ name: 'Heritage', color: '#c4202c', band: '#f6f3ea' }, { name: 'Blue', color: '#1f4fb0' }, { name: 'White', color: '#f4f4f0' }, { name: 'Gold', color: '#e0ac2b' }, { name: 'Green', color: '#1f8a4c' }];
  const TEES = [
    [[12.2, 2.3, 406], [16.2, 8.3, 400], [18.2, 26.3, 380], [5.8, 68.8, 333], [4.8, 102.8, 291]], // 1
    [[-1.5, -0.1, 494], [-2.5, 6.9, 486], [-1.5, 23.9, 468], [0, 68, 420], [0, 101, 383]], // 2
    [[-0.5, -3.5, 434], [0.6, 25.6, 402], [1.5, 72.4, 354], [-7.4, 109.6, 311], [-5.4, 121.6, 295]], // 3
    [[-0.2, 1.4, 194], [-0.2, 12.4, 182], [-1.2, 35.4, 156], [-6.2, 57.4, 133], [8, 77.4, 115]], // 4
    [[-1.5, 0.6, 554], [-2.5, 18.6, 535], [-5.5, 48.6, 502], [-6.5, 61.6, 488], [4.7, 122.9, 421]], // 5
    [[0.3, 1.7, 419], [1.3, 14.7, 402], [0.4, 52.5, 361], [-21.5, 100.5, 312], [0, 134, 271]], // 6
    [[-0, 4.4, 196], [1, 11.4, 189], [-5, 37.4, 160], [-5, 62.4, 133], [-4, 83.4, 111]], // 7
    [[0.4, 5.5, 467], [0.4, 44.5, 425], [0.4, 71.5, 395], [11, 127.1, 335], [23.1, 156.8, 305]], // 8
    [[0.4, 8.2, 326], [0.4, 20.2, 313], [1.4, 39.2, 292], [2.4, 51.2, 279], [3.4, 66.2, 263]], // 9
    [[0.9, 12.3, 435], [-0.1, 40.3, 405], [-2.1, 56.3, 387], [7.1, 103.3, 336], [10.9, 137.4, 301]], // 10
    [[0.1, 4.4, 432], [0.1, 23.4, 411], [-0.9, 54.4, 378], [0, 106, 321], [11.8, 140.7, 286]], // 11
    [[0.5, 3.4, 426], [0.5, 29.4, 398], [0.5, 58.4, 366], [0, 91, 330], [9.2, 150.2, 269]], // 12
    [[0.4, 1.5, 372], [-0.6, 21.5, 350], [-0.6, 37.5, 332], [-0.6, 58.5, 309], [0, 103, 260]], // 13
    [[-0.4, 1.7, 188], [-0.9, 25.4, 162], [-1.9, 43.4, 143], [-1.9, 55.4, 129], [3.1, 90.4, 91]], // 14
    [[-0.2, 1.5, 575], [-0.2, 9.5, 567], [-0.2, 46.5, 526], [-0.2, 89.5, 479], [4.7, 153.7, 409]], // 15
    [[-0.2, 8.7, 420], [1.5, 48.1, 383], [2.5, 78.1, 351], [3.5, 105.1, 324], [0, 161, 262]], // 16
    [[-1.5, 0.6, 198], [-0.5, 14.6, 180], [-0.5, 37.6, 152], [-0.5, 45.6, 138], [-0.5, 52.6, 134]], // 17
    [[0.4, -0.1, 470], [20.4, 35.9, 431], [44.4, 56.9, 412], [34.7, 96, 368], [33.2, 152, 307]] // 18
  ];
  const D = [], isle = {};

  function inflate(src) { // zlib stream to bytes
    let p = 2, bb = 0, bn = 0, out = new Uint8Array(1 << 20), o = 0;
    const need = n => { if (o + n > out.length) { const t = new Uint8Array(Math.max(out.length * 2, o + n)); t.set(out); out = t; } };
    const bits = n => { while (bn < n) { bb |= src[p++] << bn; bn += 8; } const v = bb & (1 << n) - 1; bb >>>= n; bn -= n; return v; };
    const tree = L => { const c = new Uint16Array(16), q = new Uint16Array(16), y = new Uint16Array(L.length); for (const l of L) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) q[i] = q[i - 1] + c[i - 1]; L.forEach((l, i) => { if (l) y[q[l]++] = i; }); return [c, y]; };
    const sym = ([c, y]) => { let code = 0, first = 0, idx = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const n = c[l]; if (code - n < first) return y[idx + code - first]; idx += n; first = first + n << 1; code <<= 1; } return -1; };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    const FL = tree([...Array(288).keys()].map(i => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)), FD = tree(Array(30).fill(5));
    for (let last = 0; !last;) {
      last = bits(1); const type = bits(2); let lt = FL, dt = FD;
      if (!type) { bb = bn = 0; const n = src[p] | src[p + 1] << 8; p += 4; need(n); out.set(src.subarray(p, p + n), o); o += n; p += n; continue; }
      if (type === 2) { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = Array(19).fill(0), L = []; for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const ct = tree(cl); while (L.length < nl + nd) { const s = sym(ct); if (s < 16) L.push(s); else { const v = s === 16 ? L[L.length - 1] : 0; for (let k = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); k--;) L.push(v); } } lt = tree(L.slice(0, nl)); dt = tree(L.slice(nl)); }
      for (; ;) { const s = sym(lt); if (s === 256) break; need(260); if (s < 256) { out[o++] = s; continue; } const n = LB[s - 257] + bits(LE[s - 257]), k = sym(dt), d = DB[k] + bits(DE[k]); for (let i = 0; i < n; i++, o++) out[o] = out[o - d]; }
    }
    return out.subarray(0, o);
  }
  const STEP = { fair: .15, green: .1, bunk: .1, land: .3, marsh: .2, path: .1, floor: .01, sky: .01 };
  function unpack(h) { // surveyed height and distance maps, one value a metre
    if (h.maps) return; const s = atob(h.r), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); const b = inflate(a), n = h.w * h.h, H = new Float32Array(n), q = new Int32Array(n), sb = new Int8Array(b.buffer, b.byteOffset, b.length); delete h.r;
    for (let i = 0; i < n; i++) q[i] = (b[i] | sb[n + i] << 8) + (i >= h.w ? q[i - h.w] : 0); for (let j = 0; j < h.h; j++) for (let i = 0, v = 0; i < h.w; i++) { v += q[j * h.w + i]; H[j * h.w + i] = v / 100; }
    h.maps = { h: H }; h.layers.slice(1).forEach((k, i) => h.maps[k] = sb.subarray(n * (2 + i), n * (3 + i)));
  }
  const get = u => fetch('course/' + u + '.json').then(r => { if (!r.ok) throw new Error('course'); return r.json(); }), wait = [];
  const load = i => wait[i] ??= Promise.all([get('h' + String(HOLES[i].n).padStart(2, '0')).then(d => { D[i] = d; }), wait.far ??= get('island').then(d => Object.assign(isle, d))]).catch(e => { delete wait[i]; delete wait.far; throw e; });
  const ready = i => !!D[i] && !!isle.far, trim = i => D.forEach((d, k) => { if (d && k !== i && k !== i + 1 && k !== HOLES.length - 1) { delete D[k]; delete wait[k]; } }); // keep the hole in play, the next one and the 18th

  function build(i, pinIdx, wind, holeR, set) {
    const pads = TEES[i], T0 = pads[set] || pads[0], [TX, TY] = T0;
    const H = HOLES[i], S = D[i]; unpack(S); const { w: MW, h: MH, x0: X0, y0: Y0, maps: M } = S, X1 = X0 + MW - 1, Y1 = Y0 + MH - 1;
    const read = k => { const a = M[k], st = STEP[k]; return (x, y) => { x = clamp(x - X0, 0, MW - 1.001); y = clamp(y - Y0, 0, MH - 1.001); const u = x | 0, v = y | 0, f = x - u, g = y - v, o = v * MW + u; return ((a[o] * (1 - f) + a[o + 1] * f) * (1 - g) + (a[o + MW] * (1 - f) + a[o + MW + 1] * f) * g) * st; }; };
    const sdFair = read('fair'), sdGreen = read('green'), sdBunk = read('bunk'), sdLand = read('land'), sdMarsh = read('marsh'), sdPath = read('path'), floor = read('floor');
    const pad = (t, x, y) => { const dx = Math.abs(x - t[0]) - 2.9, dy = Math.abs(y - t[1] + 1) - 2.6; return 1.3 - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(Math.max(dx, dy), 0); }, sdTee = (x, y) => { let d = -99; for (const t of pads) if (Math.abs(y - t[1]) < 22) d = Math.max(d, pad(t, x, y)); return d; };
    const cub = t => [(1 - t) ** 3 / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6];
    const survey = (x, y) => { // smooth surface through the survey
      const a = M.h; x = clamp(x - X0, 0, MW - 1); y = clamp(y - Y0, 0, MH - 1); const u = Math.min(x | 0, MW - 2), v = Math.min(y | 0, MH - 2), p = cub(x - u), q = cub(y - v); let s = 0;
      for (let m = 0; m < 4; m++) { const r = clamp(v + m - 1, 0, MH - 1) * MW; for (let k = 0; k < 4; k++) s += p[k] * q[m] * a[r + clamp(u + k - 1, 0, MW - 1)]; } return s;
    };
    const faced = (x, y) => ss(-7.5, -4.6, sdGreen(x, y));
    const tE = pads.map(t => survey(t[0], t[1] - .5)), smooth = (x, y) => { let h = survey(x, y); const l = sdLand(x, y); if (l > .6) h = Math.max(h, .12); let w = 0, v = 0; pads.forEach((t, k) => { if (Math.abs(y - t[1]) < 9 && Math.abs(x - t[0]) < 9) { const q = ss(-3, 0, pad(t, x, y)); w += q; v += q * tE[k]; } }); if (w > 0) h = mix(h, v / w, Math.min(1, w)); return face(x, y, h); };
    // the 13th's green stands over its bunker on railroad ties: level turf to the edge, then straight down to the sand
    function face(x, y, h) { if (H.n !== 13) return h; const b = sdBunk(x, y); if (b < -1.5 || b > 4) return h; const m = faced(x, y); if (m <= 0) return h; const e = .5; let a = sdBunk(x + e, y) - sdBunk(x - e, y), c = sdBunk(x, y + e) - sdBunk(x, y - e); const l = Math.hypot(a, c) || 1; a /= l; c /= l; const to = b < -.78 ? survey(x + a * (-1.5 - b), y + c * (-1.5 - b)) : survey(x + a * Math.max(0, 2.8 - b), y + c * Math.max(0, 2.8 - b)) - .14 * ss(4, 2, b); return mix(h, to, m); }
    // uneven grid: fine around the green, coarse elsewhere, shared by the picture and the ball
    let mx = 0, my = 0; for (const g of S.green) { mx += g[0] / S.green.length; my += g[1] / S.green.length; }
    const F = H.fairway, fx = F.map(f => f[0]), lo = Math.min(-12, mx - 22, ...fx) - 26, hi = Math.max(12, mx + 22, ...fx) + 26;
    const axis = (a, b, c, half, p0, p1) => { const o = [a]; let p = a; while (p < b) { const d = Math.max(0, Math.abs(p - c) - half), e = Math.max(0, p0 - p, p - p1); p += Math.min(0.6 + d * 0.07, 1.6 + Math.min(1.7, e * .07)); o.push(Math.min(p, b)); } return Float32Array.from(o); };
    const ax = axis(X0, X1, mx, 15, lo, hi), ay = axis(Y0, Y1, my, 18, -20, my + 60), nx = ax.length, ny = ay.length;
    const h = new Float32Array(nx * ny), gx = new Float32Array(nx * ny), gy = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) h[j * nx + k] = smooth(ax[k], ay[j]);
    for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
      const a = Math.max(0, k - 1), b = Math.min(nx - 1, k + 1), c = Math.max(0, j - 1), d = Math.min(ny - 1, j + 1);
      gx[j * nx + k] = (h[j * nx + b] - h[j * nx + a]) / (ax[b] - ax[a]); gy[j * nx + k] = (h[d * nx + k] - h[c * nx + k]) / (ay[d] - ay[c]);
    }
    let vx = gx, vy = gy; if (H.n === 13) { vx = gx.slice(); vy = gy.slice(); for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) { const x = ax[k], y = ay[j], b = sdBunk(x, y); if (b < -5 || b > 5 || faced(x, y) < .02) continue; const m = b > -1.5 && b < 2.8 ? .2 : 1, o = j * nx + k; vx[o] = (survey(x + .6, y) - survey(x - .6, y)) / 1.2 * m; vy[o] = (survey(x, y + .6) - survey(x, y - .6)) / 1.2 * m; } } // the turf behind the ties is lit as the level ground it is
    const idx = (arr, a, b) => { const n = Math.ceil((b - a) * 4) + 2, t = new Uint16Array(n); let k = 0; for (let q = 0; q < n; q++) { while (k < arr.length - 2 && arr[k + 1] <= a + q / 4) k++; t[q] = k; } return v => { let c = t[clamp((v - a) * 4 | 0, 0, n - 1)]; while (c < arr.length - 2 && arr[c + 1] < v) c++; return c; }; };
    const ix = idx(ax, X0, X1), iy = idx(ay, Y0, Y1);
    const height = (x, z) => {
      const y = -z; if (x <= X0 || x >= X1 || y <= Y0 || y >= Y1) return -5;
      const k = ix(x), j = iy(y), u = (x - ax[k]) / (ax[k + 1] - ax[k]), v = (y - ay[j]) / (ay[j + 1] - ay[j]), o = j * nx + k;
      const a = h[o], b = h[o + 1], c = h[o + nx], d = h[o + nx + 1];
      return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
    };
    const grad = (x, z) => {
      const y = -z; if (x <= X0 || x >= X1 || y <= Y0 || y >= Y1) return [0, 0];
      const k = ix(x), j = iy(y), u = (x - ax[k]) / (ax[k + 1] - ax[k]), v = (y - ay[j]) / (ay[j + 1] - ay[j]), o = j * nx + k;
      const f = A => mix(mix(A[o], A[o + 1], u), mix(A[o + nx], A[o + nx + 1], u), v);
      return [f(gx), -f(gy)];
    };
    const surface = (x, z) => {
      const y = -z; if (height(x, z) < 0) return 'water';
      const gr = sdGreen(x, y); if (gr > 0) return 'green';
      if (sdBunk(x, y) > 0) return 'bunker'; if (gr > -1.4) return 'fringe';
      if (sdTee(x, y) > 0) return 'tee';
      if (sdFair(x, y) > 0) return 'fairway';
      if (sdPath(x, y) > 0) return 'path';
      if (sdLand(x, y) < 2.2) return 'deep';
      return floor(x, y) > .55 ? 'straw' : 'rough';
    };
    // four pin positions on the flatter parts of the green, well apart
    const spots = []; for (let y = my - 22; y < my + 22; y += 1.2) for (let x = mx - 22; x < mx + 22; x += 1.2) { if (sdGreen(x, y) < 3.4) continue; const g = grad(x, -y), s = Math.hypot(g[0], g[1]); if (s < .034) spots.push([x, y, s]); }
    const pins = [spots.reduce((a, b) => b[2] < a[2] ? b : a, spots[0] || [mx, my, 0])]; while (pins.length < 4 && spots.length > 4) { let b = null, bd = -1; for (const s of spots) { const d = Math.min(...pins.map(p => Math.hypot(p[0] - s[0], p[1] - s[1]))) - s[2] * 90; if (d > bd) { bd = d; b = s; } } pins.push(b); }
    const pin = pins[pinIdx % pins.length], hole = { x: pin[0], z: -pin[1], y: height(pin[0], -pin[1]) };

    // every surveyed tree, sized to its measured height and crown. kind 0 live oak, 1 pine, 2 palmetto, 3 shrub
    const r = rng(H.seed), trees = [], bushes = [], tufts = [], reeds = [], big = (x, y) => S.bld.some(b => { let c = false; const P = b.p; for (let a = 0, q = P.length - 1; a < P.length; q = a++) if (P[a][1] > y !== P[q][1] > y && x < (P[q][0] - P[a][0]) * (y - P[a][1]) / (P[q][1] - P[a][1]) + P[a][0]) c = !c; return c; });
    for (const [x, y, th, cr, kind] of S.trees) {
      const gy0 = height(x, -y); if (gy0 < 0 || pads.some(t => Math.hypot(t[0] - x, t[1] - y) < 2.6)) continue; const rot = r() * 6.28, z = -y;
      if (kind === 3) bushes.push({ x, z, y: gy0, s: clamp(th / 2.4, .8, 2), rot });
      else if (kind === 2) { const s = clamp(th / 7, .7, 1.35); trees.push({ x, z, y: gy0, s, sx: s, kind, rot, trunk: .17 * s, h: 7 * s, r: 1.5 * s, cy: 6.3 * s, ch: 1.1 * s }); }
      else if (kind === 1) { const s = clamp(th / 11, .7, 2.6), sx = clamp(cr / 2.5, s * .7, s * 1.15); trees.push({ x, z, y: gy0, s, sx, kind, rot, trunk: .2 * sx, h: 11 * s, r: 2.5 * sx, cy: 6.4 * s, ch: 4.8 * s }); }
      else { const s = clamp(th / 8, .6, 2.5), sx = clamp(cr / 4.3, s * .55, s * 1.05); trees.push({ x, z, y: gy0, s, sx, kind, rot, trunk: .24 * sx, h: 8 * s, r: 4.3 * sx, cy: 6.3 * s, ch: 1.9 * s }); }
    }
    let guard = 0; const teeV = (x, y) => pads.some(t => Math.abs(x - t[0]) < 7 && y > t[1] - 14 && y < t[1] + 30);
    while (bushes.length < 170 && guard++ < 9000) { // undergrowth at the edge of the woods and along the banks
      const x = mix(lo - 14, hi + 14, r()), y = mix(Y0 + 4, Y1 - 4, r()), l = sdLand(x, y), f = floor(x, y); if (l < .8 || teeV(x, y) || sdFair(x, y) > -5 || sdGreen(x, y) > -9 || sdBunk(x, y) > -2 || sdPath(x, y) > -1.6 || big(x, y)) continue;
      const bank = l < 3; if (bank ? noise(x * .07, y * .07 + 70) < .1 : f < .3 || f > .9 || r() < .45) continue; bushes.push({ x, z: -y, y: height(x, -y), s: bank ? .45 + r() * .5 : .6 + r() * .8, rot: r() * 6.28 });
    }
    guard = 0; while (tufts.length < 8000 && guard++ < 60000) { // wild grass along the banks
      const x = mix(lo - 10, hi + 10, r()), y = mix(Y0 + 2, Y1 - 2, r()), l = sdLand(x, y); if (l < .3 || l > 3.4 || teeV(x, y) && sdTee(x, y) > -2 || sdFair(x, y) > -1 || sdGreen(x, y) > -3 || sdBunk(x, y) > -.4 || sdPath(x, y) > -.3) continue; if (r() < (l - .8) / 3) continue; tufts.push(x, height(x, -y), -y, .6 + r() * .9, r() * 6.28);
    }
    { // marsh grass, thickest where the player can see it
      const N = 30000, V = [[0, 0], ...F, [mx, my]]; guard = 0; while (reeds.length < N * 4 && guard++ < N * 9) { const v = V[r() * V.length | 0], a = r() * 6.28, d = 4 + Math.pow(r(), .75) * 150, x = v[0] + Math.cos(a) * d + (r() - .5) * 60, y = v[1] + Math.sin(a) * d + (r() - .5) * 60; if (x < X0 + 1 || x > X1 - 1 || y < Y0 + 1 || y > Y1 - 1) continue; const m = sdMarsh(x, y); if (m < .15 || sdLand(x, y) > -.3 || floor(x, y) > .2) continue; reeds.push(x, -y, (.62 + .42 * r() + .3 * noise(x * .035, y * .035)) * (.55 + .45 * ss(0, 2, m)), r()); }
    }
    // a covered grandstand beside the green, on the side given by the hole
    let stand = null; if (H.stand != null) {
      const L = 22, W = 8; let best = 99;
      for (let k = -12; k <= 12; k++) for (let e = 0; e < 26; e += 1.5) { const a = H.stand + k * .13, dx = Math.cos(a), dy = Math.sin(a); let d = 6; while (d < 40 && sdGreen(mx + dx * d, my + dy * d) > -11.5) d += .5; d += e;
        let lo_ = 99, hi_ = -99, ok = true; for (let u = -6; u <= 6 && ok; u++) for (let v = 0; v <= 4; v++) { const x = mx + dx * (d + v * 2) - dy * u * 1.9, y = my + dy * (d + v * 2) + dx * u * 1.9, g = height(x, -y); lo_ = Math.min(lo_, g); hi_ = Math.max(hi_, g); if (sdLand(x, y) < 2.5 || sdBunk(x, y) > -1.5 || sdFair(x, y) > -2 || sdPath(x, y) > -.5 || big(x, y) || H.n === 18 && y > 300 && Math.abs(x - mix(12, S.lamp[0], (y - 330) / (S.lamp[1] - 330))) < 13 || g < .4 || trees.some(t => Math.hypot(t.x - x, t.z + y) < 2.4)) { ok = false; break; } }
        const cost = Math.abs(k) * .16 + e * .06 + Math.max(0, hi_ - lo_ - 1.2) * .5; if (ok && hi_ - lo_ < 3.5 && cost < best) { best = cost; stand = { x: mx + dx * d, z: -(my + dy * d), dx, dz: -dy, L, W, hi: hi_, lo: lo_ }; } }
      if (stand) { const s = stand; s.uv = (x, z) => { const X = x - s.x, Z = z - s.z; return [X * s.dz * -1 + Z * s.dx, X * s.dx + Z * s.dz]; }; s.at = (u, v) => [s.x - s.dz * u + s.dx * v, s.z + s.dx * u + s.dz * v]; s.has = (x, z, m) => { const q = s.uv(x, z); return Math.abs(q[0]) < L / 2 + m && q[1] > -m && q[1] < W + m; };
        for (let q = bushes.length; q--;) if (s.has(bushes[q].x, bushes[q].z, 1.4)) bushes.splice(q, 1); }
    }
    const cell = 12, map = new Map();
    for (const t of trees) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = (Math.floor(t.x / cell) + a) * 4096 + Math.floor(t.z / cell) + b; (map.get(k) || map.set(k, []).get(k)).push(t); }
    const none = [], near = (x, z) => map.get(Math.floor(x / cell) * 4096 + Math.floor(z / cell)) || none;

    // off the tee: the landing area, or further along the hole from a tee that stands close to it
    let aimAt = { x: hole.x, z: hole.z }; if (H.aim) { aimAt = { x: H.aim[0], z: -H.aim[1] }; if (Math.hypot(H.aim[0] - TX, H.aim[1] - TY) < 135) { let b = 1e9; for (let k = 0; k < F.length - 1; k++) for (let q = 0; q <= 10; q++) { const x = mix(F[k][0], F[k + 1][0], q / 10), y = mix(F[k][1], F[k + 1][1], q / 10), e = Math.abs(Math.hypot(x - TX, y - TY) - 175); if (y > TY && e < b) { b = e; aimAt = { x, z: -y }; } } } }

    return {
      i, n: H.n, H, S, far: isle.far, wide: isle.wide, wood: S.wood, name: H.name, par: H.par, note: H.note, sky: H.sky, bounds: { X0, X1, Y0, Y1 }, ax, ay, nx, ny, h, gx, gy,
      height, grad, surface, near, vx, vy, faced: H.n === 13 ? faced : null, hole, holeR, wind, base: 0, trees, bushes, tufts, reeds, stand, drop: H.drop, green: { x: mx, z: -my }, play: [lo, hi],
      sd: { land: sdLand, fair: sdFair, green: sdGreen, bunk: sdBunk, tee: sdTee, marsh: sdMarsh, path: sdPath, floor },
      tee: { x: TX, z: -TY, y: height(TX, -TY) }, set: SETS[set] || SETS[0], tees: pads.map((t, k) => ({ x: t[0], z: -t[1], y: height(t[0], -t[1]), set: SETS[k] })), aimAt, yards: T0[2]
    };
  }
  G.Course = { HOLES, SETS, TEES, build, load, ready, trim, rng, noise, clamp, mix, ss };
})(typeof window === 'undefined' ? globalThis : window);
