/* Draws a hole. Sky, clouds, sea, grass, sand, trees and buildings are all generated in code at load time. */
(function (G) {
  const T = THREE, { mix, clamp, rng, noise } = G.Course;
  const C = h => new T.Color(h), V3 = (x, y, z) => new T.Vector3(x, y, z);
  const SKIES = {
    morning: { sun: [-0.66, 0.40, -0.46], top: '#2660ab', mid: '#7dadd8', hor: '#e9dfca', sunC: '#ffe7c4', light: 3.5, amb: 1.0, ground: '#6d6f45', deep: '#0b3a55', shal: '#2f8f93', fog: 0.0005, cloud: .22, exp: 1.0 },
    noon: { sun: [0.50, 0.66, 0.34], top: '#1f5ba6', mid: '#74a8d6', hor: '#cddde6', sunC: '#fff6e8', light: 3.7, amb: 1.0, ground: '#6d7545', deep: '#07395c', shal: '#2a9a9c', fog: 0.00045, cloud: .27, exp: .95 },
    dusk: { sun: [0.46, 0.21, -0.86], top: '#2a5296', mid: '#7596c0', hor: '#f2a868', sunC: '#ffcf9c', light: 4.2, amb: 1.35, ground: '#66664a', deep: '#17354b', shal: '#3d7f80', fog: 0.0006, cloud: .20, exp: 1.12 }
  };
  const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

  const dataTex = (d, n, m, o) => { const t = new T.DataTexture(d, n, m || n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; Object.assign(t, o); t.needsUpdate = true; return t; };
  const NOISE = (() => { // tiling noise, shared by every surface
    const n = 256, d = new Uint8Array(n * n * 4), r = rng(5), layer = (p) => { const g = Array.from({ length: p * p }, () => r()); return (x, y) => { x = x / n * p; y = y / n * p; const xi = x | 0, yi = y | 0, f = x - xi, q = y - yi, u = f * f * (3 - 2 * f), v = q * q * (3 - 2 * q), at = (a, b) => g[(b % p) * p + a % p]; return mix(mix(at(xi, yi), at(xi + 1, yi), u), mix(at(xi, yi + 1), at(xi + 1, yi + 1), u), v); }; };
    const L = [4, 8, 16, 32, 64, 128].map(layer), M = [5, 10, 20, 40, 80].map(layer);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      d[i] = 255 * (L[0](x, y) * .4 + L[1](x, y) * .28 + L[2](x, y) * .18 + L[3](x, y) * .14);
      d[i + 1] = 255 * (M[1](x, y) * .3 + M[2](x, y) * .3 + M[3](x, y) * .4);
      d[i + 2] = 255 * (L[4](x, y) * .5 + L[5](x, y) * .5); d[i + 3] = 255 * r();
    }
    return dataTex(d, n);
  })();
  // a patch of turf seen from above, drawn blade by blade: r brightness, gb surface lean, a hue
  const GRASS = (() => {
    const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(8); g.fillStyle = 'rgb(38,128,0)'; g.fillRect(0, 0, n, n); g.lineCap = 'round';
    for (let i = 0; i < 15000; i++) { const k = i / 15000, x = r() * n, y = r() * n, a = r() * 6.28, l = 7 + r() * 17, v = 48 + k * 150 + r() * 52 | 0, b = r() * 255 | 0, cx = x + Math.cos(a) * l * .5 + (r() - .5) * 6, cy = y + Math.sin(a) * l * .5 + (r() - .5) * 6; g.strokeStyle = `rgb(${Math.min(255, v)},${b},0)`; g.lineWidth = 1 + r() * 1.5; for (const ox of [0, x < 26 ? n : x > n - 26 ? -n : 0]) for (const oy of [0, y < 26 ? n : y > n - 26 ? -n : 0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(cx + ox, cy + oy, x + Math.cos(a) * l + ox, y + Math.sin(a) * l + oy); g.stroke(); } }
    const s = g.getImageData(0, 0, n, n).data, d = new Uint8Array(n * n * 4), h = (x, y) => s[((y + n) % n * n + (x + n) % n) * 4];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = s[i]; d[i + 1] = clamp(128 + (h(x - 1, y) - h(x + 1, y)) * .5, 0, 255); d[i + 2] = clamp(128 + (h(x, y - 1) - h(x, y + 1)) * .5, 0, 255); d[i + 3] = s[i + 1]; }
    return dataTex(d, n);
  })();
  // leaf sprays used on every tree and bush: 0 broad leaves, 1 needles
  const leafTex = kind => {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(30 + kind); g.lineCap = 'round';
    if (kind === 0) {
      for (let i = 0; i < 9; i++) { const a = r() * 6.28; g.strokeStyle = 'rgb(70,64,48)'; g.lineWidth = 2; g.beginPath(); g.moveTo(n / 2, n / 2); g.lineTo(n / 2 + Math.cos(a) * 96, n / 2 + Math.sin(a) * 96); g.stroke(); }
      for (let i = 0; i < 620; i++) { const k = i / 620, a = r() * 6.28, q = Math.pow(r(), .62) * (104 + 16 * Math.sin(a * 5)), x = n / 2 + Math.cos(a) * q, y = n / 2 + Math.sin(a) * q, v = 70 + k * 120 + r() * 60 | 0; g.save(); g.translate(x, y); g.rotate(a + (r() - .5) * 2.2); g.fillStyle = `rgb(${v * .93 | 0},${v},${v * .62 | 0})`; g.beginPath(); g.ellipse(0, 0, 5 + r() * 5.5, 2 + r() * 2.2, 0, 0, 7); g.fill(); g.restore(); }
    } else for (let b = 0; b < 15; b++) { // branchlets with needles
      const a0 = -1.57 + (b - 7) * .19 + (r() - .5) * .1, L = 200 - Math.abs(b - 7) * 11; for (let i = 0; i < 52; i++) { const k = i / 52, x = n / 2 + Math.cos(a0) * L * k + (b - 7) * 1.5, y = n - 8 + Math.sin(a0) * L * k, v = 60 + r() * 120 + k * 40 | 0; g.strokeStyle = `rgb(${v * .8 | 0},${v},${v * .66 | 0})`; g.lineWidth = 1.5; for (const s of [-1, 1]) { const a = a0 + s * (.55 + r() * .5), l = 9 + r() * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
    }
    const s = g.getImageData(0, 0, n, n).data, d = new Uint8Array(s); for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 40) { d[i] = 96; d[i + 1] = 112; d[i + 2] = 62; }
    return dataTex(d, n, n, { wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping, flipY: false });
  };

  // coloured geometry assembled from parts, with smooth normals
  function merge(parts) {
    let n = 0; const gs = parts.map(([g, col, fn]) => { if (fn) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v[0], v[1], v[2]); } g.computeVertexNormals(); } g = g.index ? g.toNonIndexed() : g; n += g.attributes.position.count; return [g, col]; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3); let o = 0;
    for (const [g, col] of gs) { const p = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < p.count; i++, o++) { const c = typeof col === 'function' ? col(p.getX(i), p.getY(i), p.getZ(i)) : col; P.set([p.getX(i), p.getY(i), p.getZ(i)], o * 3); N.set([m.getX(i), m.getY(i), m.getZ(i)], o * 3); K.set([c.r, c.g, c.b], o * 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(K, 3)); return g;
  }

  // foliage: leaf cards spread through a set of ellipsoids, shaded as one soft volume
  function foliage(clumps, per, size, seed, needles, centre) {
    const r = rng(seed), P = [], N = [], U = [], K = [], I = [], up = V3(0, 1, 0), a = V3(), b = V3(), n = V3();
    clumps.forEach(([cx, cy, cz, rx, ry], q) => {
      for (let i = 0; i < per; i++) {
        const u = r() * 2 - 1, t = r() * 6.28, k = .55 + .48 * Math.pow(r(), .5), s = Math.sqrt(1 - u * u), dx = Math.cos(t) * s, dy = u, dz = Math.sin(t) * s, x = cx + dx * rx * k, y = cy + dy * ry * k, z = cz + dz * rx * k, S = size * (.7 + r() * .6);
        n.set(dx, dy * rx / ry * .7 + .1, dz).normalize(); if (needles) { n.set(dx, .25, dz).normalize(); } a.set(r() - .5, r() - .5, r() - .5).cross(n).normalize(); b.crossVectors(n, a).normalize(); if (needles) { b.set(dx, -.42 + r() * .5, dz).normalize(); a.crossVectors(b, up).normalize(); const w = (r() - .5) * 2.2; n.crossVectors(a, b); a.multiplyScalar(Math.cos(w)).addScaledVector(n, Math.sin(w)); }
        n.set((x - centre[0]) * .5 + dx, (y - centre[1]) * .5 / Math.max(.5, centre[2]) + dy + .35, (z) * .5 + dz).normalize(); const o = P.length / 3, ao = clamp(.42 + .5 * (k - .55) / .48 + .32 * dy + .1 * (y - centre[1]) / centre[2], .22, 1.05) * (.86 + r() * .28);
        for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + (a.x * e + b.x * f) * S * .5, y + (a.y * e + b.y * f) * S * .5, z + (a.z * e + b.z * f) * S * .5); N.push(n.x, n.y, n.z); U.push(e * .5 + .5, f * .5 + .5); K.push(ao, r.h = (q * .37 + i * .013) % 1); } I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(K, 2)); g.setIndex(I); return g;
  }
  const limb = (a, b, r0, r1) => { const A = V3(...a), B = V3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r1, r0, d.length(), 7, 3); g.translate(0, d.length() / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())); g.translate(...a); return g; };
  const core = L => L.map(([x, y, z, a, b]) => { const g = new T.SphereGeometry(1, 9, 6).scale(a * .5, b * .45, a * .5).translate(x, y + b * .12, z), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * .25, 1, n.getZ(i) * .25); return [g, C('#3a4a24')]; });
  const bark = c0 => { const a = C(c0), b = C('#8d8072'); return (x, y, z) => a.clone().lerp(b, clamp(noise(x * 9 + 3, y * 2.3 + z * 9) * .9 + .35, 0, 1)); }, wob = (x, y, z) => [x + noise(y * .5, z * 2 + 4) * .16, y, z + noise(y * .5 + 9, x * 2) * .16];

  const FOG = `uniform vec3 fogC;uniform vec3 fogS;uniform float fogD;uniform vec3 sunD;
    vec3 haze(vec3 c,vec3 wp){vec3 v=wp-cameraPosition;float d=length(v);float f=1.-exp(-d*fogD);float s=pow(max(dot(v/d,sunD),0.),5.);return mix(c,mix(fogC,fogS,s*.55),clamp(f,0.,1.));}`;
  const SKYUV = `vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,sqrt(clamp(d.y,0.,1.)));}`;

  // ground colour, shared by the terrain and the standing blades so they always match
  const TURF = `uniform sampler2D noise,sdf,grassT;uniform vec4 rect;
    vec3 L(float r,float g,float b){return pow(vec3(r,g,b),vec3(2.2));}
    float tee(vec2 p){vec2 d=abs(p+vec2(0.,1.))-vec2(3.2,4.6);return 1.3-length(max(d,0.))-min(max(d.x,d.y),0.);}
    vec3 turf(vec2 p,vec4 s,float te,vec4 n1,vec4 n2,float aa,vec2 vd,out float longG){
      float fw=s.r,gr=s.g;
      vec3 dry=L(.66,.60,.38);
      vec3 deepC=mix(L(.565,.535,.33),L(.39,.45,.22),smoothstep(.3,.7,n1.r*.6+n2.g*.45));
      vec3 rghC=mix(L(.285,.405,.155),L(.36,.46,.19),n2.r);rghC=mix(rghC,dry,smoothstep(.62,.95,n1.g+n2.r*.25-.1)*.22);
      vec2 md=normalize(vec2(.22,1.));float sx=p.x*md.y-p.y*md.x,sy=dot(p,md);
      float st=smoothstep(-.09,.09,sin(sx*.62))*2.-1.,s2=smoothstep(-.09,.09,sin(sy*.40+.7))*2.-1.;float an=dot(vd,md),a2=dot(vd,vec2(md.y,-md.x));
      vec3 fwC=mix(L(.375,.525,.205),L(.425,.555,.225),n2.r*.7+n1.g*.3);fwC*=1.+st*(.035+.12*an)+s2*(.02+.07*a2);fwC=mix(fwC,dry,smoothstep(.66,1.,n1.r+n2.b*.2-.05)*.18);
      vec2 gd=vec2(.86,.5);float g1=smoothstep(-.14,.14,sin(dot(p,gd)*2.9))*2.-1.,g2=smoothstep(-.14,.14,sin(dot(p,vec2(-gd.y,gd.x))*2.9))*2.-1.;
      vec3 grC=mix(L(.435,.60,.27),L(.47,.625,.29),n2.r);grC*=1.+g1*(.022+.06*dot(vd,gd))+g2*(.018+.05*dot(vd,vec2(-gd.y,gd.x)));
      vec3 frC=L(.37,.525,.205);
      float dp=smoothstep(-11.,-17.,max(fw,gr)+n2.g*5.-2.)*smoothstep(26.,46.,length(p*vec2(1.5,1.)-vec2(0.,8.))+n2.r*10.);longG=mix(.55,1.,dp);
      vec3 c=mix(rghC,deepC,dp);
      float f1=smoothstep(-2.5-aa,-2.1+aa,fw);c=mix(c,rghC*1.13,f1);longG=mix(longG,.32,f1);
      float f2=smoothstep(-aa,aa,fw);c=mix(c,fwC,f2);longG=mix(longG,.13,f2);
      float f3=smoothstep(-1.4-aa,-1.4+aa,gr);c=mix(c,frC,f3);longG=mix(longG,.11,f3);float f4=smoothstep(-aa,aa,gr);c=mix(c,grC,f4);longG=mix(longG,.02,f4);
      c=mix(c,rghC,smoothstep(-1.6,-1.5,te)*(1.-f2));float f5=smoothstep(-aa,aa,te);c=mix(c,fwC*1.04*(1.+(step(0.,sin(p.y*3.4))*2.-1.)*.05),f5);longG=mix(longG,.10,f5);
      return c;}`;

  function sdfTex(c) {
    const { X0, X1, Y0, Y1 } = c.bounds, w = X1 - X0, h = Y1 - Y0, a = new Uint16Array(w * h * 4), f = T.DataUtils.toHalfFloat;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = X0 + i + .5, y = Y0 + j + .5, o = (j * w + i) * 4; a[o] = f(clamp(c.sd.fair(x, y), -40, 40)); a[o + 1] = f(clamp(c.sd.green(x, y), -40, 40)); a[o + 2] = f(clamp(c.sd.bunk(x, y), -40, 40)); a[o + 3] = f(clamp(c.sd.land(x, y), -60, 60)); }
    const t = new T.DataTexture(a, w, h, T.RGBAFormat, T.HalfFloatType); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t;
  }
  function shadeTex(c, sun, lay, folk) { // sun shadows (r) and soft occlusion (g) from trees, painted once
    const { X0, X1, Y0, Y1 } = c.bounds, k = 3, cv = document.createElement('canvas'); cv.width = (X1 - X0) * k; cv.height = (Y1 - Y0) * k; const r = rng(4);
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); const sl = Math.min(3.6, Math.hypot(sun.x, sun.z) / sun.y), dir = Math.atan2(-sun.z, -sun.x), cs = Math.cos(dir), sn = Math.sin(dir), px = (x, z) => [(x - X0) * k, (Y1 + z) * k];
    g.globalCompositeOperation = 'multiply'; const dab = (x, z, rr, a, col, st) => { const [u, v] = px(x, z), gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(.6, `rgba(${col},${a * .8})`); gr.addColorStop(1, `rgba(${col},0)`); g.save(); g.translate(u, v); g.rotate(dir); g.scale(rr * k * (st || 1), rr * k); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
    const cast = (t, L, tr) => { const c_ = Math.cos(-t.rot), s_ = Math.sin(-t.rot); for (const [cx, cy, cz, rx, ry] of L) for (let i = 0; i < 11; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * rx * .95, lx = cx + Math.cos(a) * q, lz = cz + Math.sin(a) * q, ly = cy + (r() - .5) * ry * 1.4, wx = t.x + (lx * c_ - lz * s_) * t.s, wz = t.z + (lx * s_ + lz * c_) * t.s, h = Math.max(0, ly * t.s) * sl; dab(wx + cs * h, wz + sn * h, (.45 + r() * .75) * rx * .42 * t.s, .62, '0,255,255', 1.25); }
      if (tr) { const [u, v] = px(t.x, t.z); g.save(); g.translate(u, v); g.rotate(dir); g.fillStyle = 'rgba(0,255,255,.75)'; g.fillRect(0, -.24 * k * t.s, tr * t.s * sl * k, .48 * k * t.s); g.restore(); } dab(t.x, t.z, (tr ? 2.4 : 1.4) * t.s, .55, '255,0,255'); };
    for (const t of c.trees) cast(t, lay[t.kind], t.kind ? 5 : 5.6); for (const b of c.bushes) cast(b, [[0, .4, 0, 1, .7]], 0); for (const p of folk) { dab(p[0] + cs * .8 * sl, p[2] + sn * .8 * sl, .34, .6, '0,255,255', 1 + 2.2 * sl); dab(p[0], p[2], .4, .5, '255,0,255'); }
    if (c.stand) { const S = c.stand, q = (m, h) => { g.beginPath(); for (const [a, b] of [[-S.L / 2 - m, -m], [S.L / 2 + m, -m], [S.L / 2 + m, S.W + m], [-S.L / 2 - m, S.W + m]]) { const p = S.at(a, b); g.lineTo(...px(p[0] + cs * h * sl, p[1] + sn * h * sl)); } g.closePath(); g.fill(); }; g.fillStyle = 'rgba(0,255,255,.16)'; for (let i = 0; i < 12; i++) q(.3, .4 + i * .45); g.fillStyle = 'rgba(0,255,255,.3)'; for (const m of [.5, .2, -.1]) q(m, 5.1); g.fillStyle = 'rgba(255,0,255,.18)'; for (let i = 0; i < 6; i++) q(1.8 - i * .4, 0); }
    const t = new T.CanvasTexture(cv); t.flipY = true; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t;
  }

  function create(canvas) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, stencil: false, powerPreference: 'high-performance' });
    gl.toneMapping = T.ACESFilmicToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(56, 1, .08, 6000), v4 = () => new T.Vector4(), U = {
      time: { value: 0 }, noise: { value: NOISE }, grassT: { value: GRASS }, fogC: { value: C('#fff') }, fogS: { value: C('#fff') }, fogD: { value: .001 }, sunD: { value: V3(0, 1, 0) }, sunC: { value: C('#fff') }, wind: { value: new T.Vector2(1, 0) },
      top: { value: C('#fff') }, mid: { value: C('#fff') }, hor: { value: C('#fff') }, cloud: { value: .5 }, deep: { value: C('#fff') }, shal: { value: C('#fff') }, rect: { value: v4() }, sdf: { value: null }, shade: { value: null }, skyT: { value: null }, seed: { value: 0 },
      ambS: { value: C('#fff') }, ambG: { value: C('#fff') }, holeP: { value: v4() }, hide: { value: v4() }, spot: { value: v4() }, crowdR: { value: 3.5 }
    };
    const sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); Object.assign(sun.shadow.camera, { left: -2.7, right: 2.7, top: 2.7, bottom: -2.7, near: 1, far: 40 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .014; sun.shadow.radius = 2.2; scene.add(sun, sun.target);
    scene.fog = new T.FogExp2('#fff', .0002);
    const litU = () => Object.assign(T.UniformsUtils.clone(T.UniformsLib.lights), U);
    const SHV = '#include <common>\n#include <shadowmap_pars_vertex>\n', SHF = '#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\nfloat castS(){\n#if NUM_DIR_LIGHT_SHADOWS > 0\nDirectionalLightShadow q=directionalLightShadows[0];return getShadow(directionalShadowMap[0],q.shadowMapSize,q.shadowBias,q.shadowRadius,vDirectionalShadowCoord[0]);\n#else\nreturn 1.;\n#endif\n}\n', SHC = '\n#if NUM_DIR_LIGHT_SHADOWS > 0\nvDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(wp,1.);\n#endif\n';

    /* sky: ray-marched once per hole into a texture, then reused for the dome, reflections and lighting */
    const skyRT = new T.WebGLRenderTarget(1792, 640, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, depthBuffer: false }); U.skyT.value = skyRT.texture;
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: Object.assign({ pass: { value: 0 } }, U), depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform vec3 top,mid,hor,sunC,sunD;uniform float cloud,seed,pass;uniform sampler2D noise;
      float V3(vec3 p){float k=p.y,i=floor(k),f=k-i;f=f*f*(3.-2.*f);vec2 o=vec2(.37,.61);return mix(textureLod(noise,p.xz+i*o,0.).g,textureLod(noise,p.xz+(i+1.)*o,0.).g,f);}
      float N(vec2 p){vec4 a=textureLod(noise,p,0.),b=textureLod(noise,p*3.17+.31,0.),c=textureLod(noise,p*9.3+.17,0.);return a.r*.62+b.g*.25+c.b*.13;}
      float den(vec3 p){float h=(p.y-1.)/.36;float cov=textureLod(noise,p.xz*.021+seed,0.).r;vec2 q=p.xz*.075+seed;float b=mix(N(q),V3(vec3(p.xz*.16+seed,p.y*9.)),.36);
        float th=mix(.62,.40,cloud)+(.5-cov)*.42;float prof=smoothstep(0.,.10,h)*(1.-smoothstep(.25,1.,h)*.9);float e=V3(vec3(p.xz*.62,p.y*34.));
        return clamp((b-th-(1.-prof)*.20-(e-.5)*.16)*7.5,0.,1.);}
      void main(){float az=(u.x-.5)*6.2831853,y=u.y*u.y,r=sqrt(max(0.,1.-y*y));vec3 v=vec3(cos(az)*r,y,sin(az)*r);
      vec3 c=mix(hor,mid,1.-exp(-y*7.));c=mix(c,top,1.-exp(-max(0.,y-.03)*2.3));float s=max(dot(v,sunD),0.);
      float mx=max(sunC.r,.001);vec3 gl=pow(sunC/mx,vec3(2.6))*mx;vec3 sky=c+gl*(pow(s,6.)*.07+pow(s,40.)*.12+pow(s,300.)*.35);float low=exp(-y*9.);sky+=gl*low*pow(s,3.)*.16;c=sky;
      float ci=smoothstep(.46,.86,textureLod(noise,v.xz/(v.y+.18)*vec2(.05,.16)+seed*2.,0.).r*.75+textureLod(noise,v.xz/(v.y+.18)*vec2(.13,.5),0.).g*.3)*smoothstep(.05,.35,y)*.42;c=mix(c,mix(c,sunC*1.02+.05,.72),ci);
      if(y>.006){float t0=1./y,t1=1.36/y;t1=min(t1,t0+3.2);float dt=(t1-t0)/32.,T=1.;vec3 acc=vec3(0.);float j=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))+pass)/3.;
        for(int i=0;i<32;i++){vec3 p=v*(t0+dt*(float(i)+j));float d=den(p);if(d>.01){float o=0.;for(int k=1;k<5;k++)o+=den(p+sunD*vec3(1.,1.,1.)*float(k)*.05);float li=exp(-o*.95)*.86+.14*exp(-o*.2);li*=1.-.45*exp(-d*3.);
          float ph=.72+.9*pow(s,8.);vec3 am=mix(mid,top,.35)*.62+hor*.20;float h=(p.y-1.)/.36;vec3 cc=mix(sunC,gl,.5)*li*1.12*ph+am*(.62+.6*h);float a=1.-exp(-d*dt*15.);acc+=T*a*cc;T*=1.-a;if(T<.02)break;}}
        float f=smoothstep(.012,.13,y);float A=(1.-T)*f;vec3 cl=acc/max(1.-T,.001);cl=mix(cl,sky,exp(-y*11.)*.75);c=mix(c,cl,A);}
      gl_FragColor=vec4(c/3.,1.);}`, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true
    })), qs = new T.Scene(), qc = new T.Camera(); quad.frustumCulled = false; qs.add(quad);
    const domeM = env => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, toneMapped: !env, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform sampler2D skyT;uniform vec3 sunD,sunC,ambG,fogC;${SKYUV}void main(){vec3 v=normalize(d);vec2 q=skyUV(vec3(v.x,max(v.y,.00004),v.z)),e=vec2(.8/1792.,.8/640.);vec3 c=(textureLod(skyT,q+e,0.).rgb+textureLod(skyT,q-e,0.).rgb+textureLod(skyT,q+vec2(e.x,-e.y),0.).rgb+textureLod(skyT,q+vec2(-e.x,e.y),0.).rgb)*.25;${env ? 'c=mix(c,ambG*.8,smoothstep(.02,-.06,v.y));c+=sunC*smoothstep(.985,.999,dot(v,sunD))*9.;' : 'float s=max(dot(v,sunD),0.);vec3 gl=pow(sunC/max(sunC.r,.001),vec3(2.2))*sunC.r;c+=sunC*smoothstep(.99990,.99997,s)*14.+gl*(pow(s,9000.)*3.+pow(s,1200.)*.7+pow(s,160.)*.12);c=mix(c,fogC,smoothstep(.02,-.01,v.y));'}gl_FragColor=vec4(c,1.);${env ? '' : OUT}}` });
    const sky = new T.Mesh(new T.SphereGeometry(4500, 40, 24), domeM(0)); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
    const envS = new T.Scene(); envS.add(new T.Mesh(new T.SphereGeometry(10, 40, 24), domeM(1))); const pm = new T.PMREMGenerator(gl); let envRT = null;
    const skyDone = {}; function bakeSky(key) { if (skyDone.k === key) return; skyDone.k = key; const rt = gl.getRenderTarget(); const ac = gl.autoClear, cc = new T.Color(), ca = gl.getClearAlpha(); gl.getClearColor(cc); gl.setClearColor(0, 0); gl.setRenderTarget(skyRT); gl.clear(); gl.autoClear = false; skyRT.texture.generateMipmaps = false; for (let i = 0; i < 3; i++) { if (i === 2) skyRT.texture.generateMipmaps = true; quad.material.uniforms.pass.value = i; gl.render(qs, qc); } gl.autoClear = ac; gl.setClearColor(cc, ca); gl.setRenderTarget(rt); const old = envRT; envRT = pm.fromScene(envS, 0, .1, 20); scene.environment = envRT.texture; if (old) old.dispose(); }

    const seaG = new T.CircleGeometry(5000, 48); seaG.rotateX(-Math.PI / 2);
    const sea = new T.Mesh(seaG, new T.ShaderMaterial({
      uniforms: U, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `varying vec3 w;uniform vec3 deep,shal,sunC,ambS;uniform float time;uniform sampler2D noise,sdf,skyT;uniform vec4 rect;uniform vec2 wind;${FOG}${SKYUV}
      vec2 wv(vec2 p,float t){vec2 e=vec2(.006,0.);float a=texture2D(noise,p+t).r;return vec2(texture2D(noise,p+t+e.xy).r-a,texture2D(noise,p+t+e.yx).r-a)*26.;}
      void main(){vec3 V=cameraPosition-w;float D=length(V);V/=D;
      vec2 s=wv(w.xz*.0085,time*.0032)*.9+wv(w.zx*.029+.3,-time*.0075)*.55*exp(-D*.0012)+wv(w.xz*.11,time*.016)*.42*exp(-D*.006)+wv(w.zx*.47,-time*.04)*.30*exp(-D*.03);
      float gust=texture2D(noise,w.xz*.0016+time*.0008).r;s*=.35+.8*gust;vec3 n=normalize(vec3(-s.x*.34,1.,-s.y*.34));
      vec2 uv=vec2(w.x-rect.x,-w.z-rect.y)/rect.zw;vec2 q=clamp(uv,0.002,.998);float ld=texture2D(sdf,q).a-length((uv-q)*rect.zw);vec4 a=texture2D(noise,w.xz*.03+time*.004),b=texture2D(noise,w.xz*.13-time*.012);
      float dep=smoothstep(-46.,-2.,ld+a.r*12.-6.);vec3 body=mix(deep,shal,dep*dep*.9);body*=.55+.5*max(sunD.y,.25);body=mix(body,vec3(.16,.17,.12),smoothstep(-4.,1.,ld)*.5);body+=shal*max(0.,s.x*.5+s.y*.3)*.05;
      float F=.02+.98*pow(1.-max(dot(n,V),0.),5.);F*=mix(1.,.62,smoothstep(60.,900.,D));vec3 R=reflect(-V,n);R.y=abs(R.y)+.02;vec3 sk=textureLod(skyT,skyUV(normalize(R)),3.).rgb;vec3 c=mix(body,sk,F);
      vec3 H=normalize(V+sunD);float nh=max(dot(n,H),0.);c+=sunC*(pow(nh,420.)*5.+pow(nh,60.)*.12)*smoothstep(0.,.1,sunD.y);
      float sw=ld+sin(time*.45+a.r*11.+w.x*.03)*1.6;float line=smoothstep(.74,1.,sin(sw*.62+time*.8+a.g*4.))*smoothstep(-26.,-7.,ld);float fo=smoothstep(-6.5,-1.2,sw+b.g*5.-2.5)+line*.8;fo*=smoothstep(.28,.72,b.g*.6+b.b*.55)*1.25;fo+=smoothstep(.80,.93,gust*.5+a.b*.3+b.b*.32)*.45*exp(-D*.0016);
      c=mix(c,vec3(.86,.89,.90)*(sunC*.72+ambS*.6),clamp(fo,0.,.93));
      gl_FragColor=vec4(haze(c,w),1.);${OUT}}`
    })); sea.position.y = -.15; scene.add(sea);

    const turf = new T.ShaderMaterial({
      uniforms: litU(), lights: true, vertexShader: SHV + `varying vec3 w;varying vec3 n;void main(){vec3 wp=position;w=wp;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);${SHC}}`,
      fragmentShader: SHF + `varying vec3 w;varying vec3 n;uniform sampler2D shade;uniform vec4 holeP;uniform vec3 sunC,ambS,ambG;uniform float time;${FOG}${TURF}
      void main(){vec2 p=vec2(w.x,-w.z);float hd=distance(w.xz,holeP.xz);if(hd<holeP.w)discard;
      vec2 uv=(p-rect.xy)/rect.zw;vec4 s=texture2D(sdf,uv);float gr=s.g,bk=s.b,te=tee(p);
      vec4 n1=texture2D(noise,p*.012),n2=texture2D(noise,p*.083),n3=texture2D(noise,p*.55);vec3 V=cameraPosition-w;float D=length(V);V/=D;float near=exp(-D*.045),aa=fwidth(s.r)+.03,lg;vec2 vd=normalize(vec2(-V.x,V.z)+1e-4);
      vec4 n4=(n3-.5)*.5;vec4 s2=s+vec4(n4.r+n4.b,n4.g*.12,n4.b*.35,0.);
      vec3 c=turf(p,s2,te,n1,n2,aa,vd,lg);
      {float mo=texture2D(noise,p*.23).g*.6+texture2D(noise,p*.61+.4).r*.4-.5;c*=1.+mo*mix(.34,.10,smoothstep(-1.6,-.6,s.g))*exp(-D*.022);c=mix(c,c*vec3(1.14,1.03,.70),clamp(mo*1.6,0.,1.)*exp(-D*.02)*.8);}
      vec4 g1=texture2D(grassT,p*2.3),g2=texture2D(grassT,vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8)*.43),g3=texture2D(grassT,vec2(p.y,p.x)*.085);
      float am=mix(.075,.60,pow(lg,.8));float l1=mix(.5,g1.r,near),lum=l1*.55+g2.r*.30+g3.r*.15;c*=1.+(lum-.52)*am*2.6;c=mix(c,c*vec3(1.16,1.02,.72),(g2.a-.5)*.5*am+.0);
      vec3 nn=normalize(n+vec3(g1.g-.5,0.,.5-g1.b)*near*am*1.0+vec3(g2.g-.5,0.,.5-g2.b)*am*.7+vec3(n3.g-.5,0.,n3.r-.5)*mix(.02,.26,smoothstep(.2,.8,lg)));
      float N=n.y,gls=.045*(1.-lg*.6);
      float rk=smoothstep(.84,.70,N+n2.r*.10-.05)*(1.-smoothstep(-2.,0.,gr))*(1.-smoothstep(-1.2,-.2,bk));
      if(rk>.01){float wx=smoothstep(.25,.75,abs(n.x)/(abs(n.x)+abs(n.z)+.001));vec4 ta=mix(texture2D(noise,vec2(w.x*.030,w.y*.12)),texture2D(noise,vec2(w.z*.030,w.y*.12)),wx),tb=mix(texture2D(noise,vec2(w.x,w.y)*.11),texture2D(noise,vec2(w.z,w.y)*.11),wx),tc=mix(texture2D(noise,vec2(w.x,w.y)*.5),texture2D(noise,vec2(w.z,w.y)*.5),wx);float str=ta.g,cr=tb.r,f=tc.g*.6+tc.b*.4;vec3 rc=mix(L(.36,.32,.28),L(.66,.59,.50),str*.75+f*.35-.05);rc*=.45+.75*smoothstep(.30,.62,cr*.55+f*.45);c=mix(c,rc,rk);nn=normalize(mix(nn,n+vec3(f-.5,cr-.5,str-.5)*.9,rk));gls*=1.-rk;}
      float bh=smoothstep(1.9,1.0,w.y+n2.r*1.3-.6);c=mix(c,mix(L(.80,.73,.60),L(.60,.53,.42),n3.g*.6+.3*smoothstep(.6,-.2,w.y)),bh*(1.-rk*.5));
      float ba=fwidth(bk)+.02,bs=smoothstep(-ba,ba,s2.b);
      if(bk>-1.){float rake=sin(bk*22.+n2.r*13.+n3.r*2.);vec3 sand=mix(L(.90,.855,.76),L(.82,.765,.65),n3.g*.5+n2.r*.4);sand*=.95+.10*texture2D(noise,p*2.9).b*near+.03;
        c=mix(c,c*.50,smoothstep(-.42,-.02,s2.b)*(1.-bs)*(1.-rk));c=mix(c,sand,bs);vec2 gd=normalize(vec2(dFdx(bk),dFdy(bk))+1e-5);vec3 sn=normalize(n+vec3(rake*.12*near+(n3.r-.5)*.22,0.,rake*.12*near+(n3.g-.5)*.22));nn=normalize(mix(nn,sn,bs));c*=1.-.42*smoothstep(.55,.0,s2.b)*bs;gls*=1.-bs;}
      vec2 sh=texture2D(shade,uv).rg;float cs=castS();float ndl=max(dot(nn,sunD),0.);float wrap=max(0.,dot(nn,sunD)*.75+.25);
      vec3 lit=mix(ambG,ambS,nn.y*.5+.5)*(.35+.65*sh.g)*mix(.72,1.,cs)+sunC*mix(ndl,wrap,.35*lg)*sh.r*cs;vec3 o=c*lit;
      float bl=pow(max(dot(-V,sunD),0.),3.);o+=c*vec3(1.05,1.1,.45)*sunC*bl*.42*(1.-bs)*(1.-rk)*(1.-bh)*sh.r*cs*(.35+.65*lg);
      vec3 H=normalize(V+sunD);o+=sunC*pow(max(dot(nn,H),0.),22.)*gls*sh.r*cs*(.5+l1);
      float lip=smoothstep(.016,.004,hd-holeP.w);o=mix(o,o*.72,lip);
      gl_FragColor=vec4(haze(o,w),1.);${OUT}}`
    });

    const std = o => new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: .85, metalness: 0 }, o)), lam = std;
    const LAY = [[[0, 7.0, .2, 2.5, 1.15], [-2.4, 6.2, .1, 1.9, .95], [2.5, 6.4, -.3, 1.9, .95], [.5, 6.1, 2.3, 1.8, .9], [-.3, 6.4, -2.1, 1.8, .9], [1.4, 7.3, 1.0, 1.5, .8], [-1.3, 7.4, -.8, 1.5, .8]], [[0, 3.2, 0, 2.5, .6], [0, 4.6, 0, 2.25, .6], [0, 6.0, 0, 1.95, .6], [0, 7.3, 0, 1.55, .6], [0, 8.6, 0, 1.15, .6], [0, 9.8, 0, .75, .6], [0, 10.7, 0, .35, .5]]];
    const PINE = [...Array(15)].map((_, i) => { const t = i / 14; return [Math.sin(i * 2.4) * .12, 2.5 + 8.3 * t, Math.cos(i * 2.4) * .12, 2.45 * Math.pow(1 - t, .82) + .16, .34]; });
    const leafG = [foliage(LAY[0], 64, 1.15, 3, 0, [0, 6.4, 2]), foliage(PINE, 24, 1.35, 5, 1, [0, 6.5, 6])];
    const woodG = [merge([[limb([0, -.4, 0], [.25, 3.4, .1], .34, .22), bark('#54483d'), wob], [limb([.25, 3.3, .1], [0, 6.6, .2], .22, .08), bark('#5b4e42'), wob], [limb([.2, 2.9, .1], [-2.3, 6.0, .1], .16, .05), bark('#5b4e42'), wob], [limb([.25, 3.2, .1], [2.4, 6.1, -.2], .16, .05), bark('#5b4e42'), wob], [limb([.2, 3.6, .1], [.5, 6.0, 2.2], .13, .04), bark('#5b4e42'), wob], [limb([.2, 3.7, .1], [-.3, 6.2, -2.0], .13, .04), bark('#5b4e42'), wob], ...core(LAY[0])]), merge([[limb([0, -.4, 0], [0, 10.4, 0], .27, .04), bark('#4d3f35'), wob], [new T.ConeGeometry(.7, 8, 9, 4).translate(0, 7, 0), C('#2c3d27')]])];
    const LEAFV = `attribute vec2 ao;varying vec2 u;varying vec3 w;varying vec3 n;varying vec2 k;varying vec3 tint;uniform float time;uniform vec2 wind;
      void main(){vec4 q=vec4(position,1.);mat4 M=modelMatrix;
      #ifdef USE_INSTANCING
      M=M*instanceMatrix;
      #endif
      w=(M*q).xyz;n=normalize(mat3(M)*normal);float g=sin(time*1.3+w.x*.35+w.z*.3)*.6+sin(time*3.1+w.x*1.7+w.y*2.)*.25;w.xz+=wind*g*.012*min(position.y,8.)*.6;u=uv;k=ao;tint=vec3(1.);
      #ifdef USE_INSTANCING_COLOR
      tint=instanceColor;
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
    const leafM = (kind, a, b, fl) => new T.ShaderMaterial({ side: T.DoubleSide, alphaToCoverage: true, uniforms: Object.assign({ map: { value: leafTex(kind) }, ca: { value: C(a) }, cb: { value: C(b) }, fl: { value: fl || 0 } }, U), vertexShader: LEAFV, fragmentShader: `uniform sampler2D map;uniform vec3 ca,cb,sunC,ambS,ambG;uniform float fl;varying vec2 u;varying vec3 w,n,tint;varying vec2 k;${FOG}
      void main(){vec4 t=texture2D(map,u);float lod=max(0.,log2(max(length(dFdx(u)),length(dFdy(u)))*256.));float a=(t.a-.42/(1.+lod*.55))/max(fwidth(t.a),.0001)+.5;if(a<.05)discard;vec3 V=normalize(cameraPosition-w);
      vec3 c=mix(ca,cb,clamp(t.g*1.05-.15+(k.y-.5)*.35,0.,1.))*tint;c*=.55+t.g*.75;if(fl>0.&&fract(k.y*17.3)>.62&&t.g>.62)c=mix(c,vec3(.86,.60,.035),.9);
      vec3 N=normalize(n);float l=max(0.,dot(N,sunD)*.68+.32);l*=l*1.15;vec3 o=c*(mix(ambG,ambS,N.y*.5+.5)*k.x*.95+sunC*l*mix(.35,1.,k.x));
      float bl=pow(max(dot(-V,sunD),0.),4.);o+=c*vec3(1.2,1.15,.35)*sunC*bl*.75*k.x;gl_FragColor=vec4(haze(o,w),clamp(a,0.,1.));${OUT}}` });
    const lm = [leafM(0, '#2c4020', '#7b8f3f'), leafM(1, '#233a25', '#5f7a40')], bushM = leafM(0, '#2b3a1c', '#7a8440', 1), woodM = std({ roughness: .95 }), bushG = foliage([[0, .42, 0, 1, .62], [.75, .3, .35, .7, .5], [-.6, .3, -.4, .7, .45]], 26, .72, 9, 0, [0, .3, .8]);

    // long fescue: arching stems with seed heads
    const stem = (n, seg, wd, h0, spread, sd, split) => { const r = rng(sd), P = [], K = [], I = [], B = []; for (let i = 0; i < n; i++) { const a = r() * 6.28, q = r() * spread, x = Math.cos(a) * q, z = Math.sin(a) * q, d = r() * 6.28, lean = .15 + r() * .5, h = h0 * (.6 + r() * .55), o = P.length / 3, ph = r(); for (let s = 0; s <= seg; s++) { const t = s / seg, W = wd * (1 - t * .92) * (seg > 2 && s === seg - 1 ? 1.6 : 1), lx = Math.cos(d) * lean * h * t * t, lz = Math.sin(d) * lean * h * t * t, cx = x + (split ? 0 : lx), cz = z + (split ? 0 : lz), y = h * t * (1 - lean * t * .25); P.push(cx - Math.sin(d) * W, y, cz + Math.cos(d) * W, cx + Math.sin(d) * W, y, cz - Math.cos(d) * W); K.push(t, ph, t, ph); B.push(lx, lz, lx, lz); if (s < seg) { const b = o + s * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } } const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('k', new T.Float32BufferAttribute(K, 2)); if (split) g.setAttribute('ln', new T.Float32BufferAttribute(B, 2)); g.setIndex(I); return g; };
    const tuftG = stem(9, 3, .0085, .52, .15, 6), bladeG = stem(6, 2, .0024, 1, .055, 7, 1);
    const tuftM = new T.ShaderMaterial({
      uniforms: U, side: T.DoubleSide, vertexShader: `attribute vec2 k;attribute vec4 ip;attribute float ir;uniform float time;uniform vec2 wind;uniform vec4 hide;varying vec3 w;varying vec2 vk;varying float t;
      void main(){float c=cos(ir),s=sin(ir);vec3 q=position*ip.w;q.xz=mat2(c,s,-s,c)*q.xz;float D=distance(cameraPosition,ip.xyz);q.xz*=1.+D*.012;float g=sin(time*1.9+ip.x*.23+ip.z*.19)*.5+sin(time*4.3+ip.x)*.12+.7;q.xz+=wind*k.x*k.x*g*.034;w=ip.xyz+q;if(distance(ip.xz,hide.xy)<hide.z)w.y-=9.;vk=k;t=fract(ir*7.3);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `varying vec3 w;varying vec2 vk;varying float t;uniform vec3 sunC,ambS;uniform sampler2D shade;uniform vec4 rect;${FOG}vec3 L(float r,float g,float b){return pow(vec3(r,g,b),vec3(2.2));}
      void main(){float sh=texture2D(shade,(vec2(w.x,-w.z)-rect.xy)/rect.zw).r;vec3 c=mix(mix(L(.34,.37,.18),L(.42,.40,.22),t),mix(L(.80,.71,.48),L(.62,.60,.36),t),smoothstep(.05,.85,vk.x));c*=.75+.5*vk.y;vec3 V=normalize(w-cameraPosition);float bl=pow(max(dot(V,sunD),0.),3.);c=c*(ambS*(.35+.6*vk.x)+sunC*(.55+1.2*bl)*(.3+.6*vk.x)*sh);gl_FragColor=vec4(haze(c,w),1.);${OUT}}`
    });
    // short standing grass around the ball
    let few = false; const lite = on => { few = on; };
    const BN = 26000, bladeM = new T.ShaderMaterial({
      uniforms: litU(), lights: true, side: T.DoubleSide, vertexShader: SHV + `attribute vec2 k,ln;attribute vec4 ip;attribute vec2 ih;uniform float time;uniform vec2 wind;uniform vec4 hide,spot;varying vec3 w;varying vec2 vk;varying vec3 gc;varying float sh;varying float vh;uniform sampler2D shade;${TURF}
      void main(){float c=cos(ih.y),s=sin(ih.y);float D=distance(ip.xz,spot.xy),f=1.-smoothstep(spot.z*.55,spot.z,D);f*=1.-smoothstep(mix(7.,17.,smoothstep(.015,.06,ih.x)),mix(12.,30.,smoothstep(.015,.06,ih.x)),distance(cameraPosition,ip.xyz));float H=ih.x*f;vh=smoothstep(.008,.05,ih.x)*(.35+.65*f);vec3 q=vec3(position.x+ln.x*H,position.y*H,position.z+ln.y*H);q.xz=mat2(c,s,-s,c)*q.xz;q.xz+=wind*k.x*k.x*sin(time*2.6+ip.x*2.+ip.z*1.7)*H*.05;
      float hd=distance(ip.xz,hide.xy);q.y*=smoothstep(hide.z*.3,hide.z,hd);w=ip.xyz+q;vec3 wp=w;vk=k;vec2 p=vec2(ip.x,-ip.z);vec2 uv=(p-rect.xy)/rect.zw;vec4 sd=texture2D(sdf,uv);float lg;vec3 V=normalize(cameraPosition-w);gc=turf(p,sd,tee(p),texture2D(noise,p*.012),texture2D(noise,p*.083),.05,normalize(vec2(-V.x,V.z)),lg);sh=texture2D(shade,uv).r;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);${SHC}}`,
      fragmentShader: SHF + `varying vec3 w;varying vec2 vk;varying vec3 gc;varying float sh;varying float vh;uniform vec3 sunC,ambS;${FOG}void main(){vec3 c=gc*mix(1.,mix(.52,1.42,vk.x)*(.72+.56*vk.y),mix(.22,1.,vh));c=mix(c,c*vec3(1.25,1.08,.7),fract(vk.y*9.)*.45*vh);float cs=castS()*sh;vec3 V=normalize(w-cameraPosition);float bl=pow(max(dot(V,sunD),0.),3.);c*=ambS*(.45+.5*vk.x)+sunC*cs*(.55+.35*vk.x+bl*vec3(1.,1.05,.45)*vk.x);gl_FragColor=vec4(haze(c,w),1.);${OUT}}`
    });
    const ipB = new T.InstancedBufferAttribute(new Float32Array(BN * 4), 4), ihB = new T.InstancedBufferAttribute(new Float32Array(BN * 2), 2); bladeG.setAttribute('ip', ipB); bladeG.setAttribute('ih', ihB); const blades = new T.Mesh(bladeG, bladeM); blades.frustumCulled = false; blades.visible = false; scene.add(blades); let bladeAt = null;
    function plant(c, x, z) { // stand real blades up around the ball
      const key = c.i + ':' + x.toFixed(2) + ':' + z.toFixed(2); if (bladeAt === key) return; bladeAt = key; const R = 9.5, r = rng(12), st = .5, m = Math.ceil(R / st), w = m * 2 + 1, gh = new Float32Array(w * w); U.spot.value.set(x, z, R, 0);
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const X = x + (i - m) * st, y = -(z + (j - m) * st), g = c.sd.green(X, y), f = c.sd.fair(X, y), b = c.sd.bunk(X, y), t = c.sd.tee(X, y); let h = f > -15 || g > -15 ? .062 : .10; if (f > -2.2) h = .034; if (f > 0) h = .013; if (t > -.2) h = .009; if (g > -1.7) h = .010; if (g > -.3) h = 0; if (b > -.35) h = 0; if (c.height(X, -y) < 1.8) h = 0; gh[j * w + i] = h; }
      let n = 0; for (let i = 0; i < (few ? 14000 : BN * 1.4) && n < (few ? 10000 : BN); i++) { const q = R * Math.pow(r(), .68), a = r() * 6.28, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, h = gh[Math.round((Z - z) / st + m) * w + Math.round((X - x) / st + m)]; if (!h || h < .02 && q > 6.5) continue; ipB.setXYZW(n, X, c.height(X, Z) - .002, Z, 0); ihB.setXY(n, h * (.65 + r() * .7), r() * 6.28); n++; }
      bladeG.instanceCount = n; ipB.needsUpdate = ihB.needsUpdate = true; blades.visible = n > 0;
    }

    const stakeG = new T.CylinderGeometry(.016, .016, .95, 6).translate(0, .42, 0), stakeM = new T.MeshStandardMaterial({ color: '#1f5b3a', roughness: .6 });
    let hole = null, flag, pinG, lampBeam, birds = [], boats = [], gone = [];
    // distant headlands
    const isles = new T.Group(); scene.add(isles);
    { const r = rng(9), hm = new T.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 w,n;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: `varying vec3 w,n;uniform sampler2D noise;uniform vec3 sunC,ambS;${FOG}void main(){vec4 a=texture2D(noise,w.xz*.004),b=texture2D(noise,vec2(w.x+w.z,w.y*2.)*.013);vec3 c=mix(vec3(.045,.075,.028),vec3(.13,.135,.055),a.r*.7+b.g*.5-.1);c=mix(c,vec3(.23,.19,.14)*(.6+b.b*.8),smoothstep(26.,6.,w.y+a.g*24.));vec3 N=normalize(n+(b.rgb-.5)*.8);c*=ambS*.9+sunC*max(dot(N,sunD),0.);gl_FragColor=vec4(haze(c,w),1.);${OUT}}` });
      for (let i = 0; i < 13; i++) { const a = i / 13 * 6.28 + r() * .4, d = 1300 + r() * 1500, w = 260 + r() * 520, h = 50 + r() * 150, g = new T.PlaneGeometry(2, 2, 40, 24).rotateX(-Math.PI / 2), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), z = p.getZ(j), q = Math.max(0, 1 - Math.hypot(x, z)), f = noise(x * 2.2 + i * 7, z * 2.2) * .8 + noise(x * 5 + i, z * 5 + 3) * .35 + noise(x * 11, z * 11 + i) * .16; p.setY(j, Math.pow(q, .55) * (1 + f) - .06); } g.scale(w, h, w * .55); g.computeVertexNormals(); const m = new T.Mesh(g, hm); m.rotation.y = r() * 3; m.position.set(Math.cos(a) * d, -3, Math.sin(a) * d - 200); isles.add(m); } }

    const birdG = new T.BufferGeometry(); birdG.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.22, 0, 0, .22, .9, 0, .05, 0, 0, .22, 0, 0, -.22, -.9, 0, .05], 3)); birdG.computeVertexNormals();
    for (let i = 0; i < 7; i++) { const b = new T.Mesh(birdG.clone(), new T.MeshBasicMaterial({ color: '#dfe2e0', side: T.DoubleSide })); b.userData = { r: 40 + i * 13, s: .12 + i * .013, p: i * 1.7, h: 24 + i * 5 }; scene.add(b); birds.push(b); }
    const boatG = merge([[new T.BoxGeometry(9, 1.3, 2.3, 10, 2, 2).translate(0, .35, 0), (x, y) => y > .9 ? C('#b08a5c') : C('#eef0ee'), (x, y, z) => { const k = x > 0 ? 1 - Math.pow(x / 4.6, 2) * .95 : 1 - Math.pow(x / 9, 2) * .5; return [x + (y > .5 && x > 3 ? .5 : 0), y, z * k * (y < 0 ? .5 : 1)]; }], [new T.CylinderGeometry(.06, .08, 11.5, 6).translate(.4, 6.4, 0), C('#c9cdd0')], [new T.BoxGeometry(2.6, .5, 1.3).translate(-.6, 1.2, 0), C('#e4e7e6')]]);
    const sail = (a, b, c, bul) => { const n = 8, P = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; P.push(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, bul * 27 * u * v * w + .02); } let o = 0; for (let i = 0; i < n; i++) { const L = n - i + 1; for (let j = 0; j < L - 1; j++) { I.push(o + j, o + L + j, o + j + 1); if (j < L - 2) I.push(o + L + j, o + L + j + 1, o + j + 1); } o += L; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
    const sa = sail([.3, 1.9, 0], [.3, 11.8, 0], [-3.9, 2.0, 0], .5), sb = sail([.6, 1.6, 0], [.5, 10.4, 0], [4.7, 1.3, 0], .4);
    for (let i = 0; i < 4; i++) { const b = new T.Group(), m = new T.MeshStandardMaterial({ color: '#f1f1ec', side: T.DoubleSide, roughness: .9 }); b.add(new T.Mesh(boatG, std({ roughness: .35 })), new T.Mesh(sa, m), new T.Mesh(sb, m)); scene.add(b); boats.push(b); }

    function lighthouse(x, y, z) {
      const g = new T.Group(), w = C('#ece8df'), r = C('#a5301f'), d = C('#22282a'), prof = []; for (let i = 0; i <= 20; i++) prof.push(new T.Vector2(2.35 - 1.1 * Math.pow(i / 20, .75), i / 20 * 17));
      const stain = (a) => (x, y, z) => a.clone().multiplyScalar(.80 + .2 * clamp(noise(x * 1.7 + z * 1.7, y * .35) + .6, 0, 1)); const body = []; const lath = new T.LatheGeometry(prof, 40); body.push([lath, (x, y, z) => stain(y > 5.6 && y < 9 || y > 12.6 && y < 15.4 ? r : w)(x, y, z)]);
      body.push([new T.CylinderGeometry(1.95, 1.6, .35, 32).translate(0, 17.1, 0), d], [new T.CylinderGeometry(1.2, 1.25, .7, 24).translate(0, 17.6, 0), w], [new T.SphereGeometry(1.4, 24, 10, 0, 6.3, 0, 1.57).scale(1, .75, 1).translate(0, 20.1, 0), r], [new T.CylinderGeometry(.05, .05, 1.2, 6).translate(0, 21.6, 0), d], [new T.CylinderGeometry(1.45, 1.45, .12, 24).translate(0, 20.1, 0), d]);
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; body.push([new T.CylinderGeometry(.022, .022, 1, 5).translate(Math.cos(a) * 1.85, 17.75, Math.sin(a) * 1.85), d]); if (i % 2) body.push([new T.CylinderGeometry(.035, .035, 1.9, 5).translate(Math.cos(a) * 1.18, 18.95, Math.sin(a) * 1.18), d]); } body.push([new T.TorusGeometry(1.85, .03, 6, 32).rotateX(1.57).translate(0, 18.25, 0), d], [new T.TorusGeometry(1.85, .02, 6, 32).rotateX(1.57).translate(0, 17.85, 0), d]);
      for (const [h, a] of [[4, .4], [10.5, 1.9], [14, .4]]) body.push([new T.BoxGeometry(.5, .95, .2).translate(0, h, 2.36 - 1.1 * Math.pow(h / 17, .75)).rotateY(a), C('#2d3a40')]);
      body.push([new T.BoxGeometry(6.5, 3, 4.6).translate(4.6, 1.5, .6), stain(w)], [new T.CylinderGeometry(.01, 4.2, 2, 4, 1).rotateY(.785).scale(1.12, 1, .82).translate(4.6, 4, .6), (x, y, z) => C('#6e3a2e').multiplyScalar(.8 + .25 * (Math.sin(y * 24) > 0 ? 1 : 0))]); for (const q of [3, 5, 6.6]) body.push([new T.BoxGeometry(.8, 1.1, .1).translate(q, 1.7, 2.92), C('#2d3a40')], [new T.BoxGeometry(1, .1, .16).translate(q, 1.08, 2.94), w]);
      g.add(new T.Mesh(merge(body), std({ roughness: .75 })));
      const lamp = new T.Mesh(new T.CylinderGeometry(.5, .5, 1.3, 16), new T.MeshBasicMaterial({ color: '#ffe2a0' })); lamp.position.y = 18.9; g.add(lamp); const glass = new T.Mesh(new T.CylinderGeometry(1.16, 1.16, 1.9, 16, 1, true), new T.MeshStandardMaterial({ color: '#9fb4ba', transparent: true, opacity: .28, roughness: .08, metalness: .3 })); glass.position.y = 18.95; g.add(glass);
      const bg = new T.ConeGeometry(7, 150, 24, 1, true); bg.translate(0, -75, 0); bg.rotateX(Math.PI / 2);
      lampBeam = new T.Mesh(bg, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying float k;void main(){k=length(position)/150.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float k;void main(){gl_FragColor=vec4(vec3(1.,.82,.5)*.022*pow(max(0.,1.-k),2.),1.);}' })); lampBeam.position.y = 18.9; g.add(lampBeam);
      g.position.set(x, y - .3, z); return g;
    }
    // the gallery: standing figures baked from the golfer model (golfer/people.png), roped off around the greens
    let crowdT = null; const crowdM = new T.ShaderMaterial({ alphaToCoverage: true, uniforms: Object.assign({ map: { value: null } }, U), vertexShader: `attribute vec4 ip;attribute vec2 iv;varying vec2 u;varying vec3 w;varying float k;uniform vec4 hide;uniform float time,crowdR;void main(){vec2 d=normalize(cameraPosition.xz-ip.xz);vec3 q=vec3(d.y,0.,-d.x)*position.x*ip.w*(iv.y>.5?-1.:1.)+vec3(0.,position.y*ip.w,0.);q.x+=sin(time*.7+iv.y*40.)*.012*position.y;w=ip.xyz+q;if(distance(cameraPosition.xz,ip.xz)<crowdR||distance(hide.xy,ip.xz)<6.5)w.y-=99.;u=vec2((floor(mod(iv.x,12.))+uv.x)/12.,uv.y);k=(.86+.28*fract(iv.y*7.))*(iv.x>11.5?.62:1.);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, fragmentShader: `varying vec2 u;varying vec3 w;varying float k;uniform sampler2D map;uniform vec3 sunC,ambS;${FOG}void main(){vec4 t=texture2D(map,u);float a=(t.a-.45)/max(fwidth(t.a),.0001)+.5;if(a<.05)discard;vec3 c=pow(t.rgb,vec3(2.2))*k*(ambS*.8+sunC*.62);gl_FragColor=vec4(haze(c,w),clamp(a,0.,1.));${OUT}}` });
    const crowdReady = new T.TextureLoader().loadAsync('golfer/people.png').then(t => { t.anisotropy = 4; crowdM.uniforms.map.value = crowdT = t; }).catch(() => { });
    function gallery(c) {
      const r = rng(c.i * 7 + 2), out = [], gx = c.green.x, gy = -c.green.z, F = c.H.fairway, l = F[F.length - 1], bx = gx - l[0], by = gy - l[1], bl = Math.hypot(bx, by) || 1, R = 0, ok = (x, y) => !(c.stand && c.stand.has(x, -y, 1.2)) && c.sd.land(x, y) > 5 && c.sd.bunk(x, y) < -1.6 && c.height(x, -y) > 2.2 && !c.trees.some(t => Math.hypot(t.x - x, t.z + y) < 1.1), stakes = [], ropes = []; void R; let last = null;
      for (let i = 0; i <= 300; i++) { const a = i / 300 * 6.2832, dx = Math.cos(a), dy = Math.sin(a), f = (dx * bx + dy * by) / bl; if (f < -.25 || noise(dx * 1.6 + c.i * 5, dy * 1.6) < -.22) { last = null; continue; } let d = 4; while (d < 40 && c.sd.green(gx + dx * d, gy + dy * d) > -7.5) d += .4; const px = gx + dx * d, py = gy + dy * d; if (!ok(px, py)) { last = null; continue; }
        if (i % 6 === 0) { const h = c.height(px, -py); stakes.push([px, h, -py]); if (last) ropes.push(last, [px, h + .82, -py]); last = [px, h + .82, -py]; }
        for (let k = 0; k < 3; k++) { if (r() < .3 + k * .16) continue; const q = d + .7 + k * .75 + r() * .3, x = px + dx * (q - d) + (r() - .5) * .3, y = py + dy * (q - d) + (r() - .5) * .3; if (ok(x, y)) out.push([x, c.height(x, -y) - .03, -y, r() * 12 | 0, r(), 1.6 + r() * .24]); } }
      const seats = [], S = c.stand; if (S) for (let row = 0; row < 6; row++) for (let u = -S.L / 2 + .5; u < S.L / 2 - .4; u += .56) { if (r() < .13) continue; const p = S.at(u + (r() - .5) * .16, .75 + row * 1.15); seats.push([p[0], S.hi + .55 + row * .5 - (row ? .28 : .22), p[1], 12 + (r() * 12 | 0), r(), 1.52 + r() * .2]); }
      return { out, seats, stakes, ropes };
    }
    function grandstand(S) { // white-roofed stand built in its own frame: x along, y up, z away from the green
      const y0 = S.hi, dn = S.lo - y0 - 1, box = (x, y, z, w, h, d, col) => [new T.BoxGeometry(w, h, d).translate(x, y, z), C(col)], P = [], L = S.L, tri = (pts, col) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); return [g, C(col)]; };
      P.push(box(0, (.62 + dn) / 2, .05, L, .62 - dn, .1, '#1d4a38'), box(0, .68, .05, L + .1, .1, .16, '#e9ebe6'), box(0, 1.35, .05, L, .045, .045, '#dfe3df'));
      for (let i = 0; i < 6; i++) P.push(box(0, (.55 + i * .5 + dn) / 2, .72 + i * 1.15, L, .55 + i * .5 - dn, 1.15, i % 2 ? '#7f8783' : '#8a928d'));
      P.push(box(0, 2.6, 7.75, L, 5.2, .1, '#2c4a40')); for (const x of [-L / 2, L / 2]) P.push(box(x, (2.4 + dn) / 2, 4, .1, 2.4 - dn, 7.4, '#1d4a38'));
      for (let i = 0; i <= 4; i++) { const x = (i / 4 - .5) * L; P.push(box(x, (5.1 + dn) / 2, .25, .13, 5.1 - dn, .13, '#eef0ec'), box(x, 2.6, 7.6, .13, 5.2, .13, '#eef0ec')); }
      for (let i = 0; i < 4; i++) { const a = (i / 4 - .5) * L, b = a + L / 4, m = (a + b) / 2, A = [a, 5.15, -.5], B = [b, 5.15, -.5], D = [b, 5.15, 8.1], E = [a, 5.15, 8.1], Q = [m, 7.1, 3.8]; for (const [p, q] of [[A, B], [B, D], [D, E], [E, A]]) P.push(tri([p, Q, q], '#f3f4f0')); }
      for (const [x, z, w, d] of [[0, -.5, L, .05], [0, 8.1, L, .05], [-L / 2, 3.8, .05, 8.6], [L / 2, 3.8, .05, 8.6]]) P.push(box(x, 5.0, z, w, .42, d, '#eceeea')); P.push(box(0, 5.02, -.54, L * .5, .2, .03, '#1d4a38'));
      const m = new T.Mesh(merge(P), std({ roughness: .8, side: T.DoubleSide })); m.applyMatrix4(new T.Matrix4().makeBasis(V3(-S.dz, 0, S.dx), V3(0, 1, 0), V3(-S.dx, 0, -S.dz).negate())); m.position.set(S.x, y0, S.z); m.frustumCulled = false; return m;
    }
    const flagTex = n => { const c = document.createElement('canvas'); c.width = 384; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#e8c51c'; g.fillRect(0, 0, 384, 256); g.fillStyle = 'rgba(120,90,0,.10)'; for (let i = 0; i < 256; i += 3) g.fillRect(0, i, 384, 1); g.fillStyle = '#17352b'; g.font = '900 170px "Big Shoulders Display",Arial Narrow,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 196, 138); g.fillStyle = 'rgba(80,60,0,.35)'; g.fillRect(0, 0, 9, 256); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

    function load(c, seed) {
      if (hole) { hole.traverse(o => { if (o.isMesh && o.userData.own) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); scene.remove(hole); U.sdf.value.dispose(); U.shade.value.dispose(); }
      hole = new T.Group(); scene.add(hole); lampBeam = null; gone = []; bladeAt = null; blades.visible = false;
      const S = SKIES[c.sky], sd = V3(...S.sun).normalize(), lin = 1 / Math.PI; gl.toneMappingExposure = S.exp;
      U.sunD.value.copy(sd); U.sunC.value.copy(C(S.sunC)).multiplyScalar(S.light * lin); for (const k of ['top', 'mid', 'hor', 'deep', 'shal']) U[k].value.set(S[k]); U.cloud.value = S.cloud; U.seed.value = (seed || 3) % 97 * .137;
      U.ambS.value.copy(C(S.top)).lerp(C(S.mid), .55).lerp(C(S.hor), .28).multiplyScalar(S.amb * .72); U.ambG.value.copy(C(S.ground)).multiplyScalar(S.amb * .5); U.fogC.value.copy(C(S.hor)).lerp(C(S.mid), .5); U.fogS.value.copy(C(S.sunC)).lerp(C(S.hor), .4); U.fogD.value = S.fog; scene.fog.color.copy(U.fogC.value); scene.fog.density = S.fog * .75;
      sun.color.set(S.sunC); sun.intensity = S.light; bakeSky(c.sky + U.seed.value);
      const b = c.bounds; U.rect.value.set(b.X0, b.Y0, b.X1 - b.X0, b.Y1 - b.Y0); U.sdf.value = sdfTex(c); const crowd = gallery(c); U.shade.value = shadeTex(c, sd, LAY, crowd.out); crowd.out.push(...crowd.seats); if (c.stand) hole.add(grandstand(c.stand));
      U.wind.value.set(c.wind[0], c.wind[1]); U.holeP.value.set(c.hole.x, c.hole.y, c.hole.z, c.holeR);
      const { nx, ny } = c, P = new Float32Array(nx * ny * 3), N = new Float32Array(nx * ny * 3), I = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, l = Math.hypot(c.gx[o], 1, c.gy[o]); P.set([c.ax[i], c.h[o], -c.ay[j]], o * 3); N.set([-c.gx[o] / l, 1 / l, c.gy[o] / l], o * 3); }
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const o = j * nx + i; if (c.h[o] <= -4.9 && c.h[o + 1] <= -4.9 && c.h[o + nx] <= -4.9 && c.h[o + nx + 1] <= -4.9) continue; I.push(o, o + 1, o + nx, o + 1, o + nx + 1, o + nx); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setIndex(I);
      const land = new T.Mesh(g, turf); land.userData.own = 1; land.frustumCulled = false; land.receiveShadow = true; hole.add(land);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), up = V3(0, 1, 0), col = new T.Color();
      [0, 1].forEach(k => { const L = c.trees.filter(t => t.kind === k), n = Math.max(1, L.length), im = new T.InstancedMesh(leafG[k], lm[k], n), iw = new T.InstancedMesh(woodG[k], woodM, n); im.count = iw.count = L.length; L.forEach((t, i) => { m4.compose(V3(t.x, t.y - .15, t.z), q.setFromAxisAngle(up, t.rot), V3(t.s, t.s, t.s)); im.setMatrixAt(i, m4); iw.setMatrixAt(i, m4); const v = .82 + (i * 37 % 10) / 28, h = (i * 53 % 10) / 10; im.setColorAt(i, col.setRGB(v * (.92 + h * .22), v, v * (.85 + h * .1))); t.im = im; t.iw = iw; t.ii = i; t.m = m4.clone(); }); im.frustumCulled = iw.frustumCulled = false; hole.add(iw, im); });
      const bi = new T.InstancedMesh(bushG, bushM, c.bushes.length); c.bushes.forEach((t, i) => { m4.compose(V3(t.x, t.y - .1, t.z), q.setFromAxisAngle(up, t.rot), V3(t.s, t.s, t.s)); bi.setMatrixAt(i, m4); t.im = t.iw = bi; t.ii = i; t.m = m4.clone(); }); bi.frustumCulled = false; hole.add(bi);
      const tg = tuftG.clone(), nT = c.tufts.length / 5, ip = new Float32Array(nT * 4), ir = new Float32Array(nT); for (let i = 0; i < nT; i++) { ip.set([c.tufts[i * 5], c.tufts[i * 5 + 1], c.tufts[i * 5 + 2], c.tufts[i * 5 + 3]], i * 4); ir[i] = c.tufts[i * 5 + 4]; }
      tg.setAttribute('ip', new T.InstancedBufferAttribute(ip, 4)); tg.setAttribute('ir', new T.InstancedBufferAttribute(ir, 1)); tg.instanceCount = nT; const tm = new T.Mesh(tg, tuftM); tm.frustumCulled = false; tm.userData.own = 1; hole.add(tm);

      if (crowd.out.length) { const n = crowd.out.length, cg = new T.InstancedBufferGeometry(), a = new Float32Array(n * 4), v = new Float32Array(n * 2); cg.setAttribute('position', new T.Float32BufferAttribute([-.25, 0, 0, .25, 0, 0, .25, 1, 0, -.25, 1, 0], 3)); cg.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); cg.setIndex([0, 1, 2, 0, 2, 3]); crowd.out.forEach((p, i) => { a.set([p[0], p[1], p[2], p[5] * 1.06], i * 4); v.set([p[3], p[4]], i * 2); }); cg.setAttribute('ip', new T.InstancedBufferAttribute(a, 4)); cg.setAttribute('iv', new T.InstancedBufferAttribute(v, 2)); cg.instanceCount = n; crowdM.side = T.DoubleSide; const cm = new T.Mesh(cg, crowdM); cm.frustumCulled = false; cm.userData.own = 1; hole.add(cm); crowdReady.then(() => cm.visible = !!crowdT); cm.visible = !!crowdT;
        const sm = new T.InstancedMesh(stakeG, stakeM, crowd.stakes.length); crowd.stakes.forEach((p, i) => sm.setMatrixAt(i, m4.makeTranslation(p[0], p[1], p[2]))); sm.frustumCulled = false; hole.add(sm); const rp = []; for (let i = 0; i < crowd.ropes.length; i += 2) { const [A, B] = [crowd.ropes[i], crowd.ropes[i + 1]]; for (let k = 0; k < 5; k++) for (const t of [k / 5, (k + 1) / 5]) rp.push(mix(A[0], B[0], t), mix(A[1], B[1], t) - .16 * 4 * t * (1 - t), mix(A[2], B[2], t)); } const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); const rl = new T.LineSegments(rg, new T.LineBasicMaterial({ color: '#d8dcd6', transparent: true, opacity: .8 })); rl.frustumCulled = false; hole.add(rl); }
      // cup, pin and flag
      pinG = new T.Group(); pinG.position.set(c.hole.x, c.hole.y, c.hole.z);
      const cup = new T.Mesh(new T.CylinderGeometry(c.holeR, c.holeR, .16, 32, 3, true).translate(0, -.08, 0), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying float y;void main(){y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying float y;void main(){float k=smoothstep(-.10,-.012,y);vec3 c=mix(vec3(.012,.013,.012),vec3(.30,.31,.30),k*k);c=mix(c,vec3(.05,.04,.025),smoothstep(-.026,-.022,y));gl_FragColor=vec4(c,1.);${OUT}}` })), base = new T.Mesh(new T.CircleGeometry(c.holeR, 32).rotateX(-Math.PI / 2).translate(0, -.155, 0), new T.MeshBasicMaterial({ color: '#050605' }));
      const pole = new T.Mesh(new T.CylinderGeometry(.0065, .0085, 2.35, 10).translate(0, 1.03, 0), std({ vertexColors: false, color: '#f2f1ea', roughness: .35 })), cap = new T.Mesh(new T.SphereGeometry(.016, 10, 8), pole.material); cap.position.y = 2.21; pole.castShadow = true;
      const fg = new T.PlaneGeometry(.52, .36, 18, 8).translate(.26, 0, 0); flag = new T.Mesh(fg, new T.MeshStandardMaterial({ map: flagTex(c.i + 1), side: T.DoubleSide, roughness: .8 })); flag.position.y = 2.0; flag.castShadow = true; flag.userData.base = fg.attributes.position.array.slice(); flag.rotation.y = -Math.atan2(c.wind[1], c.wind[0]);
      const stick = new T.Group(); stick.add(pole, cap, flag); pinG.add(cup, base, stick); pinG.userData = { pole, flag, stick }; hole.add(pinG);
      // tee markers
      const mk = merge([[new T.SphereGeometry(.062, 24, 16).translate(0, .072, 0), C('#8f1f16')], [new T.CylinderGeometry(.03, .036, .02, 16).translate(0, .01, 0), C('#d9d4c8')]]); for (const s of [-1, 1]) { const x = s * 2.6, z = -.4, k = new T.Mesh(mk, std({ roughness: .18 })); k.castShadow = true; k.position.set(x, c.height(x, z), z); hole.add(k); }
      if (c.H.lamp) { const [x, y] = c.H.lamp; hole.add(lighthouse(x, c.height(x, -y), -y)); }
      const r = rng(seed || 3); boats.forEach((o, i) => { const s = i % 2 ? 1 : -1; o.position.set((s > 0 ? b.X1 : b.X0) + s * (90 + r() * 260), -.2, -(b.Y0 + r() * (b.Y1 - b.Y0) * 1.4)); o.rotation.y = r() * 6; o.userData.p = r() * 6; });
      isles.position.z = -(b.Y0 + b.Y1) / 2; birds.forEach((o, i) => o.userData.c = [c.green.x + (i - 3) * 14, -(b.Y0 + (b.Y1 - b.Y0) * (.45 + i * .06))]);
    }

    const zero = new T.Matrix4().makeScale(0, 0, 0), setT = (t, m) => { for (const i of [t.im, t.iw]) { i.setMatrixAt(t.ii, m); i.instanceMatrix.needsUpdate = true; } }; let man = null;
    function openView(c, p) { // hide a tree that stands between the camera and the ball at p
      const a = cam.position; for (const t of c.trees) { if (gone.includes(t)) continue; const ex = p.x - a.x, ez = p.z - a.z, l2 = ex * ex + ez * ez + .001; let hit = Math.hypot(t.x - a.x, t.z - a.z) < 1.1; for (let i = 0; i < 8 && !hit; i++) { const u = i / 8, x = a.x + ex * u, z = a.z + ez * u, y = a.y + (p.y - a.y) * u - t.y, d = Math.hypot(t.x - x, t.z - z); hit = d < t.r * .9 && Math.abs(y - t.cy) < t.ch; } if (!hit) { const u = ((t.x - a.x) * ex + (t.z - a.z) * ez) / l2; hit = u > 0 && u < .97 && Math.abs((t.x - a.x) * ez - (t.z - a.z) * ex) / Math.sqrt(l2) < t.trunk + .25 && a.y + (p.y - a.y) * u < t.y + t.cy; } if (hit) { gone.push(t); setT(t, zero); } }
    }
    function clearView(c, x, z, dx, dz) { // hide trees standing between the camera and the ball
      for (const t of gone) setT(t, t.m); gone = [];
      for (const t of c.trees) { const ex = t.x - x, ez = t.z - z, k = ex * dx + ez * dz, s = Math.abs(ex * dz - ez * dx); if (k < 1.2 && k > -10 && s < t.r + 2.4) { gone.push(t); setT(t, zero); } }
      for (const t of c.bushes) { const ex = t.x - x, ez = t.z - z, k = ex * dx + ez * dz, s = Math.abs(ex * dz - ez * dx); if (k < 2.2 && k > -8 && s < 3.2) { gone.push(t); setT(t, zero); } }
      U.hide.value.set(x, z, .11, 0); man = [x, c.height(x, z), z, dx, dz]; plant(c, x, z);
    }
    const vA = V3(0, 0, 0);
    function tick(dt, c) {
      U.time.value += dt; const t = U.time.value; sky.position.copy(cam.position); sea.position.x = cam.position.x; sea.position.z = cam.position.z;
      // the shadow map follows whichever matters on screen: the golfer or the flag
      { const p = c.hole, nm = man ? Math.hypot(cam.position.x - man[0], cam.position.z - man[2]) : 1e9, np = Math.hypot(cam.position.x - p.x, cam.position.z - p.z); if (man && nm < np + 4) vA.set(man[0], man[1] + .75, man[2]); else vA.set(p.x, p.y + 1, p.z); sun.target.position.copy(vA); sun.position.copy(U.sunD.value).multiplyScalar(16).add(vA); blades.visible = Math.hypot(cam.position.x - U.spot.value.x, cam.position.z - U.spot.value.y) < 45 && bladeG.instanceCount > 0 && bladeG.instanceCount !== Infinity; }
      if (flag) { const p = flag.geometry.attributes.position, b = flag.userData.base, w = Math.hypot(c.wind[0], c.wind[1]), k = Math.min(1, .2 + w / 5.5); for (let i = 0; i < p.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], u = x / .52; p.array[i * 3] = x * (.62 + .36 * k); p.array[i * 3 + 1] = y - (1 - k) * x * 1.1 - u * u * .03 + Math.sin(u * 5 - t * 6 + y * 3) * .012 * u; p.array[i * 3 + 2] = (Math.sin(u * 5.5 - t * (5 + w) + y * 2.4) * .062 + Math.sin(u * 11 - t * (8 + w)) * .018) * u * (1.25 - k * .4); } p.needsUpdate = true; flag.geometry.computeVertexNormals(); }
      if (lampBeam) lampBeam.rotation.y = t * .5;
      birds.forEach(o => { const u = o.userData; if (!u.c) return; const a = t * u.s + u.p; o.position.set(u.c[0] + Math.cos(a) * u.r, u.h + Math.sin(a * 2) * 3, u.c[1] + Math.sin(a) * u.r * .7); o.rotation.y = -a; const f = Math.sin(t * 7 + u.p) * (Math.sin(t * .5 + u.p) > 0 ? .4 : .08) + .06, p = o.geometry.attributes.position; p.array[7] = p.array[16] = f; p.needsUpdate = true; });
      boats.forEach(o => { o.rotation.z = Math.sin(t * .8 + o.userData.p) * .02; o.rotation.x = .1 + Math.sin(t * .6 + o.userData.p) * .03; o.position.y = -.2 + Math.sin(t * .7 + o.userData.p) * .15; o.position.x += Math.cos(o.rotation.y) * dt * .8; o.position.z -= Math.sin(o.rotation.y) * dt * .8; });
    }
    return { gl, scene, cam, U, load, lite, tick, clearView, openView, plant, project: (x, y, z, w, h) => { vA.set(x, y, z).project(cam); return [(vA.x + 1) / 2 * w, (1 - vA.y) / 2 * h, vA.z < 1]; }, get pin() { return pinG; }, merge, C, lam, SKIES };
  }
  G.World = { create, merge, C, NOISE, OUT };
})(window);
