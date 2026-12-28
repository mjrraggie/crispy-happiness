/* Three seaside holes described in plan metres: x right, y toward the green. World z = -y. */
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
  // rounded union of distances where positive means inside
  const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
  const circ = (x, y, c) => c[2] - Math.hypot(x - c[0], y - c[1]);
  const blob = (x, y, cs, k) => { let d = -1e3; for (const c of cs) d = smax(d, circ(x, y, c), k); return d; };
  function path(x, y, ns, k) {
    let d = -1e3;
    for (let i = 0; i < ns.length - 1; i++) {
      const a = ns[i], b = ns[i + 1], dx = b[0] - a[0], dy = b[1] - a[1];
      const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      d = smax(d, mix(a[2], b[2], t) - Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t), k);
    }
    return d;
  }

  const HOLES = [
    {
      name: 'Breakwater', par: 4, note: 'Bite off as much of the cove as you dare.',
      land: [[2, -25, 40], [14, 60, 46], [44, 150, 50], [54, 225, 56], [28, 300, 54], [-30, 348, 50]],
      coves: [[-78, 188, 82], [-120, 262, 70]],
      fairway: [[6, 58, 13], [30, 135, 17], [38, 205, 19], [20, 275, 15], [-8, 312, 11]],
      green: [[-35, 337, 10.5], [-27, 344, 8.5]], greenH: 0.7,
      tilt: [0.012, 0.018], humps: [[-41, 341, 0.22, 5], [-26, 338, -0.2, 5], [-33, 349, 0.24, 5]],
      bunkers: [[[66, 212, 6], [71, 219, 5]], [[10, 232, 5], [4, 238, 4.5]], [[-17, 330, 4.5], [-13, 335, 3.6]], [[-51, 329, 4.6], [-54, 335, 3.8]], [[-44, 356, 4]]],
      elev: [[-40, 10], [40, 9.5], [130, 7], [220, 6.2], [300, 8], [335, 10.5], [400, 12]],
      pins: [[-36, 334], [-29, 346], [-41, 335.5], [-28, 340]], aim: [36, 208], look: 0,
      drop: null, trees: 95, seed: 11, sky: 'morning'
    },
    {
      name: 'The Perch', par: 3, note: 'All carry. The wind is stronger than it looks up here.',
      land: [[-6, -36, 34], [1, -9, 26]], land2: [[6, 146, 30], [2, 170, 32], [28, 148, 22]],
      coves: [[-42, 142, 20]],
      fairway: [[24, 134, 9], [20, 146, 9], [10, 152, 8]],
      green: [[2, 163, 10.5], [9, 170, 9]], greenH: 0.5,
      tilt: [-0.006, 0.016], humps: [[-3, 169, 0.14, 5], [10, 164, -0.12, 5.5], [4, 176, 0.14, 5]],
      bunkers: [[[-10, 149, 4.6], [-6, 145, 4]], [[20, 157, 3.8], [23, 162, 3.2]], [[-13, 174, 4]]],
      elev: [[-60, 27], [20, 25], [60, 18], [120, 10], [200, 12]],
      pins: [[0, 160], [9, 171], [-3, 165], [4, 168]], aim: null,
      drop: [22, 134], trees: 34, seed: 23, sky: 'noon'
    },
    {
      name: 'Lamplighter', par: 5, note: 'Two bold shots and you are putting for eagle under the light.',
      land: [[0, -25, 40], [-12, 80, 48], [-20, 190, 56], [0, 280, 52], [42, 370, 54], [50, 450, 56], [52, 500, 48]],
      coves: [[86, 236, 72], [-78, 352, 78], [118, 372, 34]],
      fairway: [[0, 52, 13], [-14, 130, 18], [-14, 218, 20], [6, 290, 16], [34, 362, 17], [44, 424, 14], [47, 446, 9]],
      green: [[47, 468, 11], [41, 477, 8.5], [56, 473, 8]], greenH: 0.8,
      tilt: [0.01, 0.016], humps: [[47, 473, 0.26, 5], [56, 466, -0.16, 5], [38, 471, -0.16, 5]],
      bunkers: [[[-43, 205, 6], [-46, 213, 5]], [[12, 226, 5]], [[60, 384, 5.5], [64, 391, 4.5]], [[20, 404, 5]], [[29, 461, 4.4], [26, 467, 3.8]], [[65, 458, 4.4]], [[49, 490, 4.4], [55, 487, 3.6]]],
      elev: [[-40, 14], [40, 13], [140, 9], [220, 8], [300, 7], [380, 9.5], [470, 13], [540, 14]],
      pins: [[47, 462], [40, 479], [57, 475], [49, 480]], aim: [-13, 214],
      drop: null, trees: 120, seed: 37, sky: 'dusk'
    }
  ];

  function build(i, pinIdx, wind, holeR) {
    const H = HOLES[i], bx = [1e9, -1e9, 1e9, -1e9];
    for (const n of [...H.land, ...(H.land2 || [])]) { bx[0] = Math.min(bx[0], n[0] - n[2] - 14); bx[1] = Math.max(bx[1], n[0] + n[2] + 14); bx[2] = Math.min(bx[2], n[1] - n[2] - 14); bx[3] = Math.max(bx[3], n[1] + n[2] + 14); }
    const [X0, X1, Y0, Y1] = bx.map(Math.round), gc = H.green[0];
    const elevAt = y => { const e = H.elev; for (let k = 1; k < e.length; k++) if (y < e[k][0] || k === e.length - 1) return mix(e[k - 1][1], e[k][1], ss(e[k - 1][0], e[k][0], y)); };
    const sdLand = (x, y) => {
      let d = path(x, y, H.land, 24); if (H.land2) d = Math.max(d, path(x, y, H.land2, 18));
      for (const c of H.coves) d = -smax(-d, circ(x, y, c), 22);
      return d + noise(x * 0.045 + 9, y * 0.045) * 7 + noise(x * 0.15, y * 0.15 + 3) * 2.2;
    };
    const sdFair = (x, y) => path(x, y, H.fairway, 10) + noise(x * 0.05, y * 0.05 + 40) * 3;
    const sdGreen = (x, y) => blob(x, y, H.green, 9);
    const sdBunk = (x, y) => { let d = -1e3; for (const b of H.bunkers) d = Math.max(d, blob(x, y, b, 5)); return d + noise(x * 0.35, y * 0.35) * 0.6; };
    const sdTee = (x, y) => { const dx = Math.abs(x) - 3.2, dy = Math.abs(y + 1) - 4.6; return 1.3 - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(Math.max(dx, dy), 0); };
    const gE = elevAt(gc[1]) + H.greenH, tE = elevAt(0) + 0.5;
    const smooth = (x, y) => {
      const dl = sdLand(x, y); if (dl < -9) return -5;
      const gr = sdGreen(x, y), te = sdTee(x, y), fw = sdFair(x, y);
      const calm = mix(1, 0.5, ss(-8, 6, fw));
      let h = elevAt(y) + (noise(x * 0.022, y * 0.022) * 3.2 + noise(x * 0.06 + 5, y * 0.06) * 0.9) * calm + ss(-10, -34, fw) * 1.1;
      let gh = gE + H.tilt[0] * (x - gc[0]) + H.tilt[1] * (y - gc[1]);
      for (const q of H.humps) gh += q[2] * Math.exp(-((x - q[0]) ** 2 + (y - q[1]) ** 2) / (2 * q[3] * q[3]));
      h = mix(h, gh, ss(-13, -0.5, gr)); h = mix(h, tE, ss(-7, 0, te));
      const bk = sdBunk(x, y);
      if (bk > -2.2) { h += 0.22 * ss(-2.2, -0.2, bk) * (1 - ss(-0.2, 0.6, bk)); h -= 1.05 * ss(-0.3, 2.6, bk); }
      const w = 9 + noise(x * 0.03 + 60, y * 0.03) * 6;
      return mix(-5, h, ss(-4, w, dl));
    };
    // uneven grid: fine around the green, coarse elsewhere, shared by the picture and the ball
    const axis = (a, b, c, half) => { const o = [a]; let p = a; while (p < b) { const d = Math.max(0, Math.abs(p - c) - half); p += clamp(0.6 + d * 0.09, 0.6, 2.6); o.push(Math.min(p, b)); } return Float32Array.from(o); };
    let mx = 0, my = 0; for (const c of H.green) { mx += c[0] / H.green.length; my += c[1] / H.green.length; }
    const ax = axis(X0, X1, mx, 16), ay = axis(Y0, Y1, my, 16), nx = ax.length, ny = ay.length;
    const h = new Float32Array(nx * ny), gx = new Float32Array(nx * ny), gy = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) h[j * nx + k] = smooth(ax[k], ay[j]);
    for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
      const a = Math.max(0, k - 1), b = Math.min(nx - 1, k + 1), c = Math.max(0, j - 1), d = Math.min(ny - 1, j + 1);
      gx[j * nx + k] = (h[j * nx + b] - h[j * nx + a]) / (ax[b] - ax[a]); gy[j * nx + k] = (h[d * nx + k] - h[c * nx + k]) / (ay[d] - ay[c]);
    }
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
      const fw = sdFair(x, y); if (fw > 0) return 'fairway';
      const g = grad(x, z); if (Math.hypot(g[0], g[1]) > 0.75) return 'rock';
      return fw < -15 && gr < -15 ? 'deep' : 'rough';
    };
    const pin = H.pins[pinIdx % H.pins.length], hole = { x: pin[0], z: -pin[1], y: height(pin[0], -pin[1]) };

    // trees keep clear of play lines, tee views and the green
    const r = rng(H.seed), trees = [], bushes = [], tufts = [];
    let guard = 0;
    while (trees.length < H.trees && guard++ < 9000) {
      const x = mix(X0, X1, r()), y = mix(Y0, Y1, r());
      if (sdLand(x, y) < 13 || sdFair(x, y) > -9 || sdGreen(x, y) > -15 || sdBunk(x, y) > -4) continue;
      if (i === 1 && y > 84 && y < 168 || Math.abs(x) < 15 && y > -22 && y < 60 || y < -8 && Math.abs(x) < 20 || H.lamp && Math.hypot(x - H.lamp[0], y - H.lamp[1]) < 14) continue;
      if (noise(x * 0.03 + 20, y * 0.03) < -0.05 && r() < 0.85) continue;
      if (trees.some(t => Math.hypot(t.x - x, t.z + y) < 5.2)) continue;
      const s = 0.8 + r() * 0.5, kind = r() < 0.62 ? 0 : 1, gy0 = height(x, -y);
      trees.push(kind ? { x, z: -y, y: gy0, s, kind, rot: r() * 6.28, trunk: 0.22 * s, h: 11 * s, r: 2.5 * s, cy: 6.4 * s, ch: 4.8 * s }
        : { x, z: -y, y: gy0, s, kind, rot: r() * 6.28, trunk: 0.26 * s, h: 8 * s, r: 4.3 * s, cy: 6.3 * s, ch: 1.9 * s });
    }
    guard = 0;
    while (bushes.length < 130 && guard++ < 5000) {
      const x = mix(X0, X1, r()), y = mix(Y0, Y1, r());
      if (sdLand(x, y) < 6 || sdFair(x, y) > -12 || sdGreen(x, y) > -11 || sdBunk(x, y) > -3 || Math.abs(x) < 14 && y > -16 && y < 50) continue;
      if (noise(x * 0.06, y * 0.06 + 70) < 0.05) continue;
      bushes.push({ x, z: -y, y: height(x, -y), s: 0.6 + r() * 0.9, rot: r() * 6.28 });
    }
    guard = 0;
    while (tufts.length < 8000 && guard++ < 70000) {
      const x = mix(X0, X1, r()), y = mix(Y0, Y1, r()), f = sdFair(x, y);
      if (f > -5 || sdLand(x, y) < 4 || sdGreen(x, y) > -7 || sdBunk(x, y) > -0.6 || sdTee(x, y) > -2.5 || Math.abs(x) < 7 && y > 0 && y < 26) continue;
      if (f > -14 && r() < 0.75 || noise(x * 0.08, y * 0.08) < -0.18 && r() < 0.7) continue;
      tufts.push(x, height(x, -y), -y, 0.6 + r() * 0.8, r() * 6.28);
    }
    // a covered grandstand behind the green, where the ground allows one
    let stand = null; {
      const F = H.fairway, l = F[F.length - 1], a0 = Math.atan2(my - l[1], mx - l[0]), L = 24, W = 8; let best = 99;
      for (let k = -9; k <= 9; k++) { const a = a0 + k * .13, dx = Math.cos(a), dy = Math.sin(a); let d = 6; while (d < 40 && sdGreen(mx + dx * d, my + dy * d) > -11.5) d += .5;
        let lo = 99, hi = -99, ok = true; for (let u = -6; u <= 6 && ok; u++) for (let v = 0; v <= 4; v++) { const x = mx + dx * (d + v * 2) - dy * u * 2, y = my + dy * (d + v * 2) + dx * u * 2, g = height(x, -y); lo = Math.min(lo, g); hi = Math.max(hi, g); if (sdLand(x, y) < 2.5 || sdBunk(x, y) > -1.5 || sdFair(x, y) > -5 || sdGreen(x, y) > -9 || g < 2) { ok = false; break; } }
        const cost = Math.abs(k) * .16 + Math.max(0, hi - lo - 1.2) * .5; if (ok && hi - lo < 4.5 && cost < best) { best = cost; stand = { x: mx + dx * d, z: -(my + dy * d), dx, dz: -dy, L, W, hi, lo }; } }
      if (stand) { const s = stand; s.uv = (x, z) => { const X = x - s.x, Z = z - s.z; return [X * s.dz * -1 + Z * s.dx, X * s.dx + Z * s.dz]; }; s.at = (u, v) => [s.x - s.dz * u + s.dx * v, s.z + s.dx * u + s.dz * v]; s.has = (x, z, m) => { const q = s.uv(x, z); return Math.abs(q[0]) < L / 2 + m && q[1] > -m && q[1] < W + m; };
        const clear = (A, m) => { for (let q = A.length; q--;) if (s.has(A[q].x, A[q].z, m)) A.splice(q, 1); }; clear(trees, 4.5); clear(bushes, 1.4); for (let q = tufts.length - 5; q >= 0; q -= 5) if (s.has(tufts[q], tufts[q + 2], .8)) tufts.splice(q, 5); }
    }
    const cell = 12, map = new Map();
    for (const t of trees) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = (Math.floor(t.x / cell) + a) * 4096 + Math.floor(t.z / cell) + b; (map.get(k) || map.set(k, []).get(k)).push(t); }
    const none = [], near = (x, z) => map.get(Math.floor(x / cell) * 4096 + Math.floor(z / cell)) || none;

    return {
      i, H, name: H.name, par: H.par, note: H.note, sky: H.sky, bounds: { X0, X1, Y0, Y1 }, ax, ay, nx, ny, h, gx, gy,
      height, grad, surface, near, hole, holeR, wind, base: 0, trees, bushes, tufts, stand, drop: H.drop, green: { x: mx, z: -my },
      sd: { land: sdLand, fair: sdFair, green: sdGreen, bunk: sdBunk, tee: sdTee },
      tee: { x: 0, z: 0, y: height(0, 0) }, aimAt: H.aim ? { x: H.aim[0], z: -H.aim[1] } : { x: hole.x, z: hole.z },
      yards: Math.round((H.aim ? Math.hypot(H.aim[0], H.aim[1]) + Math.hypot(H.aim[0] - pin[0], H.aim[1] - pin[1]) : Math.hypot(pin[0], pin[1])) * 1.09361)
    };
  }
  HOLES[2].lamp = [84, 494];
  G.Course = { HOLES, build, rng, noise, clamp, mix, ss };
})(typeof window === 'undefined' ? globalThis : window);
