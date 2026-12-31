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
  // the grin: a second head shape the first one can ease into
  const morph = (g, d) => { const a = bin(d.m[0], Int8Array), b = bin(d.m[1], Int8Array), P = new Float32Array(a.length), N = new Float32Array(b.length); for (let i = 0; i < a.length; i++) { P[i] = a[i] / 127 * .016; N[i] = b[i] / 127 * 1.5; } g.morphAttributes.position = [new T.BufferAttribute(P, 3)]; g.morphAttributes.normal = [new T.BufferAttribute(N, 3)]; g.morphTargetsRelative = true; return g; };
  // whiskers: the beard's triangles stacked in thin layers, each one cut into strands
  const FL = 14;
  function furGeo(g, ix) {
    const n = g.attributes.position.count, o = new T.BufferGeometry(), rep = (a, C) => { const r = new C(a.array.length * FL); for (let l = 0; l < FL; l++) r.set(a.array, l * a.array.length); return new T.BufferAttribute(r, a.itemSize, a.normalized); };
    for (const k in g.attributes) o.setAttribute(k, rep(g.attributes[k], g.attributes[k].array.constructor)); for (const k of ['position', 'normal']) o.morphAttributes[k] = [rep(g.morphAttributes[k][0], Float32Array)]; o.morphTargetsRelative = true;
    const L = new Float32Array(n * FL), I = new Uint32Array(ix.length * FL); for (let l = 0; l < FL; l++) { L.fill((l + 1) / FL, l * n, (l + 1) * n); for (let i = 0; i < ix.length; i++) I[l * ix.length + i] = ix[i] + l * n; } o.setAttribute('aL', new T.BufferAttribute(L, 1)); o.setIndex(new T.BufferAttribute(I, 1)); o.boundingSphere = g.boundingSphere; return o;
  }
  // cloth weave and skin pores, seen only up close
  let DET; const detail = () => { if (DET) return DET; const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n), H = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.sin(i / n * Math.PI * 2 * 16), b = Math.sin(j / n * Math.PI * 2 * 16 + (Math.floor(i / 8) % 2) * Math.PI); H[j * n + i] = a * .5 + b * .6 + Math.random() * .9; } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, dx = H[j * n + (i + 1) % n] - H[j * n + i], dy = H[((j + 1) % n) * n + i] - H[j * n + i]; im.data[k] = 128 - dx * 46; im.data[k + 1] = 128 - dy * 46; im.data[k + 2] = 200 + H[j * n + i] * 22; im.data[k + 3] = 255; } x.putImageData(im, 0, 0); DET = new T.CanvasTexture(c); DET.wrapS = DET.wrapT = T.RepeatWrapping; DET.anisotropy = 4; return DET; };
  // skin lets a little red light round the edge of a shadow; cloth catches light at its rim
  function flesh(m, kind, def, fur) {
    m.onBeforeCompile = s => {
      BH.light.probe.patch(s); s.uniforms.uDet = { value: detail() }; if (fur) { s.uniforms.uFur = { value: fur }; s.uniforms.uLen = { value: def.fur }; }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;' + (fur ? 'attribute float aL; varying float vL; uniform float uLen; uniform sampler2D uFur;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;' + (fur ? 'vL=aL; transformed+=(normalize(normal)*.72+vec3(0.,-.62,.10)*aL)*uLen*aL;' : ''));
      const head = kind !== 'b';
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRest; uniform sampler2D uDet; float gSkin=0.;
${fur ? 'varying float vL; uniform sampler2D uFur; float hsh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }' : ''}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
vec2 su=vec2(vMapUv.x,1.-vMapUv.y);
${head ? 'gSkin=1.;' : `{ float bx=step(.69,abs(su.x-.5)+.5)*max(step(.685,su.y),step(su.y,.44)); gSkin=bx*smoothstep(1.45,1.8,diffuseColor.r/max(diffuseColor.g,.001)); }`}
${fur ? `float fm=texture2D(uFur,vMapUv).r; vec2 fc=vMapUv*vec2(430.,300.); vec2 fi=floor(fc); float h1=hsh(fi), h2=hsh(fi+7.3); vec2 fo=fract(fc)-.5-(vec2(h2,h1)-.5)*.5; if(vL>fm*(.45+.75*h1)||length(fo)>.46*(1.15-vL)) discard; diffuseColor.rgb*=mix(.42,1.18,vL)*(.7+.65*h2); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.02,.72),step(.86,h1)); gSkin=0.;` : `diffuseColor.rgb*=mix(1.,.86+.18*texture2D(uDet,vMapUv*${head ? '30.' : '26.'}).b,${head ? '.35' : '(1.-gSkin)'});`}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
${head && !fur ? 'if(su.x<.36&&su.y>.82) roughnessFactor=.08; else if(su.x<.13&&su.y>.6) roughnessFactor=.22; else roughnessFactor=mix(.62,.46,smoothstep(.09,.0,abs(su.x-.5)))+.08*texture2D(uDet,vMapUv*30.).b;' : fur ? 'roughnessFactor=.55;' : 'roughnessFactor=mix(roughnessFactor,.56,gSkin);'}`)
        .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale; mapN.xy+=(texture2D(uDet,vNormalMapUv*${head ? '34.' : '26.'}).xy*2.-1.)*${head ? '.10' : 'mix(.30,.12,gSkin)'};`))
        .replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(/float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/, 'float rawNL=dot(geometryNormal,directLight.direction); float dotNL=saturate(rawNL); vec3 wr=vec3(.42,.15,.08)*gSkin; vec3 irradiance=saturate((rawNL+wr)/(1.+wr))*directLight.color;').replace('reflectedLight.directSpecular += irradiance *', 'reflectedLight.directSpecular += dotNL * directLight.color *'))
        .replace('#include <aomap_fragment>', `{ float ao=1.; ${head ? (def.hood ? 'ao*=mix(.38,1.,smoothstep(.02,.085,vRest.z));ao*=mix(.55,1.,smoothstep(1.735,1.69,vRest.y));' : 'ao*=mix(.42,1.,smoothstep(1.712,1.668,vRest.y)*step(.05,vRest.z)+step(vRest.z,.05));') + 'ao*=mix(.45,1.,smoothstep(1.535,1.585,vRest.y+max(0.,vRest.z-.06)*.0)*step(vRest.y,1.6)+step(1.6,vRest.y));' : 'ao*=mix(.6,1.,smoothstep(.0,.05,abs(vRest.y-.93)));'}
 float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); reflectedLight.indirectDiffuse*=ao*(1.+fr*mix(.55,.25,gSkin)); reflectedLight.indirectSpecular*=ao; reflectedLight.directDiffuse*=1.+fr*(1.-gSkin)*.25; }`);
    }; m.customProgramCacheKey = () => kind + (def.hood ? 'h' : 'c') + (fur ? 'f' : ''); return m;
  }
  // ---- hats and shades
  const crownR = (o, th, v) => { const a = o.rx || .0862, b = o.rz || .1135, r = Math.pow(Math.cos(v * Math.PI / 2), .60), f = Math.max(0, Math.cos(th)); let k = 1 + .035 * f * Math.sin(v * Math.PI * .9) * (o.trucker ? 1.5 : 1); for (let i = 0; i < 6; i++) { let d = th - (i + .5) / 6 * Math.PI * 2 + Math.PI / 6; d = Math.atan2(Math.sin(d), Math.cos(d)); k -= .009 * Math.exp(-((d / .035) ** 2)); } k += .0035 * Math.sin(th * 5 + v * 9) * Math.sin(v * 7 + th * 2); return [Math.sin(th) * a * r * k, Math.cos(th) * b * r * k]; };
  function capGeo(o) {
    const g = new T.BufferGeometry(), P = [], U = [], I = [], h = o.h || .093, n = 96, m = 22;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const v = j / m, th = i / n * Math.PI * 2, f = Math.max(0, Math.cos(th)), b = Math.max(0, -Math.cos(th)), [x, z] = crownR(o, th, v);
      P.push(x, Math.pow(Math.sin(v * Math.PI / 2), .90) * h * (1 + (o.trucker ? .15 : .06) * f * (1 - v * v)) - .010 * b * (1 - v), z); U.push(i / n, v * .5);
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function billGeo(o) {
    const P = [], U = [], I = [], n = 40, m = 12, L = o.bill || .070, arch = o.flat ? .008 : .021, y0 = .002;
    for (const side of [0, 1]) for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const t = i / n * 2 - 1, th = t * 1.15, v = j / m, [x, z] = crownR(o, th, 0), ex = L * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.5)), .62), e = Math.min(1, v * 1.6), rim = v > .95 ? .0012 : 0;
      P.push(x * (.97 + v * .05), y0 - side * (.0032 - rim) - rim * (1 - side) - arch * (t * t) * e - v * v * .007, z * .97 + ex * v); U.push(i / n, .55 + v * .42);
    }
    const w = n + 1, s = (m + 1) * w; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * w + i; I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); const q = k + s; I.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); } for (let i = 0; i < n; i++) { const k = m * w + i, q = k + s; I.push(k, q, k + 1, k + 1, q, q + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function rope(o) { const p = []; for (let i = 0; i <= 24; i++) { const th = (i / 12 - 1) * 1.12, [x, z] = crownR(o, th, .05); p.push(V(x * 1.025, .0095, z * 1.025)); } const c = document.createElement('canvas'); c.width = 16; c.height = 8; const x = c.getContext('2d'); x.fillStyle = o.rope; x.fillRect(0, 0, 16, 8); x.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 8; i++) x.fillRect(i * .6, i, 5, 1); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(46, 1); return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(p), 60, .0024, 7), new T.MeshStandardMaterial({ map: t, roughness: .8 })); }
  function capTex(o) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), W = 1024;
    x.fillStyle = o.color; x.fillRect(0, 0, W, 512);
    if (o.camo) { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 150; i++) { x.fillStyle = o.camo[i % o.camo.length]; const px = r() * W, py = r() * 512; x.beginPath(); for (let k = 0; k < 6; k++) x.ellipse(px + r() * 44, py + r() * 30, 10 + r() * 22, 8 + r() * 13, r() * 3, 0, 7); x.fill(); } }
    if (o.mesh) { x.fillStyle = o.mesh; x.fillRect(W * .19, 256, W * .62, 256); x.strokeStyle = 'rgba(255,255,255,.10)'; for (let i = W * .19; i < W * .81; i += 7) for (let j = 256; j < 512; j += 9) x.strokeRect(i, j, 5, 7); }
    x.globalAlpha = .07; for (let i = 0; i < 9000; i++) { x.fillStyle = i % 2 ? '#000' : '#fff'; x.fillRect(Math.random() * W, Math.random() * 512, 3, 1.2); } x.globalAlpha = 1; { const g = x.createLinearGradient(0, 512, 0, 490); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); } if (o.faded) { x.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 60; i++) { x.beginPath(); x.ellipse(Math.random() * W, 256 + Math.random() * 256, 60, 26, Math.random() * 3, 0, 7); x.fill(); } }
    x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 2; for (let k = 0; k < 6; k++) { const u = (k + .5) / 6 * W; x.beginPath(); x.moveTo(u, 256); x.lineTo(u, 512); x.stroke(); }
    for (let k = 0; k < 7; k++) { x.strokeStyle = 'rgba(0,0,0,.16)'; x.beginPath(); x.moveTo(0, 230 - k * 30); x.lineTo(W, 230 - k * 30); x.stroke(); }
    // front of the crown wraps the seam: draw the patch twice
    for (const cx of [0, W]) { x.save(); x.translate(cx, 420);
      if (o.patch === 'trout') { x.fillStyle = '#cdb489'; x.beginPath(); x.roundRect(-62, -44, 124, 84, 12); x.fill(); x.strokeStyle = '#5b452c'; x.lineWidth = 4; x.stroke(); x.fillStyle = '#5a4b30'; x.beginPath(); x.ellipse(-6, -2, 36, 12, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(26, -2); x.lineTo(46, -16); x.lineTo(42, -2); x.lineTo(46, 12); x.fill(); x.fillStyle = '#b8543a'; x.fillRect(-34, -4, 56, 4); }
      if (o.patch === 'shield') { x.fillStyle = '#e9e7df'; x.beginPath(); x.moveTo(-66, -30); x.quadraticCurveTo(0, -50, 66, -30); x.lineTo(74, 12); x.lineTo(44, 40); x.lineTo(-44, 40); x.lineTo(-74, 12); x.closePath(); x.fill(); x.strokeStyle = '#3a3b3e'; x.lineWidth = 3; x.stroke(); x.fillStyle = '#34363a'; x.font = '800 25px Arial,sans-serif'; x.textAlign = 'center'; x.fillText('BIGHORN', 0, -8); x.beginPath(); x.moveTo(-46, 28); x.lineTo(-22, 4); x.lineTo(-10, 15); x.lineTo(8, 0); x.lineTo(24, 16); x.lineTo(32, 9); x.lineTo(48, 28); x.fill(); }
      if (o.patch === 'duck') { x.fillStyle = '#e8e2d2'; x.beginPath(); x.moveTo(-34, 6); x.quadraticCurveTo(-4, -6, 14, -14); x.quadraticCurveTo(26, -26, 34, -14); x.lineTo(46, -10); x.lineTo(32, -6); x.quadraticCurveTo(22, 14, -10, 16); x.fill(); x.fillStyle = '#4a6b8a'; x.beginPath(); x.moveTo(-4, 2); x.lineTo(-30, -38); x.lineTo(16, -8); x.fill(); x.fillStyle = '#2f6b4b'; x.beginPath(); x.arc(26, -15, 9, 0, 7); x.fill(); x.fillStyle = '#c9852f'; x.fillRect(33, -15, 14, 4); }
      if (o.patch === 'word') { x.fillStyle = '#f2ead6'; x.font = '700 34px Arial,sans-serif'; x.textAlign = 'center'; x.fillText('MONTANA', 0, 8); x.fillRect(-84, 18, 168, 4); }
      if (o.patch === 'round') { x.fillStyle = '#d9d2c0'; x.beginPath(); x.arc(0, 0, 40, 0, 7); x.fill(); x.fillStyle = '#4a5138'; x.beginPath(); x.moveTo(-28, 14); x.lineTo(-8, -18); x.lineTo(4, -2); x.lineTo(14, -14); x.lineTo(30, 14); x.fill(); }
      x.restore(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function mirror(a, b) { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
  function shades(o, prof) {
    const g = new T.Group(), fr = new T.MeshStandardMaterial({ color: o.frame, roughness: .28, metalness: .02 }), lens = new T.MeshStandardMaterial({ map: mirror(o.lens, o.lens2 || o.lens), metalness: o.dark ? .55 : .92, roughness: .05, envMapIntensity: o.dark ? 1.1 : 1.7, side: T.DoubleSide });
    const temple = (a0, y, h, th) => { for (const s of [-1, 1]) { const p = [], ix = [], e = o.tuck ? [[a0, 0], [.84, 0], [.9, 0]] : [[a0, 0], [1.25, 0], [1.5, 0], [1.85, .0], [2.05, -.012]]; e.forEach(([a, dy], i) => { const r = prof(Math.min(a, 1.9)) + .0035, hh = h * (1 - i * .10); for (const [sy, sr] of [[.5, 0], [.5, th], [-.5, th], [-.5, 0]]) p.push(s * Math.sin(a) * (r + sr), y + dy + sy * hh, .03 + Math.cos(a) * (r + sr)); }); for (let i = 0; i < e.length - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setIndex(ix); const n = q.toNonIndexed(); n.computeVertexNormals(); const M = new T.Mesh(n, fr.clone()); M.material.side = T.DoubleSide; g.add(M); } };
    if (o.kind === 'shield') { // one big wraparound lens
      const A = 1.03, n = 56, m = 14, p = [], uv = [], ix = [], r0 = prof(0) + .0085, r1 = prof(A) + .0055, R = a => Math.max(r0 + (r1 - r0) * Math.pow(Math.abs(a) / A, 1.7), prof(Math.abs(a)) + .004), top = a => .0205 - .004 * Math.pow(Math.abs(a) / A, 3), bot = a => { const u = Math.abs(a) / A; return -.031 + .030 * Math.exp(-((a / .125) ** 2)) + .020 * Math.pow(u, 3.2); };
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = (i / n * 2 - 1) * A, v = j / m, y = bot(a) + (top(a) - bot(a)) * v, r = R(a) + (1 - (v * 2 - 1) ** 2) * .003 - (1 - v) * .003; p.push(Math.sin(a) * r, y, .03 + Math.cos(a) * r); uv.push(i / n, v); }
      const w = n + 1; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * w + i; ix.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); g.add(new T.Mesh(q, lens));
      const at = (j, i) => { const k = (j * w + i) * 3; return V(p[k], p[k + 1], p[k + 2]); }, t = [], b = []; for (let i = 0; i <= n; i += 2) { t.push(at(m, i)); b.push(at(0, i)); } for (const [c, r] of [[t, .0026], [b, .0015]]) g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(c), 80, r, 7), fr)); for (const i of [0, n]) g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([at(0, i), at(m >> 1, i), at(m, i)]), 8, .0028, 7), fr)); temple(A, .006, .0125, .003);
    } else { // thick acetate frames
      const W = .0230, H = .0192, N = 44, out = (k, e) => { const s = []; for (let i = 0; i < N; i++) { const t = i / N * Math.PI * 2, c = Math.cos(t), q = Math.sin(t); s.push(new T.Vector2(Math.sign(c) * Math.pow(Math.abs(c), .86) * (W + e), Math.sign(q) * Math.pow(Math.abs(q), q > 0 ? .74 : .90) * (H + e * (q > 0 ? 1.25 : .8)) + (q > 0 ? k * c * .0022 : 0))); } return s; };
      for (const s of [-1, 1]) { const ring = new T.Shape(out(s, .0042)); ring.holes.push(new T.Path(out(s, 0))); const G = new T.ExtrudeGeometry(ring, { depth: .0034, bevelEnabled: true, bevelThickness: .0008, bevelSize: .0008, bevelSegments: 2, curveSegments: 1 }), P = out(s, .001), lg = new T.ShapeGeometry(new T.Shape(P)); const lp = lg.attributes.position, lu = lg.attributes.uv; for (let i = 0; i < lp.count; i++) { lu.setXY(i, .5 + lp.getX(i) / W / 2, .5 + lp.getY(i) / H / 2); } lg.computeVertexNormals(); const ln = lg.attributes.normal; for (let i = 0; i < lp.count; i++) { const t = V(lp.getX(i) * 9, lp.getY(i) * 9, 1).normalize(); ln.setXYZ(i, t.x, t.y, t.z); }
        const c = new T.Group(); c.add(new T.Mesh(G, fr), new T.Mesh(lg, lens)); c.children[1].position.z = .0022; c.position.set(s * .0325, -.0035, .03 + prof(.36) * Math.cos(.36) + .0045); c.rotation.set(.05, s * .20, 0); g.add(c); }
      g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(-.0095, .0035, .036 + prof(.12)), V(0, .0066, .0385 + prof(0)), V(.0095, .0035, .036 + prof(.12))]), 10, .0030, 8), fr)); if (!o.tuck) temple(.78, .0085, .0095, .0034);
    } return g;
  }
  // the head's outline at eye level without the nose dip
  BH.CREW = [
    { id: 'beard', name: 'Red', line: 'Gray sun shirt', cap: { color: '#4b4a4f', patch: 'shield', flat: 1, bill: .074, rope: '#d9d6cc' }, shades: { kind: 'shield', lens: '#2a56e6', lens2: '#1b9be0', frame: '#f2f2ef' }, fur: .0058, star: 1 },
    { id: 'hood', name: 'Dutch', line: 'Trout-print hoodie', shades: { kind: 'acetate', lens: '#2b3138', lens2: '#5b564e', dark: 1, frame: '#0f0f10', tuck: 1 }, hood: 1, fur: .0048, star: 1 },
    { id: 'guide', name: 'Boone', line: 'Brown camo hoodie', cap: { color: '#6b6a4c', camo: 0, trucker: 1, mesh: '#5b5a40', patch: 'duck' }, guide: 1 },
    { id: 'black', name: 'Deacon', line: 'Olive cap, black tee', cap: { color: '#585b3f', patch: 'round' }, shades: { kind: 'acetate', lens: '#28323c', dark: 1, frame: '#1a1a1a' } },
    { id: 'red', name: 'Tank', line: 'Tan trucker, olive tee', cap: { color: '#a98f63', mesh: '#1e1c1a', patch: 'word', trucker: 1 }, shades: { kind: 'shield', lens: '#6a5630', lens2: '#a8803c', frame: '#26221e' } },
    { id: 'camo', name: 'Ghost', line: 'Snow-camo hood', shades: { kind: 'shield', lens: '#17191c', lens2: '#2a2d33', dark: 1, frame: '#0c0c0c', tuck: 1 }, hood: 1, fur: .009 }];
  let BONES, KIDS;
  const X1 = V(1, 0, 0), t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), eu = new T.Euler(), m1 = new T.Matrix4();
  const basis = (x, y, z, q) => q.setFromRotationMatrix(m1.makeBasis(x, y, z));
  // rotation taking the frame (a,b) to (c,d); a/c exact, b/d as near as possible
  const A = V(), B = V(), C = V(), qa = Q(), qb = Q();
  const frame = (a, b, q) => { A.copy(a).normalize(); C.crossVectors(A, b).normalize(); B.crossVectors(C, A); return basis(A, B, C, q); };
  const between = (a, b, c, d, q) => { frame(a, b, qa); frame(c, d, qb); return q.copy(qb).multiply(qa.invert()); };

  class Person {
    constructor(def, assets) {
      this.def = def; const [js, tb, tbn, th, thn, tf] = assets, root = this.root = new T.Group();
      this.rest = {}; BONES.forEach(b => this.rest[b[0]] = V(b[1], b[2], b[3])); this.bone = {}; const bones = BONES.map(b => { const o = new T.Bone(); o.position.set(b[1], b[2], b[3]); root.add(o); this.bone[b[0]] = o; return o; });
      const inv = BONES.map(b => new T.Matrix4().makeTranslation(-b[1], -b[2], -b[3])); this.skel = new T.Skeleton(bones, inv); this.R = {}; this.W = {}; BONES.forEach(b => { this.R[b[0]] = Q(); this.W[b[0]] = V(b[1], b[2], b[3]); });
      const mk = (g, map, nm, ns, r, kind, fur) => { const m = new T.SkinnedMesh(g, flesh(new T.MeshStandardMaterial({ map, normalMap: nm, normalScale: new T.Vector2(ns, ns), roughness: r, metalness: 0, envMapIntensity: .9 }), kind, def, fur)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.bind(this.skel, new T.Matrix4()); root.add(m); return m; };
      this.body = mk(geo(js.b), tb, tbn, 1, .88, 'b'); this.body.material.side = T.DoubleSide; this.body.material.shadowSide = T.FrontSide; this.head = mk(morph(geo(js.h), js.h), th, thn, .9, .6, 'h'); this.tex = [tb, tbn, th, thn]; this.smile = .15; this.grin = .15;
      if (tf) { const f = this.fur = mk(furGeo(this.head.geometry, bin(js.f, Uint16Array)), th, thn, .3, .6, 'f', tf); f.castShadow = false; f.renderOrder = 1; }
      const hat = this.hat = new T.Group(); root.add(hat);
      if (def.cap) {
        const t = capTex(def.cap), m = new T.MeshStandardMaterial({ map: t, roughness: .92, side: T.DoubleSide }), c = new T.Group(), a = new T.Mesh(capGeo(def.cap), m), b = new T.Mesh(billGeo(def.cap), m); c.add(a, b, new T.Mesh(new T.SphereGeometry(.0065, 12, 8).scale(1, .55, 1).translate(0, .0935, 0), m)); if (def.cap.rope) c.add(rope(def.cap)); c.scale.setScalar(def.capS || 1);
        c.traverse(o => { o.castShadow = true; }); c.position.set(0, 1.701, .012); c.rotation.x = -.10; hat.add(c);
      }
      if (def.shades) { const s = shades(def.shades, this.profile(1.688)); s.position.set(0, 1.688, .006); s.rotation.x = .04; s.scale.setScalar(def.hood ? 1.0 : 1.0); hat.add(s); this.shades = s; }
      // hand frames from the rest pose
      this.hand = {}; for (const s of ['L_', 'R_']) { const w = this.rest[s + 'Hand'], i = this.rest[s + 'Finger1'], p = this.rest[s + 'Finger4'], mid = this.rest[s + 'Finger2'], grip = i.clone().sub(p).normalize(), fing = mid.clone().sub(w); fing.addScaledVector(grip, -fing.dot(grip)).normalize(); const palm = V().crossVectors(grip, fing).multiplyScalar(s === 'L_' ? -1 : 1).normalize();
        this.hand[s] = { grip, fing, palm, off: fing.clone().multiplyScalar(.082).addScaledVector(palm, .026).addScaledVector(grip, .004) }; }
      this.curl = { L_: .5, R_: .5 }; this.t = Math.random() * 9;
      this.ph = def.id.length * 1.7 + def.id.charCodeAt(0); this.near = 9;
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
      // nobody stands perfectly still
      const o = this.t * .8 + this.ph, k = P.breathe, n1 = Math.sin(o * .61) * .6 + Math.sin(o * .37 + 1) * .4, n2 = Math.sin(o * .47 + 2) * .6 + Math.sin(o * .83) * .4, n3 = Math.sin(o * .53 + 4) * .5 + Math.sin(o * 1.13) * .3; const E1 = q3.setFromEuler(eu.set(n3 * .014 * k, n2 * .022 * k, n1 * .015 * k));
      W.Pelvis.copy(P.hip); W.Pelvis.x += n1 * .010 * k; W.Pelvis.y += br * .3; R.Pelvis.copy(P.hipQ);
      // chest rotation is shared along the spine
      q1.copy(P.hipQ).slerp(P.chest, .3); this.child('Spine', q1); q1.copy(P.hipQ).slerp(P.chest, .68); this.child('Spine1', q1); q2.setFromAxisAngle(X1, -br * 2); q1.copy(P.chest).multiply(q2).multiply(E1); this.child('Spine2', q1);
      q1.copy(P.chest).slerp(P.headQ, .45); this.child('Neck', q1); q4.copy(P.headQ).multiply(q3.setFromEuler(eu.set(n2 * .022 * k, n3 * .05 * k, n2 * .018 * k))); this.child('Head', q4); this.smile += (this.grin - this.smile) * Math.min(1, dt * 5); this.head.morphTargetInfluences[0] = this.smile; if (this.fur) { this.fur.morphTargetInfluences[0] = this.smile; this.fur.visible = this.near < 3.4; }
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
    async load(get, ids) { BONES = BONES || await get.json('assets/crew/bones.json'); const out = {}; await Promise.all(ids.map(async id => { const d = BH.CREW.find(c => c.id === id), p = 'assets/crew/' + id; out[id] = new Person(d, await Promise.all([get.json(p + '.json'), get.tex(p + '_b.jpg', 1), get.tex(p + '_bn.jpg', 0), get.tex(p + '_h.jpg', 1), get.tex(p + '_hn.jpg', 0), d.fur ? get.tex(p + '_f.png', 0) : null])); })); return out; }, Person
  };
})();
