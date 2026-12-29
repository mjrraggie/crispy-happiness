/* Rod, reel, line and flies. The line on the water is a real rope: each foot of it rides the current under it,
   so drag, bellies and mends come from the river rather than from a script. */
(() => {
  const T = THREE, { lerp, clamp, ss, damp, river: R } = BH, V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V();
  class Tube { // a thin tube rebuilt every frame, never thinner than about a pixel
    constructor(n, k, mat, rad) { this.n = n; this.k = k; this.rad = rad; const g = this.g = new T.BufferGeometry(), I = []; this.P = new Float32Array(n * k * 3); this.N = new Float32Array(n * k * 3); g.setAttribute('position', new T.BufferAttribute(this.P, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(this.N, 3).setUsage(T.DynamicDrawUsage)); for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) { const a = i * k + j, b = i * k + (j + 1) % k; I.push(a, a + k, b, b, a + k, b + k); } g.setIndex(I); this.mesh = new T.Mesh(g, mat); this.mesh.frustumCulled = false; }
    set(pts, eye, px) { const { n, k, P, N } = this; for (let i = 0; i < n; i++) { const p = pts[i]; a1.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]); if (a1.lengthSq() < 1e-10) a1.set(0, 1, 0); a1.normalize(); a2.copy(Math.abs(a1.y) > .95 ? a3.set(1, 0, 0) : UP).cross(a1).normalize(); a3.copy(a1).cross(a2); const r = Math.max(this.rad(i / (n - 1)), p.distanceTo(eye) * px); for (let j = 0; j < k; j++) { const t = j / k * 6.2832, c = Math.cos(t), s = Math.sin(t), q = (i * k + j) * 3; for (let m = 0; m < 3; m++) { const e = m === 0 ? a2.x * c + a3.x * s : m === 1 ? a2.y * c + a3.y * s : a2.z * c + a3.z * s; N[q + m] = e; P[q + m] = (m === 0 ? p.x : m === 1 ? p.y : p.z) + e * r; } } } this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true; }
  }
  const NR = 26, NL = 44, LEN = 2.62, HAND = .19;
  class Rod {
    constructor() {
      this.root = new T.Group(); this.pts = Array.from({ length: NR }, () => V()); this.tip = V(); this.guide = V(); const M = o => new T.MeshStandardMaterial(o);
      this.blank = new Tube(NR, 7, M({ color: '#23302a', roughness: .28, metalness: .25 }), u => lerp(.0052, .0011, Math.pow(u, .8))); this.root.add(this.blank.mesh); this.blank.mesh.castShadow = true;
      const h = this.handle = new T.Group(), cork = M({ color: '#c79a63', roughness: .85 }), al = M({ color: '#8c9297', metalness: .85, roughness: .32 }), dk = M({ color: '#26292c', metalness: .6, roughness: .4 }); const add = (g, m, y, r) => { const o = new T.Mesh(g, m); o.position.y = y || 0; if (r) o.rotation.set(...r); o.castShadow = true; h.add(o); return o; };
      add(new T.LatheGeometry([[.006, .075], [.0125, .08], [.0145, .13], [.0118, .20], [.0138, .26], [.0105, .30], [.006, .305]].map(p => new T.Vector2(...p)), 18), cork); add(new T.CylinderGeometry(.0085, .0085, .09, 14), al, .035); add(new T.CylinderGeometry(.012, .012, .014, 14), dk, -.008);
      const reel = this.reel = new T.Group(); const ad = (g, m, x) => { const o = new T.Mesh(g.rotateZ(Math.PI / 2), m); o.position.x = x; o.castShadow = true; reel.add(o); return o; }; ad(new T.CylinderGeometry(.043, .043, .005, 28), al, .017); ad(new T.CylinderGeometry(.043, .043, .005, 28), al, -.017); ad(new T.CylinderGeometry(.034, .034, .03, 24), M({ color: '#d9e05a', roughness: .7 }), 0); this.crank = ad(new T.CylinderGeometry(.0055, .0055, .024, 10), dk, .031); reel.position.set(0, .035, -.058); h.add(reel); const ft = new T.Mesh(new T.BoxGeometry(.010, .06, .03), dk); ft.position.set(0, .035, -.016); h.add(ft); this.root.add(h); this.spin = 0;
    }
    // grip: where the hand is. dir: where the butt points. pull: unit vector the line pulls the tip, bend 0..1
    update(grip, dir, pull, bend, eye, px) {
      const q = a4.copy(pull).addScaledVector(dir, -pull.dot(dir)); const side = q.length() > .01 ? q.normalize() : q.set(0, -1, 0), max = Math.acos(clamp(pull.dot(dir), -1, 1)), th = Math.min(max * .96, bend * 1.75); const p = a5.copy(grip).addScaledVector(dir, .12), ds = (LEN - HAND) / (NR - 1);
      for (let i = 0; i < NR; i++) { this.pts[i].copy(p); const u = i / (NR - 1), an = th * Math.pow(u, 1.75); p.addScaledVector(dir, Math.cos(an) * ds).addScaledVector(side, Math.sin(an) * ds); } this.tip.copy(this.pts[NR - 1]); this.guide.copy(this.pts[5]);
      this.blank.set(this.pts, eye, px * .55); const h = this.handle; h.position.copy(grip).addScaledVector(dir, -HAND); const down = a1.set(0, -1, 0); down.addScaledVector(dir, -down.dot(dir)); if (down.lengthSq() < .001) down.set(0, 0, 1); down.normalize(); a2.copy(dir).cross(a3.copy(down).negate()).normalize(); h.matrixAutoUpdate = true; h.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(a2, dir, a3)); this.crank.position.set(.031, Math.cos(this.spin) * .028, Math.sin(this.spin) * .028);
    }
  }
  class Line {
    constructor() {
      this.root = new T.Group(); this.n = NL; this.p = Array.from({ length: NL }, () => V()); this.o = Array.from({ length: NL }, () => V()); this.wet = new Uint8Array(NL); this.len = 9; this.mode = 'idle'; this.drag = 0; this.vel = V(); this.out = Array.from({ length: NL }, () => V());
      this.tube = new Tube(NL, 5, new T.MeshStandardMaterial({ color: '#f0efc6', roughness: .5, emissive: '#6b6a45', emissiveIntensity: .55 }), u => u > .82 ? .0004 : .0009); this.root.add(this.tube.mesh); this.tube.mesh.renderOrder = 7;
      // the pink bobber, a dry fly, a nymph and a streamer
      const ind = this.ind = new T.Group(), pk = new T.MeshPhysicalMaterial({ color: '#ff2f86', roughness: .32, clearcoat: .8, emissive: '#c4125c', emissiveIntensity: .38 }); const b = new T.Mesh(new T.SphereGeometry(.024, 20, 14), pk); const cap = new T.Mesh(new T.CylinderGeometry(.007, .009, .012, 12), new T.MeshStandardMaterial({ color: '#f5f5f2' })); cap.position.y = .026; ind.add(b, cap); this.root.add(ind);
      const mk = (body, wing, hackle, s) => { const g = new T.Group(), hk = new T.Mesh(new T.TorusGeometry(.0042, .0004, 6, 14, 4.2), new T.MeshStandardMaterial({ color: '#b8bcc0', metalness: .9, roughness: .2 })); hk.position.set(0, -.004, -.004); hk.rotation.y = Math.PI / 2; const bd = new T.Mesh(new T.CapsuleGeometry(.0018, .010, 4, 8).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: body, roughness: .9 })); g.add(hk, bd); for (let i = 0; i < 22; i++) { const h = new T.Mesh(new T.CylinderGeometry(.00016, .0002, .012, 3).translate(0, .006, 0), new T.MeshStandardMaterial({ color: hackle, roughness: 1 })); h.position.z = .004; h.rotation.z = i / 22 * 6.28; h.rotation.x = (i % 3 - 1) * .2; g.add(h); } for (const s of [-1, 1]) { const w = new T.Mesh(new T.PlaneGeometry(.006, .014).translate(0, .008, 0), new T.MeshStandardMaterial({ color: wing, side: T.DoubleSide, transparent: true, opacity: .8 })); w.rotation.set(-.3, 0, s * .4); g.add(w); } g.scale.setScalar(s); return g; };
      this.dry = mk('#6d6b45', '#aab2b8', '#8f8d86', 2.6); this.root.add(this.dry); this.streamer = new T.Mesh(new T.ConeGeometry(.012, .075, 8).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#5a5a22', roughness: 1 })); this.root.add(this.streamer); this.bob = 0; this.sink = 0; this.rig = 'nymph'; this.setRig('nymph'); this.end = V();
    }
    setRig(r) { this.rig = r; this.ind.visible = r === 'nymph'; this.dry.visible = r === 'dry'; this.streamer.visible = r === 'streamer'; }
    // a casting loop: total length L out of the tip, k from 0 (all behind) to 1 (all in front)
    loop(tip, dir, L, k, hang) {
      const xl = L * k, r = lerp(.62, .34, ss(4, 16, L)) * (1 - .4 * k), P = this.p; for (let i = 0; i < NL; i++) { const q = i / (NL - 1) * L; let x, y; const arc = Math.PI * r, a = Math.max(0, xl - arc * .5);
        if (q <= a) { x = q; y = -.10 * Math.sin(q / Math.max(a, .1) * Math.PI) * Math.min(1, a / 5); } else if (q < a + arc) { const t = (q - a) / arc * Math.PI; x = a + Math.sin(t) * r * 1.2; y = r - Math.cos(t) * r; } else { x = a - (q - a - arc); y = 2 * r + (q - a - arc) * .035 * (1 - k); }
        const w = Math.sin(q * 2.1 + k * 6) * .018 * (1 - k); P[i].copy(tip).addScaledVector(dir, x); P[i].y += y - hang * Math.pow(q / L, 1.6) + w; this.o[i].copy(P[i]); }
    }
    // hanging from the tip to the hand while the angler waits
    idle(tip, hand) { for (let i = 0; i < NL; i++) { const u = i / (NL - 1); this.p[i].lerpVectors(tip, hand, u); this.p[i].y -= Math.sin(u * Math.PI) * .22; this.o[i].copy(this.p[i]); } }
    land(len) { this.len = len; this.mode = 'water'; for (let i = 0; i < NL; i++) this.o[i].copy(this.p[i]); this.drag = 0; this.vel.set(0, 0, 0); this.age = 0; }
    // the rope
    float(dt, tip, hint) {
      const P = this.p, O = this.o, seg = this.len / (NL - 1); this.age += dt; const st = Math.max(1, Math.min(4, Math.round(dt / .009))), h = dt / st; let ex = P[NL - 1].x, ez = P[NL - 1].z;
      const cur = this.cur || (this.cur = Array.from({ length: NL }, () => V())); let s = hint; for (let i = 0; i < NL; i += 3) { const l = R.locate(P[i].x, P[i].z, s), v = R.speed(l.s, l.d) * .92, hd = R.heading(l.s); s = l.s; for (let j = i; j < Math.min(NL, i + 3); j++) cur[j].set(Math.sin(hd) * v, 0, Math.cos(hd) * v); }
      for (let k = 0; k < st; k++) {
        for (let i = 1; i < NL; i++) { const p = P[i], o = O[i], vx = (p.x - o.x) / h, vy = (p.y - o.y) / h, vz = (p.z - o.z) / h; o.copy(p); const onW = p.y < .02, last = i === NL - 1; if (onW) { const f = 1 - Math.exp(-h * (last ? 5 : 9)); p.x += lerp(vx, cur[i].x, f) * h; p.z += lerp(vz, cur[i].z, f) * h; p.y += Math.max(0, vy) * h * .9; } else { const f = Math.exp(-h * 1.6); p.x += vx * f * h; p.z += vz * f * h; p.y += (vy * f - 9.8 * h) * h; } }
        P[0].copy(tip); for (let it = 0; it < 12; it++) for (let j = 1; j < NL; j++) { const i = it % 2 ? NL - j : j, a = P[i - 1], b = P[i]; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d <= seg) continue; const wa = i === 1 ? 0 : 1, wb = i === NL - 1 ? .55 : 1, e = (d - seg) / d / (wa + wb); a.x += dx * e * wa; a.y += dy * e * wa; a.z += dz * e * wa; b.x -= dx * e * wb; b.y -= dy * e * wb; b.z -= dz * e * wb; }
        for (let i = 1; i < NL; i++) if (P[i].y < .008) P[i].y = .008; }
      const e = P[NL - 1]; this.vel.set((e.x - ex) / dt, 0, (e.z - ez) / dt); const rel = Math.hypot(this.vel.x - cur[NL - 1].x, this.vel.z - cur[NL - 1].z); this.drag = damp(this.drag, this.age < .5 ? 0 : rel, 6, dt); this.cv = cur[NL - 1];
    }
    // lift the belly and lay it upstream (or down)
    mend(side, power) { const P = this.p, O = this.o; this.len = Math.min(this.len + .55 * power, 24); for (let i = 2; i < NL - 5; i++) { const u = i / (NL - 5), k = Math.pow(Math.sin(u * Math.PI), .8) * power; P[i].y += .05; const vx = side.x * k * 5.2, vz = side.z * k * 5.2, vy = 2.6 * k; O[i].set(P[i].x - vx * .009, P[i].y - vy * .009, P[i].z - vz * .009); } }
    tight(tip, to, sag) { for (let i = 0; i < NL; i++) { const u = i / (NL - 1); this.p[i].lerpVectors(tip, to, u); this.p[i].y -= Math.sin(u * Math.PI) * sag; if (this.p[i].y < .005 && to.y > -.02) this.p[i].y = .005; this.o[i].copy(this.p[i]); } }
    draw(dt, eye, px, t) {
      this.tube.set(this.p, eye, px * .62); const e = this.end.copy(this.p[NL - 1]), z = Math.max(1, e.distanceTo(eye) * px * 5.4 / .024); this.sink = damp(this.sink, this.bob, 16, dt); const y = e.y + .012 * z * .6 - this.sink * .16 + (this.mode === 'water' ? Math.sin(t * 5.1) * .004 : 0);
      this.ind.position.set(e.x, y, e.z); this.ind.scale.setScalar(Math.min(z, 3)); this.ind.rotation.set(Math.sin(t * 3) * .15, 0, .25 + Math.sin(t * 2.3) * .14 + this.sink * .8); this.dry.position.set(e.x, e.y + .008 - this.sink * .08, e.z); this.dry.scale.setScalar(2.6 * clamp(z * .8, 1, 2.6)); this.streamer.position.set(e.x, e.y - .02, e.z);
    }
  }
  Object.assign(BH, { Rod, Line });
})();
