/* Ball flight, bounce, roll and hole capture. Metres, seconds, radians. y is up, the hole lies toward -z.
   Drag and lift coefficients were fitted to published TrackMan PGA Tour averages, driver to pitching wedge. */
(function (G) {
  const YD = 1.09361, MPH = 2.23694, DEG = Math.PI / 180, g = 9.81;
  const R = 0.02135, M = 0.04593, AREA = Math.PI * R * R, RHO = 1.204, KA = 0.5 * RHO * AREA / M;
  const A = { cd0: 0.22, cdS: 0.2956, cdV: 0.0391, cl: 0.4813, clP: 0.398, decay: 21.4, vRef: 42.5 };

  // ball speed mph, launch deg, spin rpm
  const BAG = [
    { id: 'DR', name: 'Driver', mph: 167, la: 10.9, rpm: 2686, kind: 'wood', loft: 10, len: 1.14 },
    { id: '3W', name: '3 wood', mph: 158, la: 9.2, rpm: 3655, kind: 'wood', loft: 15, len: 1.09 },
    { id: 'HY', name: 'Hybrid', mph: 146, la: 10.2, rpm: 4437, kind: 'wood', loft: 19, len: 1.02 },
    { id: '4i', name: '4 iron', mph: 137, la: 11, rpm: 4836, kind: 'iron', loft: 23, len: .98 },
    { id: '5i', name: '5 iron', mph: 132, la: 12.1, rpm: 5361, kind: 'iron', loft: 26, len: .965 },
    { id: '6i', name: '6 iron', mph: 127, la: 14.1, rpm: 6231, kind: 'iron', loft: 30, len: .95 },
    { id: '7i', name: '7 iron', mph: 120, la: 16.3, rpm: 7097, kind: 'iron', loft: 34, len: .94 },
    { id: '8i', name: '8 iron', mph: 115, la: 18.1, rpm: 7998, kind: 'iron', loft: 38, len: .93 },
    { id: '9i', name: '9 iron', mph: 109, la: 20.4, rpm: 8647, kind: 'iron', loft: 42, len: .92 },
    { id: 'PW', name: 'Pitching wedge', mph: 102, la: 24.2, rpm: 9304, kind: 'wedge', loft: 46, len: .91 },
    { id: 'GW', name: 'Gap wedge', mph: 94, la: 27, rpm: 9700, kind: 'wedge', loft: 51, len: .91 },
    { id: 'SW', name: 'Sand wedge', mph: 85, la: 30.5, rpm: 10000, kind: 'wedge', loft: 56, len: .91 },
    { id: 'LW', name: 'Lob wedge', mph: 76, la: 37, rpm: 10200, kind: 'wedge', loft: 60, len: .91 },
    { id: 'PT', name: 'Putter', mph: 0, la: 0, rpm: 0, kind: 'putter', loft: 3, len: 0.88 }
  ];

  // roll: rolling deceleration m/s2. rest: bounce liveliness. mu: grip. give: how much the turf deforms
  const SURF = {
    green: { roll: 0.52, rest: 0.92, mu: 0.42, give: 1.0, label: 'Green' },
    fringe: { roll: 0.95, rest: 0.95, mu: 0.4, give: 1.0, label: 'Fringe' },
    fairway: { roll: 1.25, rest: 1.0, mu: 0.4, give: 0.85, label: 'Fairway' },
    tee: { roll: 1.1, rest: 1.0, mu: 0.4, give: 0.85, label: 'Tee' },
    rough: { roll: 3.4, rest: 0.72, mu: 0.5, give: 1.1, label: 'Rough' },
    deep: { roll: 6.2, rest: 0.45, mu: 0.6, give: 1.3, label: 'Deep rough' },
    bunker: { roll: 9, rest: 0.16, mu: 0.7, give: 1.9, label: 'Bunker' },
    straw: { roll: 5, rest: 0.6, mu: 0.55, give: 1.0, label: 'Pine straw' },
    path: { roll: 1.7, rest: 1.35, mu: 0.3, give: 0.1, label: 'Cart path' },
    water: { roll: 9, rest: 0, mu: 1, give: 0, label: 'Water' }
  };

  // what a lie does to a full strike
  const LIE = {
    tee: { speed: 1, spin: 1, err: 1, win: 1 },
    fairway: { speed: 1, spin: 1, err: 1, win: 1 },
    fringe: { speed: 1, spin: 1, err: 1, win: 1 },
    green: { speed: 1, spin: 1, err: 1, win: 1 },
    rough: { speed: 0.95, spin: 0.68, err: 1.25, win: 0.85 },
    deep: { speed: 0.84, spin: 0.5, err: 1.7, win: 0.7 },
    bunker: { speed: 0.87, spin: 0.85, err: 1.4, win: 0.75 },
    straw: { speed: 0.92, spin: 0.7, err: 1.35, win: 0.8 },
    path: { speed: 0.97, spin: 0.8, err: 1.4, win: 0.8 }
  };
  function lieFor(surface, club) {
    const l = Object.assign({}, LIE[surface] || LIE.fairway);
    if (surface === 'tee' || surface === 'fairway' || surface === 'fringe' || surface === 'green') {
      if (club.id === 'DR' && surface !== 'tee') { l.speed = 0.94; l.win = 0.7; l.err = 1.4; }
      return l;
    }
    if (club.kind === 'wood') { l.speed *= 0.86; l.win *= 0.85; }
    else if (club.loft < 30) l.speed *= 0.93;
    if (surface === 'bunker' && club.kind === 'wedge') { l.speed = 0.9; l.win = 0.9; }
    return l;
  }

  /* shot: {club, power, aim, dirErr, curve, shape, height, strike, lie, slopeUp, slopeSide}
     shape -1 draw .. 1 fade. height -1 low .. 1 high. Angles in degrees except aim. */
  function launch(s) {
    const c = s.club, k = s.strike || { speed: 1, la: 1, spin: 1 }, lie = s.lie || LIE.fairway;
    const p = Math.max(0.004, s.power), pf = p <= 1 ? Math.sqrt(p) : Math.sqrt(1 + (p - 1) * 0.6);
    const h = s.height || 0;
    const v = c.mph / MPH * pf * lie.speed * k.speed * (h < 0 ? 1 + 0.02 * h : 1 - 0.03 * h);
    let la = c.la * (h < 0 ? 1 + 0.42 * h : 1 + 0.25 * h) * k.la + (h > 0 ? 3 * h : 0) + (s.slopeUp || 0) * 0.6;
    la = Math.max(2, Math.min(62, la)) * DEG;
    const w = c.rpm * Math.PI / 30 * pf * lie.spin * k.spin * (h < 0 ? 1 + 0.45 * h : 1 + 0.25 * h);
    const tilt = Math.max(-40, Math.min(40, (s.shape || 0) * 13 + (s.curve || 0) + (s.slopeSide || 0) * 0.7)) * DEG;
    const a = s.aim + ((s.dirErr || 0) + (s.startOff || 0)) * DEG;
    const fx = Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = Math.sin(a);
    return {
      v: [fx * v * Math.cos(la), v * Math.sin(la), fz * v * Math.cos(la)],
      w: [rx * w * Math.cos(tilt), -w * Math.sin(tilt), rz * w * Math.cos(tilt)],
      speed: v, la: la / DEG, rpm: w * 30 / Math.PI
    };
  }

  // Flies one ball to a stop. World: height, grad, surface, wind, hole, holeR, near(x,z)
  function simulate(world, from, shot, o) {
    o = o || {};
    const dt = o.dt || 0.004, out = [], ev = [], wind = o.calm ? [0, 0] : world.wind;
    let [x, y, z] = from, vx, vy, vz, wx, wy, wz, roll = false, L = null;
    if (shot.putt != null) {
      const a = shot.aim + (shot.dirErr || 0) * DEG, v = shot.putt;
      vx = Math.sin(a) * v; vz = -Math.cos(a) * v; vy = 0; wx = wy = wz = 0; roll = true;
    } else {
      L = launch(shot); [vx, vy, vz] = L.v; [wx, wy, wz] = L.w; y += 0.005;
    }
    const H = world.hole, HR = world.holeR;
    let t = 0, next = 0, apex = 0, carry = null, res = 'rest', inCup = false, leaf = null, pinHit = false, slow = 0, skid = 0;
    const x0 = x, z0 = z, y0 = y, max = o.maxT || 45;
    const rec = () => { while (t >= next) { out.push(x, y, z); next += 1 / 60; } };
    const add = (type, d) => ev.push(Object.assign({ type, t, x, y, z }, d));
    rec();
    while (t < max) {
      t += dt;
      const px = x, pz = z, py = y;
      if (!roll) {
        const hh = Math.max(0.3, y - world.base), wf = Math.min(1.35, Math.pow(hh / 10, 0.16));
        const ux = vx - wind[0] * wf, uz = vz - wind[1] * wf, u = Math.hypot(ux, vy, uz) + 1e-6;
        const w = Math.hypot(wx, wy, wz) + 1e-9, S = R * w / u;
        const cd = A.cd0 + A.cdS * Math.min(S, 0.8) + A.cdV * Math.max(0, 1 - u / A.vRef), cl = Math.min(0.42, A.cl * Math.pow(S, A.clP));
        const kd = KA * cd * u, kl = KA * cl * u / w;
        const lx = wy * uz - wz * vy, ly = wz * ux - wx * uz, lz = wx * vy - wy * ux;
        vx += (-kd * ux + kl * lx) * dt; vy += (-kd * vy + kl * ly - g) * dt; vz += (-kd * uz + kl * lz) * dt;
        const de = 1 - dt / A.decay; wx *= de; wy *= de; wz *= de;
        x += vx * dt; y += vy * dt; z += vz * dt;
        if (y - y0 > apex) apex = y - y0;
        // trees: canopy drags, trunk knocks down
        if (!o.noTrees && world.near) for (const T of world.near(x, z)) {
          const dx = x - T.x, dz = z - T.z, d = Math.hypot(dx, dz), ty = y - T.y;
          if (ty > 0 && d < T.trunk + R && ty < T.h * 0.7) {
            const nx = dx / d, nz = dz / d, vn = vx * nx + vz * nz;
            if (vn < 0) { vx -= 1.45 * vn * nx; vz -= 1.45 * vn * nz; vx *= 0.6; vz *= 0.6; vy *= 0.6; add('trunk', { v: Math.abs(vn) }); }
          }
          const cy = (ty - T.cy) / T.ch;
          if ((d / T.r) ** 2 + cy * cy < 1) {
            const q = Math.exp(-3.4 * dt); vx *= q; vy *= q; vz *= q; wx *= q; wy *= q; wz *= q;
            if (leaf !== T) { leaf = T; add('leaf', { v: Math.hypot(vx, vy, vz) }); }
          }
        }
        // flagstick
        if (!pinHit && !o.stopAtGround && y - H.y < 2.3 && y > H.y) {
          const sx = x - px, sz = z - pz, l2 = sx * sx + sz * sz + 1e-12;
          const q = Math.max(0, Math.min(1, ((H.x - px) * sx + (H.z - pz) * sz) / l2));
          const nx = px + sx * q - H.x, nz = pz + sz * q - H.z, d = Math.hypot(nx, nz);
          if (d < R + 0.012) {
            pinHit = true; const sp = Math.hypot(vx, vz), off = d / (R + 0.012);
            const ix = d > 1e-4 ? nx / d : -vx / sp, iz = d > 1e-4 ? nz / d : -vz / sp, vn = vx * ix + vz * iz;
            vx = (vx - 1.25 * vn * ix) * (0.25 + 0.6 * off); vz = (vz - 1.25 * vn * iz) * (0.25 + 0.6 * off); vy *= 0.7;
            wx *= 0.3; wz *= 0.3; add('pin', { v: sp });
          }
        }
        const gy = world.height(x, z);
        if (gy < 0 && y <= 0) { y = 0; res = 'water'; add('splash', { v: Math.hypot(vx, vy, vz) }); if (carry === null) carry = Math.hypot(x - x0, z - z0); rec(); break; }
        if (y <= gy + R && gy >= -0.2) {
          if (carry === null) carry = Math.hypot(x - x0, z - z0);
          y = gy + R;
          const sName = world.surface(x, z), sf = SURF[sName];
          if (o.stopAtGround) { add('land', { surface: sName }); rec(); break; }
          const [gx, gz] = world.grad(x, z), nl = Math.hypot(gx, 1, gz);
          let nx = -gx / nl, ny = 1 / nl, nz = -gz / nl;
          const v = Math.hypot(vx, vy, vz), vn0 = vx * nx + vy * ny + vz * nz;
          if (Math.hypot(x - H.x, z - H.z) < HR * 0.85 && v < 14) { inCup = true; add('slam', { v }); }
          if (inCup) { res = 'holed'; break; }
          if (vn0 < 0) {
            // turf dents under a fast ball, which tips the effective surface back toward the player (after Penner)
            let tx = vx - vn0 * nx, ty = vy - vn0 * ny, tz = vz - vn0 * nz, tl = Math.hypot(tx, ty, tz);
            if (tl > 0.01) {
              const inc = Math.atan2(tl, -vn0) / DEG, th = Math.min(28, 15.4 * (v / 18.6) * (inc / 44.4) * sf.give) * DEG;
              const c = Math.cos(th), s = Math.sin(th);
              nx = nx * c - tx / tl * s; ny = ny * c - ty / tl * s; nz = nz * c - tz / tl * s;
            }
            const vn = -(vx * nx + vy * ny + vz * nz);
            tx = vx + vn * nx; ty = vy + vn * ny; tz = vz + vn * nz;
            const e = (vn < 20 ? 0.51 - 0.0375 * vn + 0.000903 * vn * vn : 0.12) * sf.rest;
            // slip speed of the contact patch: v_t + w x (-R n)
            const cx = tx - R * (wy * nz - wz * ny), cy = ty - R * (wz * nx - wx * nz), cz = tz - R * (wx * ny - wy * nx);
            const cs = Math.hypot(cx, cy, cz), J = Math.min(sf.mu * (1 + e) * Math.max(vn, 0), 2 / 7 * cs);
            if (cs > 1e-5) {
              const jx = -cx / cs * J, jy = -cy / cs * J, jz = -cz / cs * J;
              tx += jx; ty += jy; tz += jz;
              const q = -2.5 / R; // dw = (r x J)/I, r = -R n
              wx += q * (ny * jz - nz * jy); wy += q * (nz * jx - nx * jz); wz += q * (nx * jy - ny * jx);
            }
            vx = tx + nx * e * vn; vy = ty + ny * e * vn; vz = tz + nz * e * vn;
            const up = (vx * -gx + vy + vz * -gz) / nl;
            add('bounce', { surface: sName, v: -vn0 });
            if (up < 0.42 || sName === 'bunker' && up < 1.2) {
              roll = true; skid = 1;
              // leftover spin settles into roll: v = 5/7 v + 2/7 wR
              const rx = R * (wz * -1) * -1, kx = -wz * R, kz = wx * R; void rx;
              vx = vx * 5 / 7 + kx * 2 / 7; vz = vz * 5 / 7 + kz * 2 / 7; vy = 0;
              add('roll', { surface: sName });
            }
          }
        }
      } else {
        const sName = world.surface(x, z), sf = SURF[sName], [gx, gz] = world.grad(x, z);
        const v = Math.hypot(vx, vz), sl = Math.hypot(gx, gz), dec = sf.roll * (sf.roll > 2 ? 1 + 0.05 * v : 1);
        const ax = -g * 5 / 7 * gx / (1 + sl * sl), az = -g * 5 / 7 * gz / (1 + sl * sl), as = Math.hypot(ax, az);
        if (v < 0.035 && as <= dec * 1.02) { if (++slow > 3) { rec(); break; } }
        if (v > 1e-4) { const f = Math.min(v, dec * dt) / v; vx -= vx * f; vz -= vz * f; }
        vx += ax * dt; vz += az * dt; x += vx * dt; z += vz * dt;
        const ny = world.height(x, z) + R, free = y + vy * dt - g * dt * dt;
        if (ny < 0.0 + R * 0.5) { y = 0; res = 'water'; add('splash', { v }); rec(); break; }
        if (free > ny + 0.12) { roll = false; vy = (ny - y) / dt * 0; }
        else { vy = (ny - y) / dt; if (Math.abs(vy) > 8) vy = 0; y = ny; }
        // the hole
        const hx = x - H.x, hz = z - H.z, d = Math.hypot(hx, hz);
        if (d < HR && !inCup) {
          const sx = x - px, sz = z - pz, l = Math.hypot(sx, sz) + 1e-9, off = Math.abs((H.x - px) * sz - (H.z - pz) * sx) / l;
          const q = Math.min(1, off / HR), sp = Math.hypot(vx, vz);
          const cap = (q < 0.35 ? 2.3 : 1.63) * (HR / 0.054) ** 0.5 * Math.sqrt(1 - q * q * 0.985);
          if (sp < cap) { inCup = true; res = 'holed'; add('drop', { v: sp }); rec(); break; }
          inCup = true; // one look per pass
          const side = Math.sign((H.x - px) * sz - (H.z - pz) * sx) || 1, turn = side * -1 * Math.min(1.1, 1.3 * q * cap / sp + 0.15 * q);
          const c = Math.cos(turn), s = Math.sin(turn), k = 0.72;
          [vx, vz] = [(vx * c - vz * s) * k, (vx * s + vz * c) * k]; add('lip', { v: sp });
        } else if (d > HR * 1.6) inCup = false;
      }
      rec();
    }
    out.push(x, y, z);
    return {
      path: out, events: ev, result: res, end: [x, y, z], carry: carry || 0, apex, time: t, launch: L,
      total: Math.hypot(x - x0, z - z0)
    };
  }

  // Start-line offset that brings a shaped shot back to the aim line in still air
  function shapeOffset(world, from, shot) {
    if (!shot.shape && !shot.slopeSide) return 0;
    let off = 0;
    for (let i = 0; i < 2; i++) {
      const r = simulate(world, from, Object.assign({}, shot, { startOff: off, dirErr: 0, curve: 0, strike: null }), { calm: 1, noTrees: 1, stopAtGround: 1, dt: 0.016 });
      const dx = r.end[0] - from[0], dz = r.end[2] - from[2];
      off -= (Math.atan2(dx, -dz) - shot.aim) / DEG;
      off = Math.max(-25, Math.min(25, off));
    }
    return off;
  }

  const flat = { height: () => 0, grad: () => [0, 0], surface: () => 'fairway', wind: [0, 0], hole: { x: 0, y: 0, z: 1e5 }, holeR: 0.05, base: 0 };
  for (const c of BAG) if (c.mph) {
    const s = { club: c, power: 1, aim: 0 };
    c.carry = simulate(flat, [0, R, 0], s, { stopAtGround: 1 }).carry;
    c.total = simulate(flat, [0, R, 0], s).total;
  }

  const puttSpeed = d => Math.sqrt(2 * SURF.green.roll * d);
  G.Phys = { YD, MPH, DEG, R, BAG, SURF, LIE, lieFor, launch, simulate, shapeOffset, puttSpeed, flat };
})(typeof window === 'undefined' ? globalThis : window);
