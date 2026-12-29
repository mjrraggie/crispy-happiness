/* The crew. Bodies are scanned figures (Microsoft Rocketbox, MIT) re-cut and re-dyed from the trip photos.
   Every bone is solved in world space each frame: feet, hands, rod and oars all land where they should. */
(() => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
  const PARENT = { Pelvis: null, Spine: 'Pelvis', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' };
  for (const s of ['L_', 'R_']) {
    Object.assign(PARENT, { [s + 'Clavicle']: 'Spine2', [s + 'UpperArm']: s + 'Clavicle', [s + 'Forearm']: s + 'UpperArm', [s + 'Hand']: s + 'Forearm', [s + 'Thigh']: 'Pelvis', [s + 'Calf']: s + 'Thigh', [s + 'Foot']: s + 'Calf', [s + 'Toe0']: s + 'Foot' });
    for (const f of '01234') { PARENT[s + 'Finger' + f] = s + 'Hand'; PARENT[s + 'Finger' + f + '1'] = s + 'Finger' + f; PARENT[s + 'Finger' + f + '2'] = s + 'Finger' + f + '1'; }
  }
  const bin = (s, C) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new C(u.buffer); };
  function geo(d) {
    const [p, n, u, si, sw, ix] = d.d, qp = bin(p, Uint16Array), P = new Float32Array(d.n * 3), g = new T.BufferGeometry();
    for (let i = 0; i < P.length; i++) P[i] = d.lo[i % 3] + qp[i] / 65535 * (d.hi[i % 3] - d.lo[i % 3]);
    const N = bin(n, Int8Array), Nf = new Float32Array(N.length); for (let i = 0; i < N.length; i++) Nf[i] = N[i] / 127;
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(Nf, 3));
    g.setAttribute('uv', new T.BufferAttribute(bin(u, Uint16Array), 2, true));
    g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(bin(si, Uint8Array)), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(bin(sw, Uint8Array), 4, true));
    g.setIndex(new T.BufferAttribute(bin(ix, Uint16Array), 1)); g.boundingSphere = new T.Sphere(V(0, 1, 0), 3); return g;
  }
  // ---- hats and shades
  function capGeo(o) {
    const g = new T.BufferGeometry(), P = [], U = [], I = [], a = o.rx || .0835, b = o.rz || .111, h = o.h || .100, n = 36, m = 12;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const v = j / m, th = i / n * Math.PI * 2, p = o.trucker ? .66 : .56, r = Math.pow(Math.cos(v * Math.PI / 2), p), front = Math.max(0, Math.cos(th)), y = Math.sin(v * Math.PI / 2) * h * (1 + (o.trucker ? .16 : .05) * front);
      P.push(Math.sin(th) * a * r, y, Math.cos(th) * b * r); U.push(i / n, v * .5);
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function billGeo(o) {
    const P = [], U = [], I = [], a = (o.rx || .0835) * .985, b = (o.rz || .111) * .985, n = 28, m = 8, L = o.bill || .068, flat = o.flat || 0;
    for (const side of [0, 1]) for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const t = (i / n * 2 - 1), th = t * 1.18, v = j / m, ex = L * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), .55), x = Math.sin(th) * a * (1 + v * .03), z = Math.cos(th) * b + ex * v;
      P.push(x, -.002 - side * .003 - (1 - flat) * (x / a) ** 2 * .024 * v - v * .006 * (1 - flat), z); U.push(i / n, .55 + v * .42);
    }
    const w = n + 1, s = (m + 1) * w; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * w + i; I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); const q = k + s; I.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function capTex(o) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), W = 1024;
    x.fillStyle = o.color; x.fillRect(0, 0, W, 512);
    if (o.camo) { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 150; i++) { x.fillStyle = o.camo[i % o.camo.length]; const px = r() * W, py = r() * 512; x.beginPath(); for (let k = 0; k < 6; k++) x.ellipse(px + r() * 44, py + r() * 30, 10 + r() * 22, 8 + r() * 13, r() * 3, 0, 7); x.fill(); } }
    if (o.mesh) { x.fillStyle = o.mesh; x.fillRect(W * .19, 256, W * .62, 256); x.strokeStyle = 'rgba(255,255,255,.10)'; for (let i = W * .19; i < W * .81; i += 7) for (let j = 256; j < 512; j += 9) x.strokeRect(i, j, 5, 7); }
    x.globalAlpha = .06; for (let y = 0; y < 512; y += 3) { x.fillStyle = y % 6 ? '#000' : '#fff'; x.fillRect(0, y, W, 1.5); } x.globalAlpha = 1;
    x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 2; for (let k = 0; k < 6; k++) { const u = (k + .5) / 6 * W; x.beginPath(); x.moveTo(u, 256); x.lineTo(u, 512); x.stroke(); }
    for (let k = 0; k < 7; k++) { x.strokeStyle = 'rgba(0,0,0,.16)'; x.beginPath(); x.moveTo(0, 230 - k * 30); x.lineTo(W, 230 - k * 30); x.stroke(); }
    // front of the crown wraps the seam: draw the patch twice
    for (const cx of [0, W]) { x.save(); x.translate(cx, 420);
      if (o.patch === 'trout') { x.fillStyle = '#cdb489'; x.beginPath(); x.roundRect(-62, -44, 124, 84, 12); x.fill(); x.strokeStyle = '#5b452c'; x.lineWidth = 4; x.stroke(); x.fillStyle = '#5a4b30'; x.beginPath(); x.ellipse(-6, -2, 36, 12, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(26, -2); x.lineTo(46, -16); x.lineTo(42, -2); x.lineTo(46, 12); x.fill(); x.fillStyle = '#b8543a'; x.fillRect(-34, -4, 56, 4); }
      if (o.patch === 'word') { x.fillStyle = '#f2ead6'; x.font = '700 34px Arial,sans-serif'; x.textAlign = 'center'; x.fillText('MONTANA', 0, 8); x.fillRect(-84, 18, 168, 4); }
      if (o.patch === 'round') { x.fillStyle = '#d9d2c0'; x.beginPath(); x.arc(0, 0, 40, 0, 7); x.fill(); x.fillStyle = '#4a5138'; x.beginPath(); x.moveTo(-28, 14); x.lineTo(-8, -18); x.lineTo(4, -2); x.lineTo(14, -14); x.lineTo(30, 14); x.fill(); }
      x.restore(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function shades(o, prof) {
    const g = new T.Group(), P = [], I = [], U = [], n = 22, m = 6, R = .0665, h = o.h || .021;
    // one wrap: curved around the brow, open over the nose
    const lens = new T.MeshStandardMaterial({ color: o.lens, metalness: .75, roughness: .1, envMapIntensity: 1.5, side: T.DoubleSide }), fr = new T.MeshStandardMaterial({ color: o.frame, roughness: .35, metalness: .05 });
    if (o.round) for (const s of [-1, 1]) {
      const l = new T.Mesh(new T.SphereGeometry(.05, 20, 8, 0, 6.3, 0, .47).rotateX(Math.PI / 2).translate(0, 0, -.0445), lens); l.position.set(s * .0335, -.001, .03 + prof(.36) * Math.cos(.36) + .0075); l.rotation.y = s * .26; const r = new T.Mesh(new T.TorusGeometry(.0226, .0017, 8, 28), fr); r.position.copy(l.position); r.rotation.y = s * .26; g.add(l, r);
    } else for (const s of [-1, 1]) {
      const p = [], ix = [], lip = [];
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
        const u = i / n, a = .15 + u * 1.02, v = j / m * 2 - 1, tap = Math.pow(Math.sin(Math.min(1, .16 + u * 1.02) * Math.PI * .86 + .1), .5), y = v * h * tap * (v < 0 ? 1.05 : .82) + .002, rr = prof(a) + .0055 + (1 - v * v) * .0035;
        p.push(s * Math.sin(a) * rr, y, .03 + Math.cos(a) * rr);
      }
      const w = n + 1; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * w + i; ix.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); g.add(new T.Mesh(q, lens));
      const top = []; for (let i = 0; i <= n; i++) top.push(V(p[(m * w + i) * 3], p[(m * w + i) * 3 + 1], p[(m * w + i) * 3 + 2])); for (let j = m; j >= 0; j--) top.push(V(p[(j * w + n) * 3], p[(j * w + n) * 3 + 1], p[(j * w + n) * 3 + 2])); for (let i = n; i >= 0; i--) top.push(V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
      g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(top, true), 60, .0021, 6, true), fr));
    }
    for (const s of [-1, 1]) { const e = a => { const r = prof(a) + .004; return [Math.sin(a) * r * s, .03 + Math.cos(a) * r]; }, [x0, z0] = e(o.round ? .74 : 1.12), [x1, z1] = e(1.35), [x2, z2] = e(1.8); g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(x0, .005, z0), V(x1, .006, z1), V(x2, .004, z2), V(x2 * .98, -.012, z2 - .02)]), 14, o.round ? .0015 : .0027, 6), fr)); }
    g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(-.0125, .006, .037 + prof(.12)), V(0, .009, .038 + prof(0)), V(.0125, .006, .037 + prof(.12))]), 8, .002, 6), fr)); return g;
  }
  BH.CREW = [
    { id: 'beard', name: 'Red', line: 'Grey hoodie, blue mirrors', cap: { color: '#3b3c3f', patch: 'trout', flat: 1, bill: .072 }, shades: { lens: '#2f86d8', frame: '#f1f1ee' } },
    { id: 'hood', name: 'Dutch', line: 'Trout-cowboy sun hoodie', shades: { lens: '#1a1c1f', frame: '#121212', round: 1 }, hood: 1 },
    { id: 'black', name: 'Deacon', line: 'Olive cap, first-light coffee', cap: { color: '#585b3f', patch: 'round' }, shades: { lens: '#28323c', frame: '#1a1a1a', round: 1 } },
    { id: 'red', name: 'Tank', line: 'Big arms, soft hands', cap: { color: '#a98f63', mesh: '#1e1c1a', patch: 'word', trucker: 1 }, shades: { lens: '#5a4a2c', frame: '#26221e' } },
    { id: 'camo', name: 'Ghost', line: 'Snow-camo hood, black wraps', shades: { lens: '#17191c', frame: '#0c0c0c' }, hood: 1 },
    { id: 'guide', name: 'Boone', line: 'Your guide. Barefoot, always.', cap: { color: '#3e4a2e', camo: ['#5d6a40', '#2b3320', '#79805a', '#414b2c'], trucker: 1, mesh: '#3a3524', patch: 'round' }, guide: 1 }];
  let BONES, KIDS;
  const X1 = V(1, 0, 0), t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q(), m1 = new T.Matrix4();
  const basis = (x, y, z, q) => q.setFromRotationMatrix(m1.makeBasis(x, y, z));
  // rotation taking the frame (a,b) to (c,d); a/c exact, b/d as near as possible
  const A = V(), B = V(), C = V(), qa = Q(), qb = Q();
  const frame = (a, b, q) => { A.copy(a).normalize(); C.crossVectors(A, b).normalize(); B.crossVectors(C, A); return basis(A, B, C, q); };
  const between = (a, b, c, d, q) => { frame(a, b, qa); frame(c, d, qb); return q.copy(qb).multiply(qa.invert()); };

  class Person {
    constructor(def, assets) {
      this.def = def; const [js, tb, tbn, th, thn] = assets, root = this.root = new T.Group();
      this.rest = {}; BONES.forEach(b => this.rest[b[0]] = V(b[1], b[2], b[3])); this.bone = {}; const bones = BONES.map(b => { const o = new T.Bone(); o.position.set(b[1], b[2], b[3]); root.add(o); this.bone[b[0]] = o; return o; });
      const inv = BONES.map(b => new T.Matrix4().makeTranslation(-b[1], -b[2], -b[3])); this.skel = new T.Skeleton(bones, inv); this.R = {}; this.W = {}; BONES.forEach(b => { this.R[b[0]] = Q(); this.W[b[0]] = V(b[1], b[2], b[3]); });
      const mk = (g, map, nm, ns, r) => { const m = new T.SkinnedMesh(g, new T.MeshStandardMaterial({ map, normalMap: nm, normalScale: new T.Vector2(ns, ns), roughness: r, metalness: 0, envMapIntensity: .9 })); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.bind(this.skel, new T.Matrix4()); root.add(m); return m; };
      this.body = mk(geo(js.b), tb, tbn, 1, .86); this.body.material.side = T.DoubleSide; this.body.material.shadowSide = T.FrontSide; this.head = mk(geo(js.h), th, thn, .8, .6);
      const hat = this.hat = new T.Group(); root.add(hat);
      if (def.cap) {
        const t = capTex(def.cap), m = new T.MeshStandardMaterial({ map: t, roughness: .92, side: T.DoubleSide }), c = new T.Group(), a = new T.Mesh(capGeo(def.cap), m), b = new T.Mesh(billGeo(def.cap), m); c.add(a, b, new T.Mesh(new T.SphereGeometry(.007, 10, 6).scale(1, .6, 1).translate(0, (def.cap.trucker ? .1 : .099), 0), m));
        c.traverse(o => { o.castShadow = true; }); c.position.set(0, 1.701, .012); c.rotation.x = -.10; hat.add(c);
      }
      if (def.shades) { const s = shades(def.shades, this.profile(1.688)); s.position.set(0, 1.688, .006); s.rotation.x = .04; s.scale.setScalar(def.hood ? 1.0 : 1.0); hat.add(s); this.shades = s; }
      // hand frames from the rest pose
      this.hand = {}; for (const s of ['L_', 'R_']) { const w = this.rest[s + 'Hand'], i = this.rest[s + 'Finger1'], p = this.rest[s + 'Finger4'], mid = this.rest[s + 'Finger2'], grip = i.clone().sub(p).normalize(), fing = mid.clone().sub(w); fing.addScaledVector(grip, -fing.dot(grip)).normalize(); const palm = V().crossVectors(grip, fing).multiplyScalar(s === 'L_' ? -1 : 1).normalize();
        this.hand[s] = { grip, fing, palm, off: fing.clone().multiplyScalar(.082).addScaledVector(palm, .026).addScaledVector(grip, .004) }; }
      this.curl = { L_: .5, R_: .5 }; this.t = Math.random() * 9;
      this.pose = { hip: V(0, .9, 0), hipQ: Q(), chest: Q(), look: null, headQ: Q(), footL: { p: V(.13, 0, .03), yaw: .15 }, footR: { p: V(-.13, 0, -.02), yaw: -.2 }, L: { p: V(.35, .9, .2), grip: V(0, 1, 0), palm: V(-1, 0, 0), pole: V(.5, -1, -.4), curl: .4, free: 1 }, R: { p: V(-.35, .9, .2), grip: V(0, 1, 0), palm: V(1, 0, 0), pole: V(-.5, -1, -.4), curl: .4, free: 1 }, breathe: 1 };
    }
    profile(y0) { // how far the face stands out at eye level, by angle
      const p = this.head.geometry.attributes.position, n = 26, a = new Float32Array(n).fill(.05); for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs(y - y0) > .016) continue; const x = Math.abs(p.getX(i)), z = p.getZ(i) - .03, r = Math.hypot(x, z), k = Math.round(Math.atan2(x, z) / 2 * n); if (r < .1 && k < n) for (let q = Math.max(0, k - 2); q <= Math.min(n - 1, k + 2); q++) a[q] = Math.max(a[q], Math.min(r, .094)); }
      const b = a.map((v, i) => (a[Math.max(0, i - 1)] + v * 2 + a[Math.min(n - 1, i + 1)]) / 4); return an => { const f = Math.min(n - 1.001, an / 2 * n), i = f | 0; return b[i] + (b[i + 1] - b[i]) * (f - i); };
    }
    gripPoint(s, out) { const h = this.hand[s]; return out.copy(h.off).applyQuaternion(this.R[s + 'Hand']).add(this.W[s + 'Hand']); }
    child(n, q) { const p = PARENT[n], r = this.rest; this.W[n].copy(r[n]).sub(r[p]).applyQuaternion(this.R[p]).add(this.W[p]); if (q) this.R[n].copy(q); }
    limb(a, b, c, target, pole, out) { // two-bone reach, in the figure's own space
      const r = this.rest, l1 = r[a].distanceTo(r[b]), l2 = r[b].distanceTo(r[c]), S = this.W[a], d = t1.copy(target).sub(S); let L = d.length(); const mx = (l1 + l2) * .998; if (L > mx) { d.multiplyScalar(mx / L); L = mx; } if (L < .12) { L = .12; }
      const dir = d.normalize(), ca = T.MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca), pl = t2.copy(pole); pl.addScaledVector(dir, -pl.dot(dir)).normalize();
      const elbow = t3.copy(S).addScaledVector(dir, ca * l1).addScaledVector(pl, sa * l1), wrist = t4.copy(S).addScaledVector(dir, L);
      const ra = V().copy(r[b]).sub(r[a]), rb = V().copy(r[c]).sub(r[b]), bend = V().copy(out.restPole);
      between(ra, bend, V().copy(elbow).sub(S), pl, this.R[a]); this.W[b].copy(elbow); between(rb, bend, V().copy(wrist).sub(elbow), pl, this.R[b]); this.W[c].copy(wrist);
    }
    update(dt) {
      const P = this.pose, R = this.R, W = this.W, r = this.rest, B = this.bone; this.t += dt; const br = Math.sin(this.t * 1.5) * .006 * P.breathe;
      W.Pelvis.copy(P.hip); R.Pelvis.copy(P.hipQ);
      // chest rotation is shared along the spine
      q1.copy(P.hipQ).slerp(P.chest, .3); this.child('Spine', q1); q1.copy(P.hipQ).slerp(P.chest, .68); this.child('Spine1', q1); q2.setFromAxisAngle(X1, -br * 2); q1.copy(P.chest).multiply(q2); this.child('Spine2', q1);
      q1.copy(P.chest).slerp(P.headQ, .45); this.child('Neck', q1); this.child('Head', P.headQ);
      for (const s of ['L_', 'R_']) {
        const H = P[s[0]], h = this.hand[s], F = s === 'L_' ? P.footL : P.footR, sg = s === 'L_' ? 1 : -1;
        // hand orientation, then where the wrist has to be
        const hq = this.hq || (this.hq = Q()); if (!H.free) between(h.grip, h.palm, H.grip, H.palm, hq);
        const c0 = R.Spine2; this.child(s + 'Clavicle', c0); const wt = V(); if (H.free) wt.copy(H.p); else wt.copy(H.p).sub(V().copy(h.off).applyQuaternion(hq));
        // the shoulder blade follows a high or long reach
        this.child(s + 'UpperArm', c0); const up = t1.copy(wt).sub(W[s + 'UpperArm']), hi = T.MathUtils.clamp(up.y * .9 + .05, -.1, .5), fw = T.MathUtils.clamp(up.dot(t2.set(0, 0, 1).applyQuaternion(c0)) * .55, -.12, .3);
        q1.setFromAxisAngle(t2.set(0, 0, 1), sg * hi * .8); q2.setFromAxisAngle(t2.set(0, 1, 0), -sg * fw * .8); R[s + 'Clavicle'].copy(c0).multiply(q2).multiply(q1); this.child(s + 'UpperArm', c0);
        this.limb(s + 'UpperArm', s + 'Forearm', s + 'Hand', wt, H.pole, { restPole: V(sg * .2, -.35, -1) });
        if (H.free) R[s + 'Hand'].copy(R[s + 'Forearm']).multiply(q1.setFromAxisAngle(t2.set(0, 0, 1), sg * (H.flex || .12))); else {
          R[s + 'Hand'].copy(hq); // roll the forearm most of the way with the hand
          const ax = t1.copy(W[s + 'Hand']).sub(W[s + 'Forearm']).normalize(); q1.copy(hq).multiply(q2.copy(R[s + 'Forearm']).invert()); const pr = q1.x * ax.x + q1.y * ax.y + q1.z * ax.z; let an = 2 * Math.atan2(pr, q1.w); if (an > Math.PI) an -= 2 * Math.PI; if (an < -Math.PI) an += 2 * Math.PI; q2.setFromAxisAngle(ax, an * .5); R[s + 'Forearm'].premultiply(q2);
        }
        const cu = this.curl[s] += ((H.curl == null ? .9 : H.curl) - this.curl[s]) * Math.min(1, dt * 14), ax = V().crossVectors(h.fing, h.palm).normalize();
        for (const f of '1234') { const k = s + 'Finger' + f, w = cu * (f === '1' && H.point ? .25 : 1); this.child(k); R[k].copy(R[s + 'Hand']).multiply(q1.setFromAxisAngle(ax, w * 1.25)); this.child(k + '1'); R[k + '1'].copy(R[k]).multiply(q1.setFromAxisAngle(ax, w * 1.45)); this.child(k + '2'); R[k + '2'].copy(R[k + '1']).multiply(q1.setFromAxisAngle(ax, w * .9)); }
        { const k = s + 'Finger0', ta = V().copy(h.fing).multiplyScalar(.75).addScaledVector(h.grip, .25).normalize(); this.child(k); R[k].copy(R[s + 'Hand']).multiply(q1.setFromAxisAngle(ta, sg * -cu * (H.thumb == null ? .55 : H.thumb))); this.child(k + '1'); R[k + '1'].copy(R[k]).multiply(q1.setFromAxisAngle(V().copy(h.grip), -sg * cu * .5)); this.child(k + '2'); R[k + '2'].copy(R[k + '1']).multiply(q1.setFromAxisAngle(V().copy(h.grip), -sg * cu * .6)); }
        // legs
        this.child(s + 'Thigh'); const an = V(0, .102 - (F.lift || 0) * 0, 0).add(F.p), kp = V(Math.sin(F.yaw) + sg * (F.out || .12), F.kneeUp || .1, Math.cos(F.yaw)); this.limb(s + 'Thigh', s + 'Calf', s + 'Foot', an, kp, { restPole: V(sg * .12, 0, 1) });
        q1.setFromAxisAngle(t2.set(0, 1, 0), F.yaw - sg * .16); if (F.pitch) q1.multiply(q2.setFromAxisAngle(X1, F.pitch)); R[s + 'Foot'].copy(q1); this.child(s + 'Toe0', q1); if (F.toe) R[s + 'Toe0'].multiply(q2.setFromAxisAngle(X1, F.toe));
      }
      for (const n in B) { B[n].position.copy(W[n]); B[n].quaternion.copy(R[n]); }
      this.hat.quaternion.copy(R.Head); this.hat.position.copy(r.Head).negate().applyQuaternion(R.Head).add(W.Head);
    }
  }
  BH.People = {
    async load(get, ids) { BONES = BONES || await get.json('assets/crew/bones.json'); const out = {}; await Promise.all(ids.map(async id => { const d = BH.CREW.find(c => c.id === id), p = 'assets/crew/' + id; out[id] = new Person(d, await Promise.all([get.json(p + '.json'), get.tex(p + '_b.jpg', 1), get.tex(p + '_bn.jpg', 0), get.tex(p + '_h.jpg', 1), get.tex(p + '_hn.jpg', 0)])); })); return out; }, Person
  };
})();
