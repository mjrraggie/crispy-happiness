/* The golfer: a skinned human body moved by a solved golf swing (tools/build_swing.py) that your thumb plays back and forth.
   Local space: ball at the origin, +x away from the golfer's chest, -z toward the target. */
(function (G) {
  const T = THREE, V = (x, y, z) => new T.Vector3(x || 0, y || 0, z || 0), Q = () => new T.Quaternion(), D = Math.PI / 180;
  const X = V(1), Y = V(0, 1), Z = V(0, 0, 1), clamp = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, mix = (a, b, t) => a + (b - a) * t;
  function capTex() { // top half: six stitched panels, front in the middle; bottom half: the bill's rows of stitching
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#f4f4f1'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#1c2f4d'; x.fillRect(0, 250, 1024, 262);
    for (let i = 0; i < 6; i++) { const u = i / 6 * 1024 + (i === 3 ? 0 : 0); x.fillStyle = 'rgba(60,64,72,.55)'; x.fillRect(u - 1, 0, 2.2, 240); x.fillStyle = 'rgba(60,64,72,.28)'; for (let y = 0; y < 240; y += 6) { x.fillRect(u - 7, y, 1.6, 4); x.fillRect(u + 6, y, 1.6, 4); } const e = u + 85; x.fillStyle = '#d9d9d5'; x.beginPath(); x.ellipse(e, 112, 6, 6.5, 0, 0, 7); x.fill(); x.fillStyle = '#2b2d33'; x.beginPath(); x.ellipse(e, 112, 3, 3.4, 0, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(60,64,72,.25)'; for (let u = 0; u < 1024; u += 8) x.fillRect(u, 240, 5, 1.6);
    x.save(); x.translate(512, 182); x.scale(1.5, 1.5); x.fillStyle = '#1c2f4d'; x.beginPath(); x.moveTo(-30, -10); x.quadraticCurveTo(-14, -20, -3, -3); x.quadraticCurveTo(10, -22, 31, -14); x.quadraticCurveTo(14, -10, 6, 5); x.lineTo(14, 16); x.lineTo(2, 9); x.lineTo(-7, 14); x.lineTo(-4, 5); x.quadraticCurveTo(-14, -10, -30, -10); x.fill(); x.restore(); // a tern
    x.fillStyle = 'rgba(255,255,255,.20)'; for (let r = 1; r < 8; r++) for (let u = 0; u < 1024; u += 9) x.fillRect(u, 502 - r * 32, 6, 1.6);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t;
  }
  async function load(base, onP) {
    const file = async n => { const r = await fetch(base + n); if (!r.ok) throw Error(n); return r; }, b = Uint8Array.from(atob((await (await file('golfer.json')).json()).data), c => c.charCodeAt(0)).buffer, n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n; onP && onP();
    const tex = async (f, srgb) => { const t = await new T.TextureLoader().loadAsync(base + f); t.flipY = true; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; onP && onP(); return t; };
    const [body, bodyN, bodyR, face, faceN] = await Promise.all([tex('body.jpg', 1), tex('body_n.jpg'), tex('body_r.jpg'), tex('head.jpg', 1), tex('head_n.jpg')]);
    const S = o => new T.MeshStandardMaterial(Object.assign({ metalness: 0, envMapIntensity: .8 }, o)), n2 = v => new T.Vector2(v, v), cap = capTex();
    const mats = { body: S({ map: body, normalMap: bodyN, normalScale: n2(1), roughnessMap: bodyR, roughness: 1 }), head: S({ map: face, normalMap: faceN, normalScale: n2(.9), roughness: .58 }), glove: S({ color: '#f3f3f0', normalMap: bodyN, normalScale: n2(.5), roughness: .6 }), cap: S({ map: cap, roughness: .9, side: T.DoubleSide }), bill: S({ map: cap, roughness: .85 }), under: S({ color: '#1a2434', roughness: .9 }), button: S({ color: '#1c2f4d', roughness: .8 }) };
    const geos = h.parts.map(p => {
      const g = new T.BufferGeometry(), q = new Uint16Array(b, o + p.p, p.n * 3), P = new Float32Array(p.n * 3); for (let i = 0; i < p.n * 3; i++) P[i] = p.lo[i % 3] + q[i] / 65535 * (p.hi[i % 3] - p.lo[i % 3]);
      g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(b, o + p.nr, p.n * 3), 3, true)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(b, o + p.uv, p.n * 2), 2)); g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(b, o + p.si, p.n * 4), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(new Uint8Array(b, o + p.sw, p.n * 4), 4, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(b, o + p.ix, p.ni), 1)); g.boundingSphere = new T.Sphere(V(0, 1), 3); return [p.name, g];
    });
    const w = await (await file('swing.json')).json(), sb = Uint8Array.from(atob(w.data), c => c.charCodeAt(0)).buffer; for (const c of Object.values(w.clips)) { c.Q = new Int16Array(sb, c.q, c.n * h.segments.length * 4); c.P = new Int16Array(sb, c.p, c.n * 3); }
    return { h, mats, geos, w };
  }

  function clubs(scene) { // heads face -z at address, shaft runs up +y from the origin
    const root = new T.Group(); scene.add(root); const S = o => new T.MeshStandardMaterial(o), steel = S({ color: '#d9dde0', metalness: 1, roughness: .22 }), satin = S({ color: '#aeb4b8', metalness: 1, roughness: .42 }), black = S({ color: '#0c0e10', metalness: .35, roughness: .16 }), rub = S({ color: '#17191b', roughness: .95 }), red = S({ color: '#c8281a', roughness: .3, metalness: .3 });
    const add = (g, m, p) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; (p || root).add(o); return o; }, shaft = add(new T.CylinderGeometry(.0076, .0045, 1, 10).translate(0, .5, 0), steel), grip = add(new T.CylinderGeometry(.0135, .0098, .27, 12), rub), cap = add(new T.CylinderGeometry(.0137, .0137, .006, 12), black);
    const wood = new T.Group(), iron = new T.Group(), putter = new T.Group(); root.add(wood, iron, putter);
    { // rounded pear-shaped driver
      const g = new T.SphereGeometry(1, 36, 22), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const w = z > 0 ? 1 - .25 * z * z : 1; x = x * .062 * w + .030; const face = z < -.55; y = (y > 0 ? y * .033 * (1 - .28 * Math.max(0, z)) : y * .027); z = face ? -.034 - (z + 1) * .012 : z * (z > 0 ? .082 : .060); p.setXYZ(i, x, y + .026, z + .012); } g.computeVertexNormals(); add(g, black, wood); add(new T.BoxGeometry(.092, .044, .004).translate(.030, .027, -.0265), satin, wood); add(new T.BoxGeometry(.05, .003, .006).translate(.03, .057, -.005), red, wood).rotation.x = .1; add(new T.CylinderGeometry(.0075, .011, .05, 14).translate(0, .062, 0), black, wood); wood.children.forEach(c => c.scale.multiplyScalar(1)); }
    { // cavity-back iron: toe higher than heel
      const s = new T.Shape(); s.moveTo(-.004, .004); s.quadraticCurveTo(.034, -.004, .070, .004); s.quadraticCurveTo(.083, .012, .082, .036); s.quadraticCurveTo(.080, .058, .066, .057); s.lineTo(.006, .030); s.quadraticCurveTo(-.005, .024, -.004, .004); const g = new T.ExtrudeGeometry(s, { depth: .007, bevelEnabled: true, bevelSize: .0022, bevelThickness: .0025, bevelSegments: 2, curveSegments: 10 }); add(g.translate(0, 0, -.004), satin, iron); add(new T.BoxGeometry(.066, .013, .012).translate(.038, .006, .006), satin, iron); add(new T.CylinderGeometry(.0068, .0074, .06, 14).translate(0, .042, 0), satin, iron); add(new T.CylinderGeometry(.0078, .0078, .012, 14).translate(0, .078, 0), black, iron);
      const lines = add(new T.PlaneGeometry(.044, .026).rotateY(Math.PI).translate(.040, .022, -.0070), S({ color: '#6d7377', metalness: .9, roughness: .6 }), iron); lines.receiveShadow = false; }
    { add(new T.BoxGeometry(.112, .024, .012).translate(.022, .015, -.004), satin, putter); add(new T.CylinderGeometry(.05, .05, .012, 28, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.25).translate(.022, .010, .002), black, putter); add(new T.BoxGeometry(.003, .002, .055).translate(.022, .0175, .034), S({ color: '#ffffff', roughness: .5 }), putter); add(new T.CylinderGeometry(.005, .005, .04, 10).translate(0, .042, 0), steel, putter); }
    return { root, shaft, grip, cap, wood, iron, putter };
  }

  function create(scene) {
    const root = new T.Group(); scene.add(root); const C = clubs(root), F = {}, seg = {}, bones = []; let R = null, club = { kind: 'iron', len: .93, loft: 34 }, putt = false, ready = false, meshes = [], s = 0, lag = 0, lagS = 0, look = 0, trailOn = 0, foot = [0, 0], visible = true;
    const hist = [], N = 30, tp = new Float32Array(N * 6), ta = new Float32Array(N * 2), trG = new T.BufferGeometry(); trG.setAttribute('position', new T.BufferAttribute(tp, 3)); trG.setAttribute('a', new T.BufferAttribute(ta, 1)); { const I = []; for (let i = 0; i < N - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); trG.setIndex(I); }
    const trail = new T.Mesh(trG, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { o: { value: 0 } }, vertexShader: 'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;uniform float o;void main(){gl_FragColor=vec4(1.,1.,1.,v*v*o*.55);}' })); trail.frustumCulled = false; scene.add(trail);

    const loaded = load('golfer/').then(({ h, mats, geos, w }) => {
      const j = n => V(...h.joints[n + '____head']), mid = (a, b) => a.clone().add(b).multiplyScalar(.5); R = { segs: h.segments, half: h.half };
      R.hipC = mid(j('upperleg01.L'), j('upperleg01.R')); R.sL = j('spine04'); R.sM = j('spine03'); R.ch = j('spine02'); R.nk = j('neck01'); R.hd = j('head'); R.side = ['L', 'R'].map((q, i) => { const sx = i ? -1 : 1, o = { cl: j('clavicle.' + q), sh: j('upperarm01.' + q), el: j('lowerarm01.' + q), wr: j('wrist.' + q), hip: j('upperleg01.' + q), kn: j('lowerleg01.' + q), an: j('foot.' + q), toe: j('toe1-1.' + q), gc: V(...h.grip[q].c), gax: V(...h.grip[q].ax), gpe: V(...h.grip[q].pn) }; o.gpe.addScaledVector(o.gax, -o.gpe.dot(o.gax)).normalize(); o.ua = o.el.distanceTo(o.sh); o.fa = o.wr.distanceTo(o.el); o.th = o.kn.distanceTo(o.hip); o.sn = o.an.distanceTo(o.kn);
        const fd = j('finger3-1.' + q).sub(o.wr).normalize(), lat = j('finger5-1.' + q).sub(j('finger2-1.' + q)); lat.addScaledVector(fd, -lat.dot(fd)).normalize(); let pn = V().crossVectors(fd, lat); if (pn.dot(V(-sx, -1, 0)) < 0) pn.negate(); o.hand = basis(fd, pn); o.latS = Math.sign(V().crossVectors(fd, pn).dot(lat)); o.uaF = basis(o.el.clone().sub(o.sh).normalize(), Z); o.faF = basis(o.wr.clone().sub(o.el).normalize(), Z); o.thF = basis(o.kn.clone().sub(o.hip).normalize(), Z); o.snF = basis(o.an.clone().sub(o.kn).normalize(), Z); return o; });
      for (const n of [...R.segs, ...R.half.map(v => v[0])]) { const b = new T.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; bones.push(b); seg[n] = b; }
      const sk = new T.Skeleton(bones, bones.map(() => new T.Matrix4())); for (const [n, g] of geos) { skins.push(g); const m = new T.SkinnedMesh(g, mats[n]); m.bindMode = 'detached'; m.bind(sk, new T.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.visible = visible; scene.add(m); meshes.push(m); } F.mats = mats; W = w; ready = true; fit();
    });

    const mB = new T.Matrix4(), tA = V(), tB = V(), tC = V();
    function basis(d, p) { const x = d.clone().normalize(), z = V().crossVectors(x, p); if (z.lengthSq() < 1e-6) z.crossVectors(x, Math.abs(x.y) < .9 ? Y : X); z.normalize(); return Q().setFromRotationMatrix(mB.makeBasis(x, V().crossVectors(z, x), z)); }
    const rel = (rest, d, p) => basis(d, p).multiply(rest.clone().invert());
    const put = (n, q, at, rest) => { const m = seg[n].matrixWorld; m.makeRotationFromQuaternion(q); tA.copy(rest).applyQuaternion(q); m.setPosition(at.x - tA.x, at.y - tA.y, at.z - tA.z); m.premultiply(root.matrixWorld); };
    const follow = (q, at, rest, p) => p.clone().sub(rest).applyQuaternion(q).add(at);
    function ik(a, b, l1, l2, pole) { const d = b.clone().sub(a); let l = d.length(); d.divideScalar(l || 1); const L = clamp(l, Math.abs(l1 - l2) + .01, (l1 + l2) * .9985), k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), t = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return { mid: a.clone().addScaledVector(d, k).addScaledVector(t, h), end: a.clone().addScaledVector(d, L), out: t }; }
    const R0 = Q().setFromAxisAngle(Y, Math.PI / 2), q1 = Q(), q2 = Q(), eul = (tilt, side, yaw) => Q().setFromAxisAngle(Z, -tilt * D).multiply(q1.setFromAxisAngle(X, side * D)).multiply(q2.setFromAxisAngle(Y, yaw * D));
    const twist = (q, ax) => { const d = q.x * ax.x + q.y * ax.y + q.z * ax.z, r = new T.Quaternion(ax.x * d, ax.y * d, ax.z * d, q.w); return r.lengthSq() < 1e-8 ? Q() : r.normalize(); };

    // ---------- the solved motion: sample two clips by club length, then rebuild the joints ----------
    let W = null, mixC = [null, null, 0], off = V(), clubLen = .94, time = 0, still = 0, rest = 0, gl = 0, breath = 0; const q0 = Q(), q3 = Q(), sq = {}, pelv = V(), P = {};
    const grab = (c, f, k, q) => { f = clamp(f, 0, c.n - 1); const a = Math.min(c.n - 2, f | 0), u = f - a, i = (a * R.segs.length + k) * 4, j = i + R.segs.length * 4, A = c.Q; q.set(mix(A[i], A[j], u), mix(A[i + 1], A[j + 1], u), mix(A[i + 2], A[j + 2], u), mix(A[i + 3], A[j + 3], u)); return q.normalize(); };
    const grabP = (c, f, o) => { f = clamp(f, 0, c.n - 1); const a = Math.min(c.n - 2, f | 0), u = f - a, A = c.P, i = a * 3; return o.set(mix(A[i], A[i + 3], u), mix(A[i + 1], A[i + 4], u), mix(A[i + 2], A[i + 5], u)).multiplyScalar(1e-4); };
    const lerpQ = (a, b, t) => { if (t <= 0) return a; const d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1; a.set(mix(a.x, b.x * d, t), mix(a.y, b.y * d, t), mix(a.z, b.z * d, t), mix(a.w, b.w * d, t)); return a.normalize(); };
    function frames(s) { // [frame, second frame, blend]
      const [nb, nd, nt, nr] = W.counts; if (putt) return [clamp(12 - s * 12 / .9, 0, 24), 0, 0]; if (s < 0) return [nb + nd + -s * nt + rest * nr, 0, 0]; return [s * nb, nb + (1 - s) * nd, lagS];
    }
    function sample(s) {
      const [a, b, m] = frames(s), [c1, c2, t] = mixC; for (let k = 0; k < R.segs.length; k++) { const q = sq[R.segs[k]] || (sq[R.segs[k]] = Q()); grab(c1, a, k, q); if (m > 0) lerpQ(q, grab(c1, b, k, q0), m); if (t > 0) { grab(c2, a, k, q3); if (m > 0) lerpQ(q3, grab(c2, b, k, q0), m); lerpQ(q, q3, t); } }
      grabP(c1, a, pelv); if (m > 0) pelv.lerp(grabP(c1, b, tA), m); if (t > 0) { grabP(c2, a, tB); if (m > 0) tB.lerp(grabP(c2, b, tA), m); pelv.lerp(tB, t); }
    }
    const jt = (q, at, a, b) => V().copy(b).sub(a).applyQuaternion(q).add(at);
    function chain() { // joint positions from the segment rotations
      P.pel = pelv.clone().add(off); P.s1 = jt(sq.pelvis, P.pel, R.hipC, R.sL); P.s2 = jt(sq.spineL, P.s1, R.sL, R.sM); P.ch = jt(sq.spineM, P.s2, R.sM, R.ch); P.nk = jt(sq.chest, P.ch, R.ch, R.nk); P.hd = jt(sq.neck, P.nk, R.nk, R.hd);
      for (let i = 0; i < 2; i++) { const o = R.side[i], n = i ? 'R' : 'L'; P['cl' + n] = jt(sq.chest, P.ch, R.ch, o.cl); P['sh' + n] = jt(sq['clav' + n], P['cl' + n], o.cl, o.sh); P['el' + n] = jt(sq['ua2' + n], P['sh' + n], o.sh, o.el); P['wr' + n] = jt(sq['fa1' + n], P['el' + n], o.el, o.wr); P['hip' + n] = jt(sq.pelvis, P.pel, R.hipC, o.hip); P['kn' + n] = jt(sq['th2' + n], P['hip' + n], o.hip, o.kn); P['an' + n] = jt(sq['shin' + n], P['kn' + n], o.kn, o.an); P['toe' + n] = jt(sq['foot' + n], P['an' + n], o.an, o.toe); }
    }
    // turn a two-bone limb so its end lands on a point, keeping the way it bends
    function reach(a, m, e, to, qs1, qs2) {
      const l1 = m.distanceTo(a), l2 = e.distanceTo(m), pole = m.clone().sub(a), d = e.clone().sub(a).normalize(); pole.addScaledVector(d, -pole.dot(d)); const r = ik(a, to, l1, l2, pole), t1 = Q().setFromUnitVectors(m.clone().sub(a).normalize(), r.mid.clone().sub(a).normalize()), t2 = Q().setFromUnitVectors(e.clone().sub(m).normalize(), r.end.clone().sub(r.mid).normalize()); for (const q of qs1) q.premultiply(t1); for (const q of qs2) q.premultiply(t2); m.copy(r.mid); e.copy(r.end);
    }
    const clubAt = () => { const o = R.side[0]; return { c: jt(sq.handL, P.wrL, o.wr, o.gc), d: o.gax.clone().applyQuaternion(sq.handL).normalize(), pe: o.gpe.clone().applyQuaternion(sq.handL).normalize() }; };
    function update(dt) {
      if (!ready || !mixC[0]) return; root.updateMatrixWorld(true); dt = Math.min(dt, .1); time += dt; lagS += (lag - lagS) * Math.min(1, dt * 22);
      // hold the finish, then let the club down
      still = !putt && s < -.93 ? still + dt : 0; rest += ((still > holdT ? 1 : 0) - rest) * Math.min(1, dt * 2.2); if (still === 0) rest = 0;
      // quiet life at address: a small waggle and breathing
      const calm = s === 0 || Math.abs(s) < .004 ? 1 : 0; gl += (calm - gl) * Math.min(1, dt * (calm ? 1.2 : 12)); const w = time % 7.5, wag = !putt && gl > .5 ? .055 * (ss(1.2, 1.6, w) - ss(1.75, 2.2, w) + .8 * (ss(2.3, 2.7, w) - ss(2.85, 3.4, w))) * gl : 0; breath = Math.sin(time * 1.7);
      sample(s + wag); const b = Q().setFromAxisAngle(Z, breath * .006 * (.4 + .6 * gl)); sq.chest.premultiply(b); sq.spineM.premultiply(q1.setFromAxisAngle(Z, breath * .003)); chain();
      if (look > 0 && putt) { const q = Q().setFromAxisAngle(Y, look * 62 * D); sq.head.premultiply(q); sq.neck.premultiply(Q().slerp(q, .5)); chain(); }
      const K = clubAt(), o = R.side[1], gR = K.c.clone().addScaledVector(K.d, .068), wT = gR.sub(o.gc.clone().sub(o.wr).applyQuaternion(sq.handR)); F.gripErr = wT.distanceTo(P.wrR); reach(P.shR, P.elR, P.wrR, wT, [sq.ua1R, sq.ua2R], [sq.fa1R, sq.fa2R]);
      for (let i = 0; i < 2; i++) if (Math.abs(foot[i]) > .001) { const n = i ? 'R' : 'L', to = P['an' + n].clone(); to.y += foot[i]; const d = to.clone().sub(P['an' + n]); reach(P['hip' + n], P['kn' + n], P['an' + n], to, [sq['th1' + n], sq['th2' + n]], [sq['shin' + n]]); P['toe' + n].add(d); }
      put('pelvis', sq.pelvis, P.pel, R.hipC); put('spineL', sq.spineL, P.s1, R.sL); put('spineM', sq.spineM, P.s2, R.sM); put('chest', sq.chest, P.ch, R.ch); put('neck', sq.neck, P.nk, R.nk); put('head', sq.head, P.hd, R.hd);
      for (let i = 0; i < 2; i++) { const o = R.side[i], n = i ? 'R' : 'L'; put('clav' + n, sq['clav' + n], P['cl' + n], o.cl); put('ua1' + n, sq['ua1' + n], P['sh' + n], o.sh); put('ua2' + n, sq['ua2' + n], P['sh' + n], o.sh); put('fa1' + n, sq['fa1' + n], P['el' + n], o.el); put('fa2' + n, sq['fa2' + n], P['el' + n], o.el); put('hand' + n, sq['hand' + n], P['wr' + n], o.wr); put('th1' + n, sq['th1' + n], P['hip' + n], o.hip); put('th2' + n, sq['th2' + n], P['hip' + n], o.hip); put('shin' + n, sq['shin' + n], P['kn' + n], o.kn); put('foot' + n, sq['foot' + n], P['an' + n], o.an); put('toe' + n, sq['toe' + n], P['toe' + n], o.toe); }
      for (const [n, a, b] of R.half) { const i = n[3] === 'R' ? 1 : 0, o = R.side[i], s = n[3], k = n.slice(0, 3), [at, r] = k === 'hsh' ? [P['sh' + s], o.sh] : k === 'hel' ? [P['el' + s], o.el] : k === 'hwr' ? [P['wr' + s], o.wr] : k === 'hhp' ? [P['hip' + s], o.hip] : [P['kn' + s], o.kn]; put(n, lerpQ(q0.copy(sq[a]), sq[b], .5), at, r); }
      drawClub(K, dt);
    }
    function drawClub(K, dt) {
      const butt = K.c.clone().addScaledVector(K.d, -.045), head = butt.clone().addScaledVector(K.d, clubLen), yb = K.d.clone().negate(), face = K.pe.clone().negate().applyAxisAngle(K.d, -26 * D), zb = face.negate(), xb = V().crossVectors(yb, zb).normalize(), qK = Q().setFromRotationMatrix(mB.makeBasis(xb, yb, V().crossVectors(xb, yb)));
      C.shaft.position.copy(head); C.shaft.quaternion.copy(qK); C.shaft.scale.set(1, clubLen - .02, 1); C.grip.position.copy(butt).addScaledVector(K.d, .135); C.grip.quaternion.copy(qK); C.cap.position.copy(butt); C.cap.quaternion.copy(qK);
      for (const k of [C.wood, C.iron, C.putter]) { k.position.copy(head); k.quaternion.copy(qK).multiply(q1.setFromAxisAngle(Z, Math.PI / 2 - lie)).multiply(q2.setFromAxisAngle(X, -club.loft * D * (k === C.wood ? .6 : .8))); }
      const H = K.c.clone().applyMatrix4(root.matrixWorld); head.applyMatrix4(root.matrixWorld); hist.unshift([head.x, head.y, head.z, H.x, H.y, H.z]); if (hist.length > N) hist.pop();
      for (let i = 0; i < N; i++) { const a = hist[Math.min(i, hist.length - 1)]; for (let k = 0; k < 3; k++) { tp[i * 6 + k] = a[k]; tp[i * 6 + 3 + k] = a[k] + (a[k + 3] - a[k]) * .22; } ta[i * 2] = (1 - i / N) * .8; ta[i * 2 + 1] = 0; } trG.attributes.position.needsUpdate = trG.attributes.a.needsUpdate = true; trail.material.uniforms.o.value += ((putt ? 0 : trailOn) - trail.material.uniforms.o.value) * Math.min(1, dt * 14);
    }
    let lie = 1, holdT = 2.2; function fit() { // choose the two nearest solved clubs and stand so the head meets the ball
      if (!W || !club) return; const c = W.clips, L = club.len; if (putt) mixC = [c.putter, null, 0]; else if (L <= c.iron.len) mixC = [c.wedge, c.iron, clamp((L - c.wedge.len) / (c.iron.len - c.wedge.len), 0, 1)]; else mixC = [c.iron, c.driver, clamp((L - c.iron.len) / (c.driver.len - c.iron.len), 0, 1)];
      const l = lagS; lagS = 0; off.set(0, 0, 0); sample(0); chain(); const K = clubAt(); clubLen = Math.max(.7, (K.c.y - .012) / -K.d.y + .045); const h = K.c.clone().addScaledVector(K.d, clubLen - .045); off.set(-h.x - (putt ? .028 : club.kind === 'wood' ? .02 : .03), 0, -h.z + (club.kind === 'wood' ? .05 : .035)); lagS = l; lie = Math.acos(clamp(Math.hypot(K.d.x, K.d.z), 0, 1));
    }
    function setClub(c) { club = c; putt = c.kind === 'putter'; C.wood.visible = c.kind === 'wood'; C.iron.visible = c.kind === 'iron' || c.kind === 'wedge'; C.putter.visible = putt; const k = c.id === 'DR' ? 1 : .8; C.wood.scale.setScalar(k); hist.length = 0; fit(); }
    let mir = false; const skins = []; function mirror(on) { if (on === mir) return; mir = on; for (const g of skins) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } g.index.needsUpdate = true; } } // a mirrored skin needs its triangles turned round
    function place(c, x, z, aim, sun, lefty) { const y = c.height(x, z), f = lefty ? -1 : 1; root.position.set(x, y, z); root.rotation.y = -aim; root.scale.x = f; mirror(f < 0); for (let i = 0; i < 2; i++) { const lx = -.85 * f, lz = i ? .22 : -.22, wx = x + lx * Math.cos(aim) - lz * Math.sin(aim), wz = z + lx * Math.sin(aim) + lz * Math.cos(aim); foot[i] = clamp(c.height(wx, wz) - y, -.25, .2); } hist.length = 0; }
    return { root, loaded, setClub, place, update, dbg: F, set: (v, l) => { s = v; if (l != null) lag = l; else if (v >= 0) lag = 0; }, get s() { return s; }, look: v => look = v, trail: v => trailOn = v, show: v => { visible = v; root.visible = v; trail.visible = v; for (const m of meshes) m.visible = v; } };
  }
  G.Golfer = { create };
})(window);
