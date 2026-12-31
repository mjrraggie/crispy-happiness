/* Draws a hole. Sky, clouds, sea, grass, sand, trees and buildings are all generated in code at load time. */
(function (G) {
  const T = THREE, { mix, clamp, rng, noise } = G.Course;
  const C = h => new T.Color(h), V3 = (x, y, z) => new T.Vector3(x, y, z);
  // sun: compass bearing and height for the new holes, turned to face each hole; the last three keep their own directions
  const SKIES = {
    morning: { az: 108, el: 24, top: '#2f66a8', mid: '#93b3cf', hor: '#f3d3a4', horB: '#bccbd6', sunC: '#ffdcae', light: 8.6, amb: 1.7, ground: '#6b6340', deep: '#0c3348', shal: '#4d736b', fog: .00062, cloud: .24, exp: .90 },
    day: { az: 165, el: 42, top: '#2768b6', mid: '#86b2da', hor: '#d9e3e6', horB: '#bfd3e2', sunC: '#fff1d8', light: 8.8, amb: 1.75, ground: '#6b6642', deep: '#0b3850', shal: '#4c7d78', fog: .00045, cloud: .30, exp: .84 },
    late: { az: 243, el: 29, top: '#2b60a4', mid: '#8fadca', hor: '#f2cf9b', horB: '#bcc4cd', sunC: '#ffd9a6', light: 8.8, amb: 1.6, ground: '#6b6040', deep: '#0c3147', shal: '#4d706a', fog: .00055, cloud: .30, exp: .90 },
    gold: { sun: [-0.955, 0.36, -0.28], top: '#2f5b97', mid: '#8fa6bd', hor: '#f3bd7c', horB: '#c3b2b0', sunC: '#ffcb96', light: 8.2, amb: 1.5, ground: '#6b5f40', deep: '#0c2f45', shal: '#4d7069', fog: 0.00062, cloud: .26, exp: .92 },
    amber: { sun: [0.30, 0.20, -0.94], top: '#2c4f8a', mid: '#8fa0ba', hor: '#f7a35c', horB: '#b3a4b0', sunC: '#ffcb9a', light: 9.4, amb: 1.6, ground: '#6b5a40', deep: '#0d2b42', shal: '#4d6a62', fog: 0.0006, cloud: .30, exp: .92 },
    dusk: { sun: [-0.93, 0.27, -0.12], top: '#28447c', mid: '#7f8fb0', hor: '#f58d4a', horB: '#a598ac', sunC: '#ffc795', light: 10, amb: 1.65, ground: '#66543f', deep: '#10283e', shal: '#486a6c', fog: 0.0007, cloud: .27, exp: .98 }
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
  // a tile of wind-driven sea: rg slope, b height
  const WAVES = (() => {
    const n = 256, H = new Float32Array(n * n), X = new Float32Array(n * n), Y = new Float32Array(n * n), r = rng(77), W = [];
    while (W.length < 64) { const k = 2 + Math.pow(r(), 1.7) * 34, a = (r() + r() + r() - 1.5) * 1.5, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), l = Math.hypot(kx, ky); if (l < 2) continue; W.push([kx, ky, r() * 6.2832, Math.pow(l, -1.55)]); }
    for (const [kx, ky, p, A] of W) { const c = Float32Array.from({ length: n }, (_, i) => i / n * 6.2832 * kx + p), d = Float32Array.from({ length: n }, (_, i) => i / n * 6.2832 * ky); for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o++) { const q = c[x] + d[y], s = Math.sin(q), e = Math.exp(s - 1), g = e * Math.cos(q) * A * 1.7; H[o] += e * A; X[o] += g * kx; Y[o] += g * ky; } }
    let hs = 0, hm = 0, ss = 0; for (let i = 0; i < n * n; i++) { hm += H[i]; ss += X[i] * X[i] + Y[i] * Y[i]; } hm /= n * n; for (let i = 0; i < n * n; i++) hs += (H[i] - hm) ** 2; hs = Math.sqrt(hs / n / n); ss = Math.sqrt(ss / n / n / 2);
    const d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { d[i * 4] = clamp(128 + X[i] / ss * 32, 0, 255); d[i * 4 + 1] = clamp(128 + Y[i] / ss * 32, 0, 255); d[i * 4 + 2] = clamp(128 + (H[i] - hm) / hs * 40, 0, 255); d[i * 4 + 3] = 255; } return dataTex(d, n);
  })();

  // coloured geometry assembled from parts, with smooth normals
  function merge(parts) {
    let n = 0; const gs = parts.map(([g, col, fn]) => { if (fn) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v[0], v[1], v[2]); } g.computeVertexNormals(); } g = g.index ? g.toNonIndexed() : g; n += g.attributes.position.count; return [g, col]; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3); let o = 0;
    for (const [g, col] of gs) { const p = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < p.count; i++, o++) { const c = typeof col === 'function' ? col(p.getX(i), p.getY(i), p.getZ(i)) : col; P.set([p.getX(i), p.getY(i), p.getZ(i)], o * 3); N.set([m.getX(i), m.getY(i), m.getZ(i)], o * 3); K.set([c.r, c.g, c.b], o * 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(K, 3)); return g;
  }

  const FOG = `uniform vec3 fogC;uniform vec3 fogS;uniform float fogD;uniform vec3 sunD;
    vec3 haze(vec3 c,vec3 wp){vec3 v=wp-cameraPosition;float d=length(v);float f=1.-exp(-d*fogD);float s=pow(max(dot(v/d,sunD),0.),5.);return mix(c,mix(fogC,fogS,s*.55),clamp(f,0.,1.));}`;
  const SKYUV = `vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,sqrt(clamp(d.y,0.,1.)));}`;

  // ground colour, shared by the terrain and the standing blades so they always match
  const TURF = `uniform sampler2D noise,sdf,sdf2,grassT;uniform vec3 pathC;uniform vec4 rect;
    vec3 L(float r,float g,float b){return pow(vec3(r,g,b),vec3(2.2));}
    float tee(vec2 p){vec2 d=abs(p+vec2(0.,1.))-vec2(3.2,4.6);return 1.3-length(max(d,0.))-min(max(d.x,d.y),0.);}
    vec3 turf(vec2 p,vec4 s,float te,vec4 n1,vec4 n2,float aa,vec2 vd,out float longG){
      float fw=s.r,gr=s.g;
      vec3 dry=L(.66,.60,.38);
      vec4 x2=texture2D(sdf2,(p-rect.xy)/rect.zw);vec3 deepC=mix(L(.34,.27,.19),L(.50,.41,.30),n2.r*.55+n1.g*.45);deepC=mix(deepC,L(.33,.38,.19),smoothstep(.60,.80,n2.g*.6+n1.r*.5));
      vec3 rghC=mix(L(.235,.405,.165),L(.295,.455,.19),n2.r);rghC=mix(rghC,dry,smoothstep(.62,.95,n1.g+n2.r*.25-.1)*.12);
      vec2 md=normalize(vec2(.22,1.));float sx=p.x*md.y-p.y*md.x,sy=dot(p,md);
      float st=smoothstep(-.09,.09,sin(sx*.62))*2.-1.,s2=smoothstep(-.09,.09,sin(sy*.40+.7))*2.-1.;float an=dot(vd,md),a2=dot(vd,vec2(md.y,-md.x));
      vec3 fwC=mix(L(.335,.51,.22),L(.375,.54,.24),n2.r*.7+n1.g*.3);fwC*=1.+st*(.035+.12*an)+s2*(.02+.07*a2);fwC=mix(fwC,dry,smoothstep(.66,1.,n1.r+n2.b*.2-.05)*.07);
      vec2 gd=vec2(.86,.5);float g1=smoothstep(-.14,.14,sin(dot(p,gd)*2.9))*2.-1.,g2=smoothstep(-.14,.14,sin(dot(p,vec2(-gd.y,gd.x))*2.9))*2.-1.;
      vec3 grC=mix(L(.375,.60,.28),L(.41,.625,.30),n2.r);grC*=1.+g1*(.022+.06*dot(vd,gd))+g2*(.018+.05*dot(vd,vec2(-gd.y,gd.x)));
      vec3 frC=L(.305,.525,.215);
      float dp=smoothstep(.34,.62,x2.b+(n2.g-.5)*.45)*smoothstep(-1.5,-4.,max(fw,gr))*step(0.,s.a);longG=mix(.55,.40,dp);
      vec3 c=mix(rghC,deepC,dp);
      float f1=smoothstep(-2.5-aa,-2.1+aa,fw);c=mix(c,rghC*1.13,f1);longG=mix(longG,.32,f1);
      float f2=smoothstep(-aa,aa,fw);c=mix(c,fwC,f2);longG=mix(longG,.13,f2);
      float f3=smoothstep(-1.4-aa,-1.4+aa,gr);c=mix(c,frC,f3);longG=mix(longG,.11,f3);float f4=smoothstep(-aa,aa,gr);c=mix(c,grC,f4);longG=mix(longG,.02,f4);
      c=mix(c,rghC,smoothstep(-1.6,-1.5,te)*(1.-f2));float f5=smoothstep(-aa,aa,te);c=mix(c,fwC*1.04*(1.+(step(0.,sin(p.y*3.4))*2.-1.)*.05),f5);longG=mix(longG,.10,f5);
      float f6=smoothstep(-aa,aa,x2.g+(n2.r-.5)*.5)*(1.-f4)*(1.-f5);c=mix(c,pathC*(.86+.28*n2.g),f6);longG=mix(longG,0.,f6);
      return c;}`;

  function sdfTex(c) { // fairway, green, sand, land; then marsh, paths, leaf litter
    const { w, h, maps: M } = c.S, n = w * h, f = T.DataUtils.toHalfFloat, tab = st => Float32Array.from({ length: 256 }, (_, i) => f((i << 24 >> 24) * st)), mk = L => { const a = new Uint16Array(n * 4); L.forEach(([k, st], o) => { const t = tab(st), m = M[k]; for (let i = 0; i < n; i++) a[i * 4 + o] = t[m[i] & 255]; }); const t = new T.DataTexture(a, w, h, T.RGBAFormat, T.HalfFloatType); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t; };
    return [mk([['fair', .15], ['green', .1], ['bunk', .1], ['land', .3]]), mk([['marsh', .2], ['path', .1], ['floor', .01], ['land', .3]])];
  }
  function occTex(c, folk) { // soft darkening (g) where trees, bushes, people and the stand block the sky
    const { X0, X1, Y0, Y1 } = c.bounds, k = 2, cv = document.createElement('canvas'); cv.width = (X1 - X0) * k; cv.height = (Y1 - Y0) * k; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'multiply';
    const px = (x, z) => [(x - X0) * k, (Y1 + z) * k], dab = (x, z, rr, a) => { const [u, v] = px(x, z), q = g.createRadialGradient(u, v, 0, u, v, rr * k); q.addColorStop(0, `rgba(255,0,255,${a})`); q.addColorStop(.5, `rgba(255,0,255,${a * .55})`); q.addColorStop(1, 'rgba(255,0,255,0)'); g.fillStyle = q; g.fillRect(u - rr * k, v - rr * k, rr * k * 2, rr * k * 2); };
    for (const t of c.trees) { dab(t.x, t.z, t.r * 1.5, .5); dab(t.x, t.z, 1.1 * t.s, .55); } for (const b of c.bushes) dab(b.x, b.z, 1.7 * b.s, .7); for (const p of folk) dab(p[0], p[2], .5, .55);
    g.fillStyle = 'rgba(255,0,255,.4)'; for (const b of c.S.bld) for (const e of [0, 1]) { g.lineWidth = e * 6 + 1; g.strokeStyle = 'rgba(255,0,255,.25)'; g.beginPath(); for (const [x, y] of b.p) g.lineTo(...px(x, -y)); g.closePath(); g.stroke(); if (!e) g.fill(); }
    if (c.stand) { const S = c.stand; g.fillStyle = 'rgba(255,0,255,.18)'; for (let i = 0; i < 6; i++) { const m = 1.8 - i * .4; g.beginPath(); for (const [a, b] of [[-S.L / 2 - m, -m], [S.L / 2 + m, -m], [S.L / 2 + m, S.W + m], [-S.L / 2 - m, S.W + m]]) g.lineTo(...px(...S.at(a, b))); g.closePath(); g.fill(); } }
    const t = new T.CanvasTexture(cv); t.flipY = true; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t;
  }

  function create(canvas) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, stencil: false, powerPreference: 'high-performance' });
    gl.toneMapping = T.ACESFilmicToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(56, 1, .08, 6000), v4 = () => new T.Vector4(), U = {
      time: { value: 0 }, noise: { value: NOISE }, grassT: { value: GRASS }, fogC: { value: C('#fff') }, fogS: { value: C('#fff') }, fogD: { value: .001 }, sunD: { value: V3(0, 1, 0) }, sunC: { value: C('#fff') }, wind: { value: new T.Vector2(1, 0) },
      top: { value: C('#fff') }, horB: { value: C('#fff') }, mid: { value: C('#fff') }, hor: { value: C('#fff') }, cloud: { value: .5 }, deep: { value: C('#fff') }, shal: { value: C('#fff') }, rect: { value: v4() }, sdf: { value: null }, sdf2: { value: null }, pathC: { value: C('#8d8578') }, shade: { value: null }, skyT: { value: null }, seed: { value: 0 },
      ambS: { value: C('#fff') }, ambG: { value: C('#fff') }, holeP: { value: v4() }, hide: { value: v4() }, spot: { value: v4() }, crowdR: { value: 3.5 }, sunK: { value: 1 }
    };
    const sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); Object.assign(sun.shadow.camera, { left: -2.7, right: 2.7, top: 2.7, bottom: -2.7, near: 8, far: 26 }); sun.shadow.bias = -.00022; sun.shadow.normalBias = .012; sun.shadow.radius = 1.9; scene.add(sun, sun.target);
    scene.fog = new T.FogExp2('#fff', .0002); const wild = G.Nature.create(gl, U, FOG, OUT), SUN = wild.SUN;
    const litU = () => Object.assign(T.UniformsUtils.clone(T.UniformsLib.lights), U);
    const SHV = '#include <common>\n#include <shadowmap_pars_vertex>\n', SHF = '#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\nfloat castS(){\n#if NUM_DIR_LIGHT_SHADOWS > 0\nDirectionalLightShadow q=directionalLightShadows[0];return getShadow(directionalShadowMap[0],q.shadowMapSize,q.shadowBias,q.shadowRadius,vDirectionalShadowCoord[0]);\n#else\nreturn 1.;\n#endif\n}\n', SHC = '\n#if NUM_DIR_LIGHT_SHADOWS > 0\nvDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(wp,1.);\n#endif\n';

    /* sky: ray-marched once per hole into a texture, then reused for the dome, reflections and lighting */
    const skyRT = new T.WebGLRenderTarget(1792, 640, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, depthBuffer: false }); U.skyT.value = skyRT.texture;
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: Object.assign({ pass: { value: 0 } }, U), depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform vec3 top,mid,hor,horB,sunC,sunD;uniform float cloud,seed,pass;uniform sampler2D noise;
      vec4 nz(vec2 p){p=p*256.+.5;vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);return textureLod(noise,(i+f-.5)/256.,0.);}
      float V3(vec3 p){float k=p.y,i=floor(k),f=k-i;f=f*f*(3.-2.*f);vec2 o=vec2(.37,.61);return mix(nz(p.xz+i*o).g,nz(p.xz+(i+1.)*o).g,f);}
      float N(vec2 p){mat2 A=mat2(.80,.60,-.60,.80),B=mat2(.36,.93,-.93,.36);vec4 a=nz(A*p),b=nz(B*p*3.17+.31),c=nz(A*B*p*5.1+.17),d=nz(B*A*p*.51+.7);return a.r*.44+d.r*.20+b.g*.24+c.b*.12;}
      float den(vec3 p){float h=(p.y-1.)/.36;float cov=nz(p.xz*.021+seed).r;vec2 q=p.xz*.075+seed;float b=mix(N(q),V3(vec3(mat2(.45,.89,-.89,.45)*p.xz*.12+seed,p.y*9.)),.36);
        float th=mix(.62,.40,cloud)+(.5-cov)*.42;float prof=smoothstep(0.,.10,h)*(1.-smoothstep(.25,1.,h)*.9);float e=V3(vec3(mat2(.83,.56,-.56,.83)*p.xz*.23,p.y*22.));
        return clamp((b-th-(1.-prof)*.20-(e-.5)*.16)*7.5,0.,1.);}
      void main(){float az=(u.x-.5)*6.2831853,y=u.y*u.y,r=sqrt(max(0.,1.-y*y));vec3 v=vec3(cos(az)*r,y,sin(az)*r);
      float ws=dot(normalize(v.xz+1e-5),normalize(sunD.xz))*.5+.5;vec3 c=mix(mix(horB,hor,pow(ws,1.6)),mid,1.-exp(-y*mix(9.,5.2,ws)));c=mix(c,top,1.-exp(-max(0.,y-.03)*2.3));float s=max(dot(v,sunD),0.);
      float mx=max(sunC.r,.001);vec3 gl=pow(sunC/mx,vec3(2.6))*mx;vec3 sky=c+gl*(pow(s,6.)*.07+pow(s,40.)*.12+pow(s,300.)*.35);float low=exp(-y*9.);sky+=gl*low*pow(s,3.)*.16;c=sky;
      vec2 cq=mat2(.829,.559,-.559,.829)*v.xz/(v.y+.18);cq+=(vec2(nz(cq*.09+seed).r,nz(cq*.09+.4).g)-.5)*.35;float ci=smoothstep(.42,.84,nz(cq*vec2(.05,.13)+seed*2.).r*.68+nz(mat2(.94,.34,-.34,.94)*cq*vec2(.06,.19)).g*.34)*smoothstep(.05,.35,y)*.42;c=mix(c,mix(c,sunC*1.02+.05,.72),ci);
      if(y>.006){float t0=1./y,t1=1.36/y;t1=min(t1,t0+3.2);float dt=(t1-t0)/32.,T=1.;vec3 acc=vec3(0.);float j=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))+pass)/float(PASSES);
        for(int i=0;i<32;i++){vec3 p=v*(t0+dt*(float(i)+j));float d=den(p);if(d>.01){float o=0.;for(int k=1;k<5;k++)o+=den(p+sunD*vec3(1.,1.,1.)*float(k)*.05);float li=exp(-o*.95)*.86+.14*exp(-o*.2);li*=1.-.45*exp(-d*3.);
          float ph=.72+.9*pow(s,8.);vec3 am=mix(mid,top,.35)*.62+hor*.20;float h=(p.y-1.)/.36;vec3 cc=mix(sunC,gl,.5)*li*1.12*ph+am*(.62+.6*h);float a=1.-exp(-d*dt*15.);acc+=T*a*cc;T*=1.-a;if(T<.02)break;}}
        float f=smoothstep(.012,.13,y);float A=(1.-T)*f;vec3 cl=acc/max(1.-T,.001);cl=mix(cl,sky,exp(-y*11.)*.75);c=mix(c,cl,A);}
      gl_FragColor=vec4(c/float(PASSES),1.);}`, defines: { PASSES: 3 }, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true
    })), qs = new T.Scene(), qc = new T.Camera(); quad.frustumCulled = false; qs.add(quad);
    const domeM = env => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, toneMapped: !env, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform sampler2D skyT;uniform vec3 sunD,sunC,ambG,fogC;${SKYUV}void main(){vec3 v=normalize(d);vec2 q=skyUV(vec3(v.x,max(v.y,.00004),v.z)),e=vec2(.8/1792.,.8/640.);vec3 c=(textureLod(skyT,q+e,0.).rgb+textureLod(skyT,q-e,0.).rgb+textureLod(skyT,q+vec2(e.x,-e.y),0.).rgb+textureLod(skyT,q+vec2(-e.x,e.y),0.).rgb)*.25;${env ? 'c=mix(c,ambG*.8,smoothstep(.02,-.06,v.y));c+=sunC*smoothstep(.985,.999,dot(v,sunD))*9.;' : 'float s=max(dot(v,sunD),0.);vec3 gl=pow(sunC/max(sunC.r,.001),vec3(2.2))*sunC.r;c+=sunC*smoothstep(.99990,.99997,s)*14.+gl*(pow(s,9000.)*3.+pow(s,1200.)*.7+pow(s,160.)*.12);c=mix(c,fogC,smoothstep(.02,-.01,v.y));'}gl_FragColor=vec4(c,1.);${env ? '' : OUT}}` });
    const sky = new T.Mesh(new T.SphereGeometry(4500, 40, 24), domeM(0)); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
    const envS = new T.Scene(); envS.add(new T.Mesh(new T.SphereGeometry(10, 40, 24), domeM(1))); const pm = new T.PMREMGenerator(gl); let envRT = null;
    const skyDone = {}; function bakeSky(key) { if (skyDone.k === key) return; skyDone.k = key; const rt = gl.getRenderTarget(); const ac = gl.autoClear, cc = new T.Color(), ca = gl.getClearAlpha(); gl.getClearColor(cc); gl.setClearColor(0, 0); gl.setRenderTarget(skyRT); gl.clear(); gl.autoClear = false; skyRT.texture.generateMipmaps = false; for (let i = 0; i < 3; i++) { if (i === 2) skyRT.texture.generateMipmaps = true; quad.material.uniforms.pass.value = i; gl.render(qs, qc); } gl.autoClear = ac; gl.setClearColor(cc, ca); gl.setRenderTarget(rt); const old = envRT; envRT = pm.fromScene(envS, 0, .1, 20); scene.environment = envRT.texture; if (old) old.dispose(); }

    const seaG = new T.CircleGeometry(5000, 48); seaG.rotateX(-Math.PI / 2);
    const SEA = -.15, mirRT = new T.WebGLRenderTarget(512, 1024, { type: T.HalfFloatType, generateMipmaps: false }), mirC = new T.PerspectiveCamera(); Object.assign(U, { waves: { value: WAVES }, mirT: { value: mirRT.texture }, mirM: { value: new T.Matrix4() }, mirK: { value: 0 } });
    const sea = new T.Mesh(seaG, new T.ShaderMaterial({
      transparent: true, uniforms: U, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `varying vec3 w;uniform vec3 deep,shal,sunC,ambS;uniform float time,mirK;uniform sampler2D noise,sdf,skyT,waves,mirT;uniform mat4 mirM;uniform vec4 rect;uniform vec2 wind;${FOG}${SKYUV}${SUN}
      vec3 wv(vec2 p,float a,float t){float c=cos(a),s=sin(a);vec3 v=texture2D(waves,vec2(c*p.x+s*p.y,-s*p.x+c*p.y)+vec2(t,0.)).xyz-.502;v.xy=vec2(c*v.x-s*v.y,s*v.x+c*v.y)*4.;return v;}
      void main(){vec3 V=cameraPosition-w;float D=length(V);V/=D;vec2 p=w.xz;float a0=atan(wind.y,wind.x);
      vec2 uv=vec2(w.x-rect.x,-w.z-rect.y)/rect.zw,q=clamp(uv,.002,.998);float ld=texture2D(sdf,q).a-length((uv-q)*rect.zw);vec4 na=texture2D(noise,p*.03+time*.004),nb=texture2D(noise,p*.13-time*.012);
      float gust=smoothstep(.25,.75,texture2D(noise,p*.0021+time*.0007).r),amp=(.55+.6*gust)*mix(.38,1.,smoothstep(-4.,-37.,ld));
      vec3 w1=wv(p*.0125,a0+.2,-time*.010),w2=wv(p*.041,a0-.35,-time*.019),w3=wv(p*.15,a0+.6,-time*.042),w4=wv(p*.52,a0-.8,-time*.09);
      float f3=exp(-D*.010),f4=exp(-D*.045);vec2 s=(w1.xy*.040+w2.xy*.055+w3.xy*.062*f3+w4.xy*.060*f4)*amp;vec3 n=normalize(vec3(-s.x,1.,-s.y));
      float NV=max(dot(n,V),.02),ro=smoothstep(20.,900.,D);float F=.02+.98*pow(1.-NV,5.)/(1.+3.2*ro);
      vec3 R=reflect(-V,n);R.y=abs(R.y)+.012+.10*ro;R=normalize(R);vec3 sk=textureLod(skyT,skyUV(R),2.+2.5*ro).rgb;
      if(mirK>0.){vec4 m=mirM*vec4(w,1.);vec2 mu=m.xy/m.w+s*vec2(.55,1.1)*min(1.,18./D+.12);vec4 mc=texture2D(mirT,clamp(mu,.002,.998));vec2 e=abs(mu-.5);float k=mc.a*smoothstep(.5,.46,max(e.x,e.y))*mirK;sk=mix(sk,mc.rgb/max(mc.a,.001),k);}
      float sh=sunVis(w+vec3(0.,.3,0.),.5),crest=clamp((w1.z*.5+w2.z*.5)*2.2+.5,0.,1.);float up=.30+.70*max(sunD.y,.12)*2.;
      vec3 li=ambS*.95+sunC*max(sunD.y,.05)*sh;float dep=smoothstep(-34.,-1.,ld+na.r*10.-5.);vec3 body=mix(deep,shal,dep*dep*.85)*li*up*2.6;
      float tow=pow(max(dot(-V,normalize(vec3(sunD.x,0.,sunD.z))),0.),3.);body+=shal*sunC*sh*crest*crest*(.030+.16*tow)*exp(-D*.004);
      vec3 c=mix(body,sk,F);
      vec3 H=normalize(V+sunD);vec2 hs=-H.xz/max(H.y,.02);float vr=mix(.0010,.0062,smoothstep(3.,420.,D))*(.6+.7*gust);vec2 dl=hs-s;float gl=exp(-dot(dl,dl)/(2.*vr))/(6.2832*vr),FH=.02+.98*pow(1.-max(dot(V,H),0.),5.);
      float tw=texture2D(waves,p*.9+time*.11).z*texture2D(waves,p.yx*1.31-time*.09).z*4.;gl*=mix(1.,tw*tw*1.3,exp(-D*.012)*.85);c+=sunC*3.14*min(gl*FH/(4.*NV*max(H.y*H.y,.05)),3.2)*sh*mix(.50,.17,smoothstep(60.,500.,D));
      float sw=ld+sin(time*.45+na.r*11.+w.x*.03)*1.6,line=smoothstep(.76,1.,sin(sw*.62+time*.8+na.g*4.))*smoothstep(-24.,-7.,ld),fo=smoothstep(-5.5,-.9,sw+nb.g*5.-2.5)+line*.75;vec4 nc=texture2D(noise,p*.61+s*.6+time*.006);fo*=smoothstep(.34,.72,nb.g*.45+nb.b*.25+nc.g*.38)*(.35+.9*smoothstep(.25,.7,nc.b*.6+nc.r*.4));fo*=.22;fo+=smoothstep(.86,1.,crest*.62+gust*.22+nb.b*.28)*.22*exp(-D*.0022)*smoothstep(-8.,-40.,ld);fo=clamp(fo,0.,.92);
      c=mix(c,vec3(.84,.87,.88)*(ambS*.95+sunC*sh*.30),fo);
      float al=max(smoothstep(1.2,-7.,ld+na.g*2.),max(F*.9,fo));gl_FragColor=vec4(haze(c,w),mix(1.,al,exp(-D*.006)));${OUT}}`
    })); sea.position.y = SEA; sea.renderOrder = -5; scene.add(sea);
    // the mirror image of the coast, seen from below the waterline
    let mirOn = true, mirN = 0; const nM = new T.Matrix4(), clip = new T.Vector4(), pl = new T.Plane(), pv = V3(0, 0, 0), pn = V3(0, 0, 0), BI = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    function mirror(hide) {
      if (!mirOn) { U.mirK.value = 0; return; } if (mirN++ % 2 && U.mirK.value) return; cam.updateMatrixWorld(); const y = cam.position.y - SEA; if (y < .2) { U.mirK.value = 0; return; } U.mirK.value = 1;
      cam.getWorldDirection(pn); mirC.position.set(cam.position.x, SEA - y, cam.position.z); mirC.up.set(0, -1, 0).applyQuaternion(cam.quaternion); pv.set(0, 1, 0).applyQuaternion(cam.quaternion); mirC.up.set(-pv.x, pv.y, -pv.z).multiplyScalar(1); mirC.up.set(pv.x, -pv.y, pv.z).negate(); mirC.lookAt(mirC.position.x + pn.x, mirC.position.y - pn.y, mirC.position.z + pn.z);
      mirC.projectionMatrix.copy(cam.projectionMatrix); mirC.projectionMatrixInverse.copy(cam.projectionMatrixInverse); mirC.updateMatrixWorld(); mirC.matrixWorldInverse.copy(mirC.matrixWorld).invert(); U.mirM.value.copy(BI).multiply(mirC.projectionMatrix).multiply(mirC.matrixWorldInverse);
      pl.setFromNormalAndCoplanarPoint(pn.set(0, 1, 0), pv.set(0, SEA - .05, 0)).applyMatrix4(mirC.matrixWorldInverse); clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = mirC.projectionMatrix.elements, qx = (Math.sign(clip.x) + e[8]) / e[0], qy = (Math.sign(clip.y) + e[9]) / e[5], qw = (1 + e[10]) / e[14]; clip.multiplyScalar(2 / (clip.x * qx + clip.y * qy - clip.z + clip.w * qw)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
      const off = [sky, sea, blades, ...hide].filter(o => o && o.visible); for (const o of off) o.visible = false; const au = gl.shadowMap.autoUpdate, rt = gl.getRenderTarget(), ca = gl.getClearAlpha(); gl.shadowMap.autoUpdate = false; U.mirT.value = null; gl.setClearAlpha(0); gl.setRenderTarget(mirRT); gl.clear(); gl.render(scene, mirC); gl.setRenderTarget(rt); gl.setClearAlpha(ca); U.mirT.value = mirRT.texture; gl.shadowMap.autoUpdate = au; for (const o of off) o.visible = true;
    }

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
      if(rk>.01){float wx=smoothstep(.25,.75,abs(n.x)/(abs(n.x)+abs(n.z)+.001));vec4 ta=mix(texture2D(noise,vec2(w.x*.030,w.y*.12)),texture2D(noise,vec2(w.z*.030,w.y*.12)),wx),tb=mix(texture2D(noise,vec2(w.x,w.y)*.11),texture2D(noise,vec2(w.z,w.y)*.11),wx),tc=mix(texture2D(noise,vec2(w.x,w.y)*.5),texture2D(noise,vec2(w.z,w.y)*.5),wx);float str=ta.g,cr=tb.r,f=tc.g*.6+tc.b*.4;vec3 rc=mix(L(.24,.28,.13),L(.41,.40,.26),str*.75+f*.35-.05);rc*=.6+.55*smoothstep(.30,.62,cr*.55+f*.45);c=mix(c,rc,rk);nn=normalize(mix(nn,n+vec3(f-.5,cr-.5,str-.5)*.9,rk));gls*=1.-rk;}
      vec4 xx=texture2D(sdf2,uv);float bh=smoothstep(2.2,.2,s.a+n2.r*2.-1.)*smoothstep(-.2,-1.4,max(bk,max(s.r,gr))),ms=smoothstep(.35,-.45,s.a);{vec3 mc=mix(L(.27,.27,.13),L(.50,.43,.22),smoothstep(.3,.7,n1.r*.45+n2.g*.35+n3.g*.25));mc=mix(mc,L(.36,.42,.18),smoothstep(.5,.75,n1.g*.7+n2.r*.35)*.7);mc=mix(mc,L(.82,.77,.66),smoothstep(.25,.6,xx.b+n2.b*.2-.1));c=mix(c,mix(mix(L(.24,.34,.13),L(.38,.40,.20),n2.g),mc,ms),max(bh,ms));lg=mix(lg,1.,bh);rk*=1.-ms;}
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

    const std = o => { const m = new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: .85, metalness: 0 }, o)); return m; }, lam = std;
    // buildings take their shadows from the view of the sun
    const inSun = m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, { sunT: U.sunT, sunM: U.sunM, sunR: U.sunR, sunD: U.sunD, sunK: U.sunK }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 sW;').replace('#include <project_vertex>', '#include <project_vertex>\nsW=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 sW;uniform vec3 sunD;uniform float sunK;' + SUN).replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('RE_Direct( directLight', 'directLight.color*=sunK*sunVis(sW+sunD*.35,.10);RE_Direct( directLight').replace(/RE_Direct\( directLight/g, 'RE_Direct( directLight')); }; m.customProgramCacheKey = () => 'inSun'; return m; };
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
    let few = false; const lite = on => { few = on; mirOn = !on; wild.detail(on ? 5 : 12); if (reeds) reeds.geometry.instanceCount = on ? reeds.userData.full * .4 | 0 : reeds.userData.full; };
    const BN = 26000, bladeM = new T.ShaderMaterial({
      uniforms: litU(), lights: true, side: T.DoubleSide, vertexShader: SHV + `attribute vec2 k,ln;attribute vec4 ip;attribute vec2 ih;uniform float time;uniform vec2 wind;uniform vec4 hide,spot;varying vec3 w;varying vec2 vk;varying vec3 gc;varying float sh;varying float vh;uniform sampler2D shade;${TURF}
      void main(){float c=cos(ih.y),s=sin(ih.y);float D=distance(ip.xz,spot.xy),f=1.-smoothstep(spot.z*.55,spot.z,D);f*=1.-smoothstep(mix(7.,17.,smoothstep(.015,.06,ih.x)),mix(12.,30.,smoothstep(.015,.06,ih.x)),distance(cameraPosition,ip.xyz));float H=ih.x*f;vh=smoothstep(.008,.05,ih.x)*(.35+.65*f);vec3 q=vec3(position.x+ln.x*H,position.y*H,position.z+ln.y*H);q.xz=mat2(c,s,-s,c)*q.xz;q.xz+=wind*k.x*k.x*sin(time*2.6+ip.x*2.+ip.z*1.7)*H*.05;
      float hd=distance(ip.xz,hide.xy);q.y*=smoothstep(hide.z*.3,hide.z,hd);w=ip.xyz+q;vec3 wp=w;vk=k;vec2 p=vec2(ip.x,-ip.z);vec2 uv=(p-rect.xy)/rect.zw;vec4 sd=texture2D(sdf,uv);float lg;vec3 V=normalize(cameraPosition-w);gc=turf(p,sd,tee(p),texture2D(noise,p*.012),texture2D(noise,p*.083),.05,normalize(vec2(-V.x,V.z)),lg);sh=texture2D(shade,uv).r;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);${SHC}}`,
      fragmentShader: SHF + `varying vec3 w;varying vec2 vk;varying vec3 gc;varying float sh;varying float vh;uniform vec3 sunC,ambS;${FOG}void main(){vec3 c=gc*mix(1.,mix(.52,1.42,vk.x)*(.72+.56*vk.y),mix(.22,1.,vh));c=mix(c,c*vec3(1.25,1.08,.7),fract(vk.y*9.)*.45*vh);float cs=castS()*sh;vec3 V=normalize(w-cameraPosition);float bl=pow(max(dot(V,sunD),0.),3.);c*=ambS*(.45+.5*vk.x)+sunC*cs*(.55+.35*vk.x+bl*vec3(1.,1.05,.45)*vk.x)*mix(.60,1.,smoothstep(.0,.35,vh));gl_FragColor=vec4(haze(c,w),1.);${OUT}}`
    });
    const ipB = new T.InstancedBufferAttribute(new Float32Array(BN * 4), 4), ihB = new T.InstancedBufferAttribute(new Float32Array(BN * 2), 2); bladeG.setAttribute('ip', ipB); bladeG.setAttribute('ih', ihB); const blades = new T.Mesh(bladeG, bladeM); blades.frustumCulled = false; blades.visible = false; scene.add(blades); let bladeAt = null;
    function plant(c, x, z) { // stand real blades up around the ball
      const key = c.i + ':' + x.toFixed(2) + ':' + z.toFixed(2); if (bladeAt === key) return; bladeAt = key; const R = 9.5, r = rng(12), st = .5, m = Math.ceil(R / st), w = m * 2 + 1, gh = new Float32Array(w * w); U.spot.value.set(x, z, R, 0);
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const X = x + (i - m) * st, y = -(z + (j - m) * st), g = c.sd.green(X, y), f = c.sd.fair(X, y), b = c.sd.bunk(X, y), t = c.sd.tee(X, y); let h = f > -15 || g > -15 ? .062 : .10; if (f > -2.2) h = .034; if (f > 0) h = .013; if (t > -.2) h = .009; if (g > -1.7) h = .010; if (g > -.3) h = 0; if (b > -.35) h = 0; if (c.height(X, -y) < .25 || c.sd.path(X, y) > -.1 || c.sd.floor(X, y) > .5 && f < -2) h = 0; gh[j * w + i] = h; }
      let n = 0; for (let i = 0; i < (few ? 14000 : BN * 1.4) && n < (few ? 10000 : BN); i++) { const q = R * Math.pow(r(), .68), a = r() * 6.28, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, h = gh[Math.round((Z - z) / st + m) * w + Math.round((X - x) / st + m)]; if (!h || h < .02 && q > 6.5) continue; ipB.setXYZW(n, X, c.height(X, Z) - .002, Z, 0); ihB.setXY(n, h * (.65 + r() * .7), r() * 6.28); n++; }
      bladeG.instanceCount = n; ipB.needsUpdate = ihB.needsUpdate = true; blades.visible = n > 0;
    }

    const stakeG = new T.CylinderGeometry(.016, .016, .95, 6).translate(0, .42, 0), stakeM = new T.MeshStandardMaterial({ color: '#1f5b3a', roughness: .6 });
    let hole = null, flag, pinG, birds = [], boats = [], gone = [];
    // distant headlands
    const isles = new T.Group(); scene.add(isles);
    { const r = rng(9), hm = new T.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 w,n;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: `varying vec3 w,n;uniform sampler2D noise;uniform vec3 sunC,ambS;${FOG}void main(){vec4 a=texture2D(noise,w.xz*.004),b=texture2D(noise,vec2(w.x+w.z,w.y*2.)*.013);vec3 c=mix(vec3(.03,.05,.02),vec3(.08,.10,.04),a.r*.7+b.g*.5-.1);vec3 N=normalize(n+(b.rgb-.5)*.8);c*=ambS*.9+sunC*max(dot(N,sunD),0.);gl_FragColor=vec4(haze(c,w),1.);${OUT}}` });
      for (let i = 0; i < 12; i++) { const a = 2.0 + i / 12 * 2.5 + r() * .15, d = 2500 + r() * 900, w = 420 + r() * 420, h = 9 + r() * 8, g = new T.PlaneGeometry(2, 2, 40, 24).rotateX(-Math.PI / 2), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), z = p.getZ(j), q = Math.max(0, 1 - Math.hypot(x, z)), f = noise(x * 2.2 + i * 7, z * 2.2) * .8 + noise(x * 5 + i, z * 5 + 3) * .35 + noise(x * 11, z * 11 + i) * .16; p.setY(j, Math.pow(q, .55) * (1 + f) - .06); } g.scale(w, h, w * .55); g.computeVertexNormals(); const m = new T.Mesh(g, hm); m.rotation.y = -a + 1.57; m.position.set(Math.cos(a) * d, -2, Math.sin(a) * d); isles.add(m); } }

    const birdG = new T.BufferGeometry(); birdG.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.22, 0, 0, .22, .9, 0, .05, 0, 0, .22, 0, 0, -.22, -.9, 0, .05], 3)); birdG.computeVertexNormals();
    for (let i = 0; i < 7; i++) { const b = new T.Mesh(birdG.clone(), new T.MeshBasicMaterial({ color: '#dfe2e0', side: T.DoubleSide })); b.userData = { r: 40 + i * 13, s: .12 + i * .013, p: i * 1.7, h: 24 + i * 5 }; scene.add(b); birds.push(b); }
    const boatG = merge([[new T.BoxGeometry(9, 1.3, 2.3, 10, 2, 2).translate(0, .35, 0), (x, y) => y > .9 ? C('#b08a5c') : C('#eef0ee'), (x, y, z) => { const k = x > 0 ? 1 - Math.pow(x / 4.6, 2) * .95 : 1 - Math.pow(x / 9, 2) * .5; return [x + (y > .5 && x > 3 ? .5 : 0), y, z * k * (y < 0 ? .5 : 1)]; }], [new T.CylinderGeometry(.06, .08, 11.5, 6).translate(.4, 6.4, 0), C('#c9cdd0')], [new T.BoxGeometry(2.6, .5, 1.3).translate(-.6, 1.2, 0), C('#e4e7e6')]]);
    const sail = (a, b, c, bul) => { const n = 8, P = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; P.push(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, bul * 27 * u * v * w + .02); } let o = 0; for (let i = 0; i < n; i++) { const L = n - i + 1; for (let j = 0; j < L - 1; j++) { I.push(o + j, o + L + j, o + j + 1); if (j < L - 2) I.push(o + L + j, o + L + j + 1, o + j + 1); } o += L; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
    const sa = sail([.3, 1.9, 0], [.3, 11.8, 0], [-3.9, 2.0, 0], .5), sb = sail([.6, 1.6, 0], [.5, 10.4, 0], [4.7, 1.3, 0], .4);
    for (let i = 0; i < 4; i++) { const b = new T.Group(), m = new T.MeshStandardMaterial({ color: '#f1f1ec', side: T.DoubleSide, roughness: .9 }); b.add(new T.Mesh(boatG, std({ roughness: .35 })), new T.Mesh(sa, m), new T.Mesh(sb, m)); scene.add(b); boats.push(b); }

    const town = G.Town.create({ U, FOG, OUT, wild, inSun, std, merge });
    // the gallery: standing figures baked from the golfer model (golfer/people.png), roped off around the greens
    // twelve people in eight poses (golfer/people.webp): two ways of standing, clapping, cheering, sitting, and clapping from a seat; people_n.webp says which way each spot faces
    let crowdT = null, joy = { t: 99, n: 0, up: 0 }; const POSE = `uniform float time,clap,cheer;vec2 tile(vec2 uv,vec2 iv){float seat=step(11.5,iv.x),e=fract(iv.y*13.7),f=fract(time*(2.1+e*.9)+iv.y*9.),on=step(e*.9+.02,clap),up=step(fract(iv.y*5.3),cheer)*(1.-seat);float r=seat>.5?mix(5.,f<.5?6.:7.,on):mix(step(.55,fract(iv.y*3.1)),f<.5?2.:3.,on);r=mix(r,4.,up);return vec2((mod(floor(iv.x),12.)+uv.x)/12.,(7.-r+uv.y)/8.);}`;
    const crowdM = new T.ShaderMaterial({ alphaToCoverage: true, uniforms: Object.assign({ map: { value: null }, nmap: { value: null }, clap: { value: 0 }, cheer: { value: 0 } }, U), vertexShader: `attribute vec4 ip;attribute vec2 iv;varying vec2 u;varying vec3 w,vr;varying float k,sh,hy;uniform vec4 hide;uniform vec3 sunD;uniform float crowdR;${SUN}${POSE}void main(){sh=sunVis(ip.xyz+vec3(0.,.3+.9*position.y*ip.w,0.)+sunD*.7,.12);vec2 d=normalize(cameraPosition.xz-ip.xz);float fl=fract(iv.y*17.)>.5?-1.:1.;vec3 r=vec3(d.y,0.,-d.x);vr=r*fl;float up=step(fract(iv.y*5.3),cheer)*step(iv.x,11.5);vec3 q=r*position.x*ip.w*fl+vec3(0.,(position.y-.0136)*ip.w,0.);q+=r*sin(time*.7+iv.y*40.)*.012*position.y;q.y+=up*abs(sin(time*5.5+iv.y*30.))*.09;w=ip.xyz+q;hy=position.y;if(distance(cameraPosition.xz,ip.xz)<crowdR||distance(hide.xy,ip.xz)<6.5)w.y-=99.;u=tile(uv,iv);k=.88+.24*fract(iv.y*7.);if(iv.x>11.5)k*=.8;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `varying vec2 u;varying vec3 w,vr;varying float k,sh,hy;uniform sampler2D map,nmap;uniform vec3 sunC,ambS,ambG;${FOG}void main(){vec4 t=texture2D(map,u);float a=(t.a-.45)/max(fwidth(t.a),.0001)+.5;if(a<.05)discard;vec3 q=texture2D(nmap,u).xyz*2.-1.,f=normalize(vec3(cameraPosition.x-w.x,0.,cameraPosition.z-w.z)),N=normalize(vr*q.x+vec3(0.,q.y,0.)+f*max(q.z,.1));float d=dot(N,sunD);vec3 al=pow(t.rgb,vec3(2.2))*k,c=al*(mix(ambG,ambS,N.y*.5+.5)*(.62+.38*smoothstep(0.,.5,hy))+sunC*sh*max(0.,d*.92+.08)*.52);gl_FragColor=vec4(haze(c,w),clamp(a,0.,1.));${OUT}}` });
    const crowdD = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: crowdM.uniforms, vertexShader: `attribute vec4 ip;attribute vec2 iv;varying vec2 u;uniform vec3 sunD;${POSE}void main(){vec2 d=normalize(sunD.xz);u=tile(uv,iv);gl_Position=projectionMatrix*viewMatrix*vec4(ip.xyz+vec3(d.y,0.,-d.x)*position.x*ip.w+vec3(0.,(position.y-.0136)*ip.w,0.),1.);}`, fragmentShader: 'varying vec2 u;uniform sampler2D map;void main(){if(texture2D(map,u).a<.45)discard;gl_FragColor=vec4(1.);}' });
    const crowdReady = Promise.all(['golfer/people.webp', 'golfer/people_n.webp'].map(f => new T.TextureLoader().loadAsync(f))).then(([t, n]) => { t.anisotropy = 4; crowdM.uniforms.map.value = crowdT = t; crowdM.uniforms.nmap.value = n; }).catch(() => { });
    function applaud(k, up) { joy = { t: 0, n: k, up: up || 0 }; } function crowdLife(dt) { joy.t += dt; const L = 2.2 + joy.n * 2.6, e = clamp(joy.t / .5, 0, 1) * clamp((L - joy.t) / 1.6, 0, 1); crowdM.uniforms.clap.value = e * joy.n; crowdM.uniforms.cheer.value = e * joy.up * clamp((L * .7 - joy.t) / .8, 0, 1); }
    function gallery(c) {
      const r = rng(c.i * 7 + 2), out = [], gx = c.green.x, gy = -c.green.z, F = c.H.fairway, l = F[F.length - 1], bx = gx - l[0], by = gy - l[1], bl = Math.hypot(bx, by) || 1, R = 0, ok = (x, y) => !(c.stand && c.stand.has(x, -y, 1.2)) && c.sd.land(x, y) > 3 && c.sd.bunk(x, y) < -1.6 && c.height(x, -y) > .6 && c.sd.path(x, y) < -.3 && !c.trees.some(t => Math.hypot(t.x - x, t.z + y) < 1.1), stakes = [], ropes = []; void R; let last = null;
      for (let i = 0; i <= 300; i++) { const a = i / 300 * 6.2832, dx = Math.cos(a), dy = Math.sin(a), f = (dx * bx + dy * by) / bl; if (f < -.25 || noise(dx * 1.6 + c.i * 5, dy * 1.6) < -.22) { last = null; continue; } let d = 4; while (d < 40 && c.sd.green(gx + dx * d, gy + dy * d) > -7.5) d += .4; const px = gx + dx * d, py = gy + dy * d; if (!ok(px, py)) { last = null; continue; }
        if (i % 6 === 0) { const h = c.height(px, -py); stakes.push([px, h, -py]); if (last) ropes.push(last, [px, h + .82, -py]); last = [px, h + .82, -py]; }
        for (let k = 0; k < 3; k++) { if (r() < .3 + k * .16) continue; const q = d + .7 + k * .75 + r() * .3, x = px + dx * (q - d) + (r() - .5) * .3, y = py + dy * (q - d) + (r() - .5) * .3; if (ok(x, y)) out.push([x, c.height(x, -y) - .03, -y, r() * 12 | 0, r(), 1.6 + r() * .24]); } }
      const seats = [], S = c.stand; if (S) for (let row = 0; row < 6; row++) for (let u = -S.L / 2 + .5; u < S.L / 2 - .4; u += .56) { if (r() < .13) continue; const p = S.at(u + (r() - .5) * .16, .75 + row * 1.15); seats.push([p[0], S.hi + .56 + row * .5, p[1], 12 + (r() * 12 | 0), r(), 1.52 + r() * .2]); }
      return { out, seats, stakes, ropes };
    }
    function grandstand(S) { // white-roofed stand built in its own frame: x along, y up, z away from the green
      const y0 = S.hi, dn = S.lo - y0 - 1, box = (x, y, z, w, h, d, col) => [new T.BoxGeometry(w, h, d).translate(x, y, z), C(col)], P = [], L = S.L, tri = (pts, col) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); return [g, C(col)]; };
      P.push(box(0, (.62 + dn) / 2, .05, L, .62 - dn, .1, '#1d4a38'), box(0, .68, .05, L + .1, .1, .16, '#e9ebe6'), box(0, 1.35, .05, L, .045, .045, '#dfe3df'));
      for (let i = 0; i < 6; i++) P.push(box(0, (.55 + i * .5 + dn) / 2, .72 + i * 1.15, L, .55 + i * .5 - dn, 1.15, i % 2 ? '#7f8783' : '#8a928d'));
      for (let i = 0; i < 6; i++) P.push(box(0, .98 + i * .5, .86 + i * 1.15, L - .3, .05, .30, '#b9bfba'), box(0, .76 + i * .5, .90 + i * 1.15, L - .4, .42, .04, '#5d6661'));
      P.push(box(0, 2.6, 7.75, L, 5.2, .1, '#2c4a40')); for (const x of [-L / 2, L / 2]) P.push(box(x, (2.4 + dn) / 2, 4, .1, 2.4 - dn, 7.4, '#1d4a38'));
      for (let i = 0; i <= 4; i++) { const x = (i / 4 - .5) * L; P.push(box(x, (5.1 + dn) / 2, .25, .13, 5.1 - dn, .13, '#eef0ec'), box(x, 2.6, 7.6, .13, 5.2, .13, '#eef0ec')); }
      for (let i = 0; i < 4; i++) { const a = (i / 4 - .5) * L, b = a + L / 4, m = (a + b) / 2, A = [a, 5.15, -.5], B = [b, 5.15, -.5], D = [b, 5.15, 8.1], E = [a, 5.15, 8.1], Q = [m, 7.1, 3.8]; for (const [p, q] of [[A, B], [B, D], [D, E], [E, A]]) P.push(tri([p, Q, q], '#f3f4f0')); }
      for (const [x, z, w, d] of [[0, -.5, L, .05], [0, 8.1, L, .05], [-L / 2, 3.8, .05, 8.6], [L / 2, 3.8, .05, 8.6]]) P.push(box(x, 5.0, z, w, .42, d, '#eceeea')); P.push(box(0, 5.02, -.54, L * .5, .2, .03, '#1d4a38'));
      const m = new T.Mesh(merge(P), inSun(std({ roughness: .8, side: T.DoubleSide }))); m.userData.dep = wild.plainD; m.applyMatrix4(new T.Matrix4().makeBasis(V3(-S.dz, 0, S.dx), V3(0, 1, 0), V3(-S.dx, 0, -S.dz).negate())); m.position.set(S.x, y0, S.z); m.frustumCulled = false; return m;
    }
    const flagTex = n => { const c = document.createElement('canvas'); c.width = 384; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, 384, 256); g.fillStyle = '#a5121f'; for (const [x, y] of [[0, 0], [2, 0], [0, 2], [2, 2]]) g.fillRect(x * 128, y * 85.4, 128, 85.4); g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 256; i += 3) g.fillRect(0, i, 384, 1); g.beginPath(); g.fillStyle = '#f4f2ec'; g.arc(192, 128, 74, 0, 7); g.fill(); g.fillStyle = '#1b2a22'; g.font = '900 108px "Big Shoulders Display",Arial Narrow,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 192, 134); g.fillStyle = '#1b1d1c'; g.fillRect(0, 0, 9, 256); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

    function load(c, seed) {
      if (hole) { hole.traverse(o => { if (o.isMesh && o.userData.own) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); scene.remove(hole); U.sdf.value.dispose(); U.sdf2.value.dispose(); }
      hole = new T.Group(); scene.add(hole); gone = []; bladeAt = null; blades.visible = false;
      const S = SKIES[c.sky], sd = (S.sun ? V3(...S.sun) : (() => { const a = S.az * Math.PI / 180 - c.S.th, e = S.el * Math.PI / 180; return V3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); })()).normalize(), lin = 1 / Math.PI; gl.toneMappingExposure = S.exp;
      U.sunD.value.copy(sd); U.sunC.value.copy(C(S.sunC)).multiplyScalar(S.light * lin); for (const k of ['top', 'mid', 'hor', 'horB', 'deep', 'shal']) U[k].value.set(S[k]); U.cloud.value = S.cloud; U.seed.value = (seed || 3) % 97 * .137;
      U.ambS.value.copy(C(S.top)).lerp(C(S.mid), .55).lerp(C(S.hor), .28).multiplyScalar(S.amb * .72); U.ambG.value.copy(C(S.ground)).multiplyScalar(S.amb * .5); U.fogC.value.copy(C(S.hor)).lerp(C(S.mid), .5); U.fogS.value.copy(C(S.sunC)).lerp(C(S.hor), .4); U.fogD.value = S.fog; scene.fog.color.copy(U.fogC.value); scene.fog.density = S.fog * .75;
      sun.color.set(S.sunC); sun.intensity = S.light; bakeSky(c.sky + U.seed.value + sd.x.toFixed(2));
      const b = c.bounds; U.rect.value.set(b.X0 - .5, b.Y0 - .5, c.S.w, c.S.h); [U.sdf.value, U.sdf2.value] = sdfTex(c); U.pathC.value.copy(C(c.n === 17 ? '#8f8a80' : '#c9b898')); const crowd = gallery(c); const occ = occTex(c, crowd.out); crowd.out.push(...crowd.seats); if (c.stand) hole.add(grandstand(c.stand));
      U.wind.value.set(c.wind[0], c.wind[1]); U.holeP.value.set(c.hole.x, c.hole.y, c.hole.z, c.holeR);
      const { nx, ny } = c, P = new Float32Array(nx * ny * 3), N = new Float32Array(nx * ny * 3), I = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, l = Math.hypot(c.gx[o], 1, c.gy[o]); P.set([c.ax[i], c.h[o], -c.ay[j]], o * 3); N.set([-c.gx[o] / l, 1 / l, c.gy[o] / l], o * 3); }
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const o = j * nx + i; I.push(o, o + 1, o + nx, o + 1, o + nx + 1, o + nx); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setIndex(I);
      const land = new T.Mesh(g, turf); land.userData.own = 1; land.frustumCulled = false; land.receiveShadow = true; hole.add(land);
      const m4 = new T.Matrix4(), q = new T.Quaternion(), up = V3(0, 1, 0), col = new T.Color();
      wild.place(hole, c);
      const tg = tuftG.clone(), nT = c.tufts.length / 5, ip = new Float32Array(nT * 4), ir = new Float32Array(nT); for (let i = 0; i < nT; i++) { ip.set([c.tufts[i * 5], c.tufts[i * 5 + 1], c.tufts[i * 5 + 2], c.tufts[i * 5 + 3]], i * 4); ir[i] = c.tufts[i * 5 + 4]; }
      tg.setAttribute('ip', new T.InstancedBufferAttribute(ip, 4)); tg.setAttribute('ir', new T.InstancedBufferAttribute(ir, 1)); tg.instanceCount = nT; const tm = new T.Mesh(tg, tuftM); tm.frustumCulled = false; tm.userData.own = 1; hole.add(tm); noMir = [tm];

      if (crowd.out.length) { const n = crowd.out.length, cg = new T.InstancedBufferGeometry(), a = new Float32Array(n * 4), v = new Float32Array(n * 2); cg.setAttribute('position', new T.Float32BufferAttribute([-.25, 0, 0, .25, 0, 0, .25, 1, 0, -.25, 1, 0], 3)); cg.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); cg.setIndex([0, 1, 2, 0, 2, 3]); crowd.out.forEach((p, i) => { a.set([p[0], p[1], p[2], 2.2 * (.955 + .09 * p[4])], i * 4); v.set([p[3], p[4]], i * 2); }); cg.setAttribute('ip', new T.InstancedBufferAttribute(a, 4)); cg.setAttribute('iv', new T.InstancedBufferAttribute(v, 2)); cg.instanceCount = n; crowdM.side = T.DoubleSide; const cm = new T.Mesh(cg, crowdM); cm.frustumCulled = false; cm.userData.own = 1; cm.userData.dep = crowdD; noMir.push(cm); hole.add(cm); crowdReady.then(() => cm.visible = !!crowdT); cm.visible = !!crowdT;
        const sm = new T.InstancedMesh(stakeG, stakeM, crowd.stakes.length); crowd.stakes.forEach((p, i) => sm.setMatrixAt(i, m4.makeTranslation(p[0], p[1], p[2]))); sm.frustumCulled = false; hole.add(sm); const rp = []; for (let i = 0; i < crowd.ropes.length; i += 2) { const [A, B] = [crowd.ropes[i], crowd.ropes[i + 1]]; for (let k = 0; k < 5; k++) for (const t of [k / 5, (k + 1) / 5]) rp.push(mix(A[0], B[0], t), mix(A[1], B[1], t) - .16 * 4 * t * (1 - t), mix(A[2], B[2], t)); } const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); const rl = new T.LineSegments(rg, new T.LineBasicMaterial({ color: '#d8dcd6', transparent: true, opacity: .8 })); rl.frustumCulled = false; hole.add(rl); }
      // cup, pin and flag
      pinG = new T.Group(); pinG.position.set(c.hole.x, c.hole.y, c.hole.z);
      const cup = new T.Mesh(new T.CylinderGeometry(c.holeR, c.holeR, .16, 32, 3, true).translate(0, -.08, 0), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying float y;void main(){y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying float y;void main(){float k=smoothstep(-.10,-.012,y);vec3 c=mix(vec3(.012,.013,.012),vec3(.30,.31,.30),k*k);c=mix(c,vec3(.05,.04,.025),smoothstep(-.026,-.022,y));gl_FragColor=vec4(c,1.);${OUT}}` })), base = new T.Mesh(new T.CircleGeometry(c.holeR, 32).rotateX(-Math.PI / 2).translate(0, -.155, 0), new T.MeshBasicMaterial({ color: '#050605' }));
      const pole = new T.Mesh(new T.CylinderGeometry(.0065, .0085, 2.35, 10).translate(0, 1.03, 0), std({ vertexColors: false, color: '#f2f1ea', roughness: .35 })), cap = new T.Mesh(new T.SphereGeometry(.016, 10, 8), pole.material); cap.position.y = 2.21; pole.castShadow = true;
      const fg = new T.PlaneGeometry(.52, .36, 18, 8).translate(.26, 0, 0); flag = new T.Mesh(fg, new T.MeshStandardMaterial({ map: flagTex(c.n), side: T.DoubleSide, roughness: .8 })); flag.position.y = 2.0; flag.castShadow = true; flag.userData.base = fg.attributes.position.array.slice(); flag.rotation.y = -Math.atan2(c.wind[1], c.wind[0]);
      const stick = new T.Group(); stick.add(pole, cap, flag); pinG.add(cup, base, stick); pinG.userData = { pole, flag, stick }; hole.add(pinG);
      // tee markers
      const mk = merge([[new T.SphereGeometry(.062, 24, 16).translate(0, .072, 0), (x, y) => y > .062 && y < .084 ? C('#e08a2a') : C('#173f7d')], [new T.CylinderGeometry(.03, .036, .02, 16).translate(0, .01, 0), C('#d9d4c8')]]); for (const s of [-1, 1]) { const x = s * 2.6, z = -.4, k = new T.Mesh(mk, std({ roughness: .18 })); k.castShadow = true; k.position.set(x, c.height(x, z), z); hole.add(k); }
      { const [x, y] = c.S.lamp; hole.add(town.lighthouse(x, Math.max(1, c.height(x, -y)), -y)); hole.add(...town.houses(c), ...town.marina(c), ...town.bulkheads(c), town.beyond(c)); reeds = town.marsh(c, few); hole.add(reeds); noMir.push(reeds); }
      const r = rng(seed || 3); boats.forEach((o, i) => { const s = i % 2 ? 1 : -1; { void s; const e = -360 - r() * 520 - c.S.tee[0], n = -380 + r() * 420 - c.S.tee[1], co = Math.cos(c.S.th), si = Math.sin(c.S.th); o.position.set(e * co - n * si, -.2, -(e * si + n * co)); } o.rotation.y = r() * 6; o.userData.p = r() * 6; });
      wild.bake(hole, land, c, sd, occ); { const co = Math.cos(c.S.th), si = Math.sin(c.S.th), [tx, ty] = c.S.tee; isles.rotation.y = c.S.th; isles.position.set(-(tx * co - ty * si), 0, tx * si + ty * co); } birds.forEach((o, i) => o.userData.c = [c.green.x + (i - 3) * 14, -(b.Y0 + (b.Y1 - b.Y0) * (.45 + i * .06))]);
    }

    const zero = new T.Matrix4().makeScale(0, 0, 0), setT = (t, m) => { for (const i of [t.im, t.iw]) { i.setMatrixAt(t.ii, m); i.instanceMatrix.needsUpdate = true; } }; let man = null, litAt = 1, noMir = [], reeds = null;
    function openView(c, p) { // hide a tree that stands between the camera and the ball at p
      const a = cam.position; for (const t of c.trees) { if (gone.includes(t)) continue; const ex = p.x - a.x, ez = p.z - a.z, l2 = ex * ex + ez * ez + .001; let hit = Math.hypot(t.x - a.x, t.z - a.z) < 1.1; for (let i = 0; i < 8 && !hit; i++) { const u = i / 8, x = a.x + ex * u, z = a.z + ez * u, y = a.y + (p.y - a.y) * u - t.y, d = Math.hypot(t.x - x, t.z - z); hit = d < t.r * .9 && Math.abs(y - t.cy) < t.ch; } if (!hit) { const u = ((t.x - a.x) * ex + (t.z - a.z) * ez) / l2; hit = u > 0 && u < .97 && Math.abs((t.x - a.x) * ez - (t.z - a.z) * ex) / Math.sqrt(l2) < t.trunk + .25 && a.y + (p.y - a.y) * u < t.y + t.cy; } if (hit) { gone.push(t); } }
    }
    function clearView(c, x, z, dx, dz) { // hide trees standing between the camera and the ball
      for (const t of gone) if (t.im) setT(t, t.m); gone = [];
      for (const t of c.trees) { const ex = t.x - x, ez = t.z - z, k = ex * dx + ez * dz, s = Math.abs(ex * dz - ez * dx); if (k < 1.2 && k > -10 && s < t.r + 2.4) gone.push(t); }
      for (const t of c.bushes) { const ex = t.x - x, ez = t.z - z, k = ex * dx + ez * dz, s = Math.abs(ex * dz - ez * dx); if (k < 2.2 && k > -8 && s < 3.2) { gone.push(t); setT(t, zero); } }
      U.hide.value.set(x, z, .11, 0); man = [x, c.height(x, z), z, dx, dz]; litAt = .06 + .94 * wild.light(x - dz * -.0 - .0, z); plant(c, x, z);
    }
    const vA = V3(0, 0, 0);
    function tick(dt, c) { crowdLife(dt);
      U.time.value += dt; const t = U.time.value; wild.lod(cam, gone); { const s = SKIES[c.sky].light; sun.intensity = s * litAt; U.sunK.value = 1 / litAt; } sky.position.copy(cam.position); sea.position.x = cam.position.x; sea.position.z = cam.position.z;
      // the shadow map follows whichever matters on screen: the golfer or the flag
      { const p = c.hole, nm = man ? Math.hypot(cam.position.x - man[0], cam.position.z - man[2]) : 1e9, np = Math.hypot(cam.position.x - p.x, cam.position.z - p.z); if (man && nm < np + 4) vA.set(man[0], man[1] + .75, man[2]); else vA.set(p.x, p.y + 1, p.z); sun.target.position.copy(vA); sun.position.copy(U.sunD.value).multiplyScalar(16).add(vA); blades.visible = Math.hypot(cam.position.x - U.spot.value.x, cam.position.z - U.spot.value.y) < 45 && bladeG.instanceCount > 0 && bladeG.instanceCount !== Infinity; }
      if (flag) { const p = flag.geometry.attributes.position, b = flag.userData.base, w = Math.hypot(c.wind[0], c.wind[1]), k = Math.min(1, .2 + w / 5.5); for (let i = 0; i < p.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], u = x / .52; p.array[i * 3] = x * (.62 + .36 * k); p.array[i * 3 + 1] = y - (1 - k) * x * 1.1 - u * u * .03 + Math.sin(u * 5 - t * 6 + y * 3) * .012 * u; p.array[i * 3 + 2] = (Math.sin(u * 5.5 - t * (5 + w) + y * 2.4) * .062 + Math.sin(u * 11 - t * (8 + w)) * .018) * u * (1.25 - k * .4); } p.needsUpdate = true; flag.geometry.computeVertexNormals(); }
      birds.forEach(o => { const u = o.userData; if (!u.c) return; const a = t * u.s + u.p; o.position.set(u.c[0] + Math.cos(a) * u.r, u.h + Math.sin(a * 2) * 3, u.c[1] + Math.sin(a) * u.r * .7); o.rotation.y = -a; const f = Math.sin(t * 7 + u.p) * (Math.sin(t * .5 + u.p) > 0 ? .4 : .08) + .06, p = o.geometry.attributes.position; p.array[7] = p.array[16] = f; p.needsUpdate = true; });
      boats.forEach(o => { o.rotation.z = Math.sin(t * .8 + o.userData.p) * .02; o.rotation.x = .1 + Math.sin(t * .6 + o.userData.p) * .03; o.position.y = -.2 + Math.sin(t * .7 + o.userData.p) * .15; o.position.x += Math.cos(o.rotation.y) * dt * .8; o.position.z -= Math.sin(o.rotation.y) * dt * .8; });
    }
    return { applaud, gl, scene, cam, mirror: () => mirror(noMir), loaded: wild.loaded, U, load, lite, tick, clearView, openView, plant, project: (x, y, z, w, h) => { vA.set(x, y, z).project(cam); return [(vA.x + 1) / 2 * w, (1 - vA.y) / 2 * h, vA.z < 1]; }, get pin() { return pinG; }, merge, C, lam, SKIES };
  }
  G.World = { create, merge, C, NOISE, OUT };
})(window);
