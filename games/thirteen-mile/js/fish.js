/* Trout: a round body lofted from the outline of real fish, wearing their own skin. */
(() => {
  const T = THREE, { lerp, ss, clamp } = BH;
  const SWIM = `
  uniform float uT,uAmp,uFreq,uBend,uGape;
  vec3 swim(vec3 p){ float u=p.x; float a=uAmp*(.12+u*u*1.35); float off=sin(u*5.2-uT*uFreq)*a + uBend*(u-.35)*(u-.35)*1.6*sign(u-.35+.0001)*step(.35,u) + uBend*(u-.35)*(u-.35)*step(u,.35)*.6; float d=cos(u*5.2-uT*uFreq)*a*5.2+uBend*(u-.35)*2.8*step(.35,u);
    float c=1./sqrt(1.+d*d), s=d*c; return vec3(p.x - p.z*s, p.y, p.z*c+off); }`;
  let meta, tex = {};
  const patch = (m, U) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = SWIM + '\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=swim(position);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal; { float u=position.x; float d=cos(u*5.2-uT*uFreq)*uAmp*(.12+u*u*1.35)*5.2+uBend*(u-.35)*2.8*step(.35,u); float c=1./sqrt(1.+d*d),q=d*c; objectNormal=vec3(normal.x*c-normal.z*q,normal.y,normal.x*q+normal.z*c);}');
      if (m.userData.under) { Object.assign(s.uniforms, BH.under); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = 'varying vec3 vW;\n' + BH.underGLSL + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor=underwater(gl_FragColor,vW);'); } }; m.customProgramCacheKey = () => 'trout' + (m.userData.under ? 1 : 0) + (m.map === tex.fr ? 1 : 0); return m; };
  function bodyGeo(d) {
    const n = 46, m = 22, P = [], U = [], I = [], samp = (A, t) => { const f = clamp(t, 0, 1) * (A.length - 1), i = Math.min(A.length - 2, f | 0); return lerp(A[i], A[i + 1], f - i); };
    for (let i = 0; i <= n; i++) {
      const u = Math.pow(i / n, 1.15), tp = samp(d.top, u), bt = samp(d.bot, u), nose = Math.min(1, Math.pow(u / .055 + .02, .55)), cy = (tp + bt) / 2, h = (tp - bt) / 2 * nose, w = (tp - bt) / 2 * nose * lerp(.60, .10, ss(.55, 1.02, u)) * (1 - .12 * ss(.1, .0, u)) * (u < .3 ? lerp(.94, 1, u / .3) : 1);
      for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2, sy = Math.cos(a), sz = Math.sin(a), e = .90; P.push(u, cy + Math.sign(sy) * Math.pow(Math.abs(sy), 1) * h, Math.sign(sz) * Math.pow(Math.abs(sz), e) * w); U.push(u, 1 - (j <= m / 2 ? j / m * 2 : 2 - j / m * 2)); }
    }
    const w = m + 1; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = i * w + j; I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const N = g.attributes.normal; for (let i = 0; i <= n; i++) { const a = i * w, b = a + m, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = 0, l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, 0); N.setXYZ(b, x / l, y / l, 0); } return g;
  }
  function finGeo(d) {
    const P = [], U = [], I = [], by = {}; d.fins.forEach(f => by[f.n] = f);
    const add = (f, fn, nx = 6, ny = 4) => { const s = P.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx, b = j / ny, p = fn(lerp(f.x[0], f.x[1], a), lerp(f.y[0], f.y[1], b), a, b); P.push(...p); U.push(lerp(f.uv[0], f.uv[2], a), 1 - lerp(f.uv[1], f.uv[3], b)); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = s + j * (nx + 1) + i; I.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); } };
    add(by.tail, (x, y) => [x, y, 0], 10, 6); add(by.dorsal, (x, y) => [x, y - .006, 0], 8, 4);
    const pv = by.pelvic, w = pv.x[1] - pv.x[0], y0 = pv.y[0], samp = (A, t) => A[Math.round(clamp(t, 0, 1) * (A.length - 1))];
    for (const s of [-1, 1]) { // paired fins hang out and back
      add(pv, (x, y, a, b) => [x + b * .03, y0 + .008 - (y0 - y) * .72, s * (.012 + (y0 - y) * .62)], 4, 4);
      const px = .235, py = samp(d.bot, px) + .032; add(pv, (x, y, a, b) => [px + (x - pv.x[0]) * .62 + (y0 - y) * .85, py - (y0 - y) * .42 - a * .012, s * (.034 + (y0 - y) * .72)], 4, 4);
    }
    const ax = .775; add(pv, (x, y, a, b) => [ax + (x - pv.x[0]) * .9 + b * .015, samp(d.bot, ax) + .010 - (y0 - y) * .78, 0], 4, 4);
    if (by.adipose) add(by.adipose, (x, y) => [x, y - .004, 0], 2, 2); else { const f = Object.assign({}, by.dorsal, {}), q = .855; add(f, (x, y, a, b) => [q + a * .042, samp(d.top, q) + .018 - b * .026, 0], 2, 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const G = {};
  BH.Fish = {
    async load(get) {
      meta = await get.json('assets/fish/trout.json'); for (const k of ['rainbow', 'brown']) { [tex[k], tex[k + 'F']] = await Promise.all([get.tex('assets/fish/' + k + '.jpg', 1), get.tex('assets/fish/' + k + '_fins.webp', 1)]); G[k] = [bodyGeo(meta[k]), finGeo(meta[k])]; }
      // scales: a small repeating bump
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#8080ff'; x.fillRect(0, 0, 64, 64); for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) { const g = x.createRadialGradient(i * 16 + (j % 2 ? 8 : 0) + 8, j * 16 + 8, 1, i * 16 + (j % 2 ? 8 : 0) + 8, j * 16 + 8, 10); g.addColorStop(0, 'rgba(128,128,255,1)'); g.addColorStop(.75, 'rgba(110,128,250,1)'); g.addColorStop(1, 'rgba(160,150,235,0)'); x.fillStyle = g; x.beginPath(); x.arc(i * 16 + (j % 2 ? 8 : 0) + 8, j * 16 + 8, 10, 0, 7); x.fill(); }
      tex.sc = new T.CanvasTexture(c); tex.sc.wrapS = tex.sc.wrapT = T.RepeatWrapping; tex.sc.repeat.set(46, 22);
    },
    // under: drawn through the river; otherwise out in the air, wet and shining
    make(kind, under) {
      const g = new T.Group(), inner = new T.Group(), U = { uT: { value: 0 }, uAmp: { value: .035 }, uFreq: { value: 7 }, uBend: { value: 0 }, uGape: { value: 0 } };
      const mb = new T.MeshPhysicalMaterial({ map: tex[kind], roughness: under ? .6 : .34, metalness: 0, clearcoat: under ? 0 : .85, clearcoatRoughness: .16, normalMap: under ? null : tex.sc, normalScale: new T.Vector2(.35, .35), envMapIntensity: .9 }), mf = new T.MeshStandardMaterial({ map: tex[kind + 'F'], roughness: .5, side: T.DoubleSide, alphaTest: under ? .45 : .4, transparent: false });
      if (under) for (const m of [mb, mf]) { m.userData.under = 1; m.transparent = true; m.depthTest = true; m.depthWrite = true; }
      const b = new T.Mesh(G[kind][0], patch(mb, U)), f = new T.Mesh(G[kind][1], patch(mf, U)); for (const o of [b, f]) { o.castShadow = !under; o.receiveShadow = !under; o.frustumCulled = false; if (under) o.renderOrder = 6; }
      if (!under) { const q = new T.BufferGeometry(), u = kind === 'rainbow' ? .088 : .07, es = [-1, 1].map(s => new T.SphereGeometry(.0072, 12, 8).scale(1, 1, .5).translate(u, kind === 'rainbow' ? .0235 : .015, s * (kind === 'rainbow' ? .0395 : .032))); const eyeM = patch(new T.MeshPhysicalMaterial({ color: '#0a0a0a', roughness: .08, clearcoat: 1 }), U); for (const e of es) { const m = new T.Mesh(e, eyeM); m.frustumCulled = false; inner.add(m); } }
      inner.add(b, f); inner.rotation.y = Math.PI / 2; inner.position.z = .42; g.add(inner); // nose toward +z, pivot near the shoulders
      g.U = U; g.kind = kind; g.mats = [mb, mf]; g.setLen = L => { g.scale.setScalar(L); }; return g;
    }
  };
})();
