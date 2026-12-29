/* Trees and bushes with photographed bark and leaves, and true sun shadows: the whole hole is drawn once from the sun's position. */
(function (G) {
  const T = THREE, V3 = (x, y, z) => new T.Vector3(x, y, z), S = 1 / 2000;
  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  const SUN = `uniform sampler2D sunT;uniform mat4 sunM;uniform vec3 sunR;
    float sunVis(vec3 p,float r){vec3 q=(sunM*vec4(p,1.)).xyz;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return 1.;vec2 e=sunR.xy*r;float z=q.z-sunR.z*r;
      return(step(z,texture2D(sunT,q.xy).r)+step(z,texture2D(sunT,q.xy+e).r)+step(z,texture2D(sunT,q.xy-e).r)+step(z,texture2D(sunT,q.xy+vec2(e.x,-e.y)).r)+step(z,texture2D(sunT,q.xy+vec2(-e.x,e.y)).r))*.2;}`;
  function create(gl, U, FOG, OUT) {
    const tl = new T.TextureLoader(), tex = (n, srgb, rep) => { const t = tl.load('trees/' + n); if (srgb) t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
    Object.assign(U, { sunT: { value: null }, sunM: { value: new T.Matrix4() }, sunR: { value: V3(1, 1, 1) } });
    const INST = `mat4 M=modelMatrix;vec3 tint=vec3(1.);
      #ifdef USE_INSTANCING
      M=M*instanceMatrix;
      #endif
      #ifdef USE_INSTANCING_COLOR
      tint=instanceColor;
      #endif
      vec3 w=(M*vec4(position,1.)).xyz;`;
    const leafM = (map, sat, glow) => new T.ShaderMaterial({ side: T.DoubleSide, alphaToCoverage: true, uniforms: Object.assign({ map: { value: map }, sat: { value: sat }, glow: { value: glow } }, U),
      vertexShader: `attribute vec2 ao;varying vec2 u;varying vec3 vw,vn,vt;varying vec2 k;varying float sh;uniform float time;uniform vec2 wind;uniform vec3 sunD;${SUN}
      void main(){${INST}vn=normalize(mat3(M)*normal);sh=sunVis(w+sunD*.45,.22);float g=sin(time*1.1+w.x*.3+w.z*.26)*.6+sin(time*2.9+w.x*1.9+w.y*2.3)*.22*(.4+uv.y);w.xz+=wind*g*.010*min(position.y,9.)*.6;w.y+=sin(time*3.7+w.x*2.7+w.z*3.1)*.012*uv.y*length(wind);vw=w;vt=tint;u=uv;k=ao;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform sampler2D map;uniform vec3 sunC,ambS,ambG;uniform float sat,glow;varying vec2 u;varying vec3 vw,vn,vt;varying vec2 k;varying float sh;${FOG}
      void main(){vec4 t=texture2D(map,u);float lod=max(0.,log2(max(length(dFdx(u)),length(dFdy(u)))*512.));float a=(t.a-.5/(1.+lod*.42))/max(fwidth(t.a),.0001)+.5;if(a<.05)discard;
      vec3 c=t.rgb;c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,sat)*vt*(.86+.28*k.y);vec3 V=normalize(cameraPosition-vw),N=normalize(vn);float d=dot(N,sunD),ao=k.x;
      vec3 o=c*mix(ambG,ambS,N.y*.5+.5)*(ao*1.05+.05);float tr=pow(max(dot(-V,sunD),0.),3.);
      o+=c*sunC*sh*(max(0.,d*.62+.38)*.62+.10)+c*c*vec3(3.4,2.9,.9)*sunC*sh*glow*(.10+tr*.95);
      gl_FragColor=vec4(haze(o,vw),clamp(a,0.,1.));${OUT}}` });
    const woodM = (map, nor, rep) => new T.ShaderMaterial({ uniforms: Object.assign({ map: { value: map }, nor: { value: nor }, rep: { value: rep } }, U),
      vertexShader: `varying vec2 u;varying vec3 vw,vn;varying float sh,hy;uniform vec2 rep;uniform float time;uniform vec2 wind;uniform vec3 sunD;${SUN}void main(){${INST}vn=normalize(mat3(M)*normal);sh=sunVis(w+vn*.12+sunD*.2,.16);float g=sin(time*1.1+w.x*.3+w.z*.26)*.6;w.xz+=wind*g*.010*min(max(position.y-1.,0.),9.)*.6;vw=w;hy=position.y;u=uv*rep;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform sampler2D map,nor;uniform vec3 sunC,ambS,ambG;varying vec2 u;varying vec3 vw,vn;varying float sh,hy;${FOG}
      void main(){vec3 c=texture2D(map,u).rgb,m=texture2D(nor,u).xyz*2.-1.,n=normalize(vn),dp=dFdx(vw),dq=dFdy(vw);vec2 du=dFdx(u),dv=dFdy(u);vec3 a=cross(dq,n),b=cross(n,dp),t=a*du.x+b*dv.x,s=a*du.y+b*dv.y;float iv=inversesqrt(max(max(dot(t,t),dot(s,s)),1e-12));n=normalize(mat3(t*iv,s*iv,n)*vec3(m.xy*1.1,m.z));
      vec3 o=c*(mix(ambG,ambS,n.y*.5+.5)*mix(.9,.45,smoothstep(3.,6.,hy))*(.45+.55*smoothstep(0.,.9,hy))+sunC*sh*max(0.,dot(n,sunD)));gl_FragColor=vec4(haze(o,vw),1.);${OUT}}` });
    const KIND = { oak: [tex('oak.webp', 1), .82, .9], pine: [tex('pine.webp', 1), .80, .55], ash: [tex('ash.webp', 1), .78, .9] };
    const LM = {}; for (const k in KIND) LM[k] = leafM(...KIND[k]); const WM = { oak: woodM(tex('oak_bark.jpg', 1, 1), tex('oak_bark_n.jpg', 0, 1), new T.Vector2(1, .8)), pine: woodM(tex('pine_bark.jpg', 1, 1), tex('pine_bark_n.jpg', 0, 1), new T.Vector2(1, .9)) }; WM.ash = WM.oak;
    const dep = (extra, frag, u) => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: Object.assign({}, U, u), vertexShader: `varying vec2 u;${extra || ''}void main(){${INST}u=uv;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, fragmentShader: `varying vec2 u;uniform sampler2D map;void main(){${frag || ''}gl_FragColor=vec4(1.);}` });
    const plainD = dep(), LD = {}; for (const k in KIND) LD[k] = dep('', 'if(texture2D(map,u).a<.45)discard;', { map: { value: KIND[k][0] } });
    const geo = {}; let trees = null;
    function build(d) {
      const o = {}; for (const lv of ['near', 'far']) { const e = d[lv]; if (!e) continue; const q = new Int16Array(bytes(e.cards)), n = q.length / 10, P = new Float32Array(n * 12), N = new Float32Array(n * 12), A = new Float32Array(n * 8), Q = new Float32Array(n * 8), I = new Uint16Array(n * 6); let cy = 0, hi = 0; for (let i = 0; i < n; i++) { cy += q[i * 10 + 1] * S / n; hi = Math.max(hi, q[i * 10 + 1] * S); }
        for (let i = 0; i < n; i++) { const g = k => q[i * 10 + k] * S, mx = g(0) + (g(3) + g(6)) / 2, my = g(1) + (g(4) + g(7)) / 2, mz = g(2) + (g(5) + g(8)) / 2; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, b], v) => { const j = i * 4 + v, x = g(0) + g(3) * a + g(6) * b, y = g(1) + g(4) * a + g(7) * b, z = g(2) + g(5) * a + g(8) * b; P.set([x, y, z], j * 3); const nx = mx * .6 + (x - mx) * 1.1, ny = (my - cy) * .7 + (y - my) * .9 + hi * .06, nz = mz * .6 + (z - mz) * 1.1, l = Math.hypot(nx, ny, nz) || 1; N.set([nx / l, ny / l, nz / l], j * 3); A.set([a, b], j * 2); Q.set([q[i * 10 + 9] / 255, (i * .6180339) % 1], j * 2); }); I.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6); }
        const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(P, 3)); lg.setAttribute('normal', new T.BufferAttribute(N, 3)); lg.setAttribute('uv', new T.BufferAttribute(A, 2)); lg.setAttribute('ao', new T.BufferAttribute(Q, 2)); lg.setIndex(new T.BufferAttribute(I, 1));
        const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.BufferAttribute(Float32Array.from(new Int16Array(bytes(e.pos)), v => v * S), 3)); wg.setAttribute('uv', new T.BufferAttribute(Float32Array.from(new Int16Array(bytes(e.uv)), v => v / 512), 2)); wg.setIndex(new T.BufferAttribute(new Uint16Array(bytes(e.idx)), 1)); wg.computeVertexNormals(); o[lv] = [lg, wg]; }
      return o;
    }
    const wait = ts => Promise.all(ts.map(t => new Promise(r => { const f = () => t.image && t.image.width ? r() : setTimeout(f, 40); f(); setTimeout(r, 15000); })));
    const loaded = Promise.all([fetch('trees/trees.json').then(r => r.json()).then(d => { for (const k in d) geo[k] = build(d[k]); }), wait(Object.values(KIND).map(k => k[0]))]);

    const SP = ['oakA', 'oakB', 'pineA', 'pineB'], sp = (t, i) => SP[t.kind * 2 + (i * 7 % 5 > 2 ? 1 : 0)], q = new T.Quaternion(), up = V3(0, 1, 0), col = new T.Color(); let sets = {}, key = '', cap = 12;
    function place(hole, c) {
      sets = {}; key = ''; trees = c.trees; trees.forEach((t, i) => { t.sp = sp(t, i); t.m = new T.Matrix4().compose(V3(t.x, t.y - .12, t.z), q.setFromAxisAngle(up, t.rot), V3(t.s, t.s, t.s)); const v = .82 + (i * 37 % 10) / 30, h = (i * 53 % 10) / 10; t.c = [v * (.90 + h * .32), v, v * (.80 + h * .2)]; });
      for (const s of SP) { const n = trees.filter(t => t.sp === s).length; if (!n) continue; const k = s.slice(0, -1); sets[s] = {}; for (const lv of ['near', 'far']) { const [lg, wg] = geo[s][lv], a = new T.InstancedMesh(lg, LM[k], n), b = new T.InstancedMesh(wg, WM[k], n); a.setColorAt(0, col); a.userData.dep = LD[k]; b.userData.dep = plainD; a.userData.tree = b.userData.tree = 1; a.count = b.count = 0; a.frustumCulled = b.frustumCulled = false; hole.add(b, a); sets[s][lv] = [a, b]; } }
      const n = c.bushes.length, [lg, wg] = geo.bush.near, a = new T.InstancedMesh(lg, LM.ash, n), b = new T.InstancedMesh(wg, WM.ash, n); a.userData.dep = LD.ash; b.userData.dep = plainD; a.frustumCulled = b.frustumCulled = false;
      c.bushes.forEach((t, i) => { t.m = new T.Matrix4().compose(V3(t.x, t.y - .08, t.z), q.setFromAxisAngle(up, t.rot), V3(t.s, t.s, t.s)); a.setMatrixAt(i, t.m); b.setMatrixAt(i, t.m); const v = .75 + (i * 37 % 10) / 28; a.setColorAt(i, col.setRGB(v * 1.05, v, v * .8)); t.im = a; t.iw = b; t.ii = i; }); hole.add(b, a);
    }
    function lod(cam, gone, all) { // the closest trees get full detail
      if (!trees) return; const p = cam && cam.position, near = new Set(all ? trees : trees.map(t => [Math.hypot(t.x - p.x, t.z - p.z), t]).filter(a => a[0] < 62).sort((a, b) => a[0] - b[0]).slice(0, cap).map(a => a[1])); const k = all ? 'all' : trees.map((t, i) => gone.includes(t) ? 2 : near.has(t) ? 1 : 0).join(''); if (k === key) return; key = k;
      for (const s in sets) for (const lv of ['near', 'far']) { const [a, b] = sets[s][lv]; let n = 0; for (const t of trees) if (t.sp === s && near.has(t) === (lv === 'near') && !(gone && gone.includes(t))) { a.setMatrixAt(n, t.m); b.setMatrixAt(n, t.m); a.setColorAt(n, col.setRGB(...t.c)); n++; } a.count = b.count = n; a.visible = b.visible = n > 0; a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true; if (a.instanceColor) a.instanceColor.needsUpdate = true; }
    }

    /* the view from the sun: depth of everything that can block it, then the light that reaches each spot of ground */
    const W = 3072, H = 2048, sunRT = new T.WebGLRenderTarget(W, H, { depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType), magFilter: T.NearestFilter, minFilter: T.NearestFilter, generateMipmaps: false }), cam = new T.OrthographicCamera(); let shRT = null;
    const groundM = new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, uniforms: Object.assign({ occ: { value: null }, sunV: { value: new T.Matrix3() } }, U), vertexShader: 'varying vec3 w,n;varying vec2 v;uniform vec4 rect;void main(){w=position;n=normal;v=(vec2(position.x,-position.z)-rect.xy)/rect.zw;gl_Position=vec4(v*2.-1.,0.,1.);}',
      fragmentShader: `varying vec3 w,n;varying vec2 v;uniform sampler2D sunT,occ;uniform mat4 sunM;uniform mat3 sunV;uniform vec3 sunR,sunD;
      void main(){vec3 N=normalize(n),l=sunV*N;vec2 g=-l.xy/max(l.z,.05);g*=min(1.,9./max(length(g),.001));vec3 q=(sunM*vec4(w+N*.06,1.)).xyz;float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,s=0.,m=0.;
      for(int i=0;i<20;i++){float r=1.3*sqrt((float(i)+.5)/20.),a=a0+float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*r;float z=texture2D(sunT,q.xy+o*sunR.xy).r,h=(q.z-z)/sunR.z-dot(g,o)-.35;if(h>0.){s+=h;m+=1.;}}
      float vis=1.;if(m>0.){float R=clamp(s/m*.0052,.07,1.1);vis=0.;for(int i=0;i<32;i++){float r=R*sqrt((float(i)+.5)/32.),a=a0+float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*r;float h=(q.z-texture2D(sunT,q.xy+o*sunR.xy).r)/sunR.z-dot(g,o)-.30;vis+=h>0.?0.:1.;}vis/=32.;}
      gl_FragColor=vec4(vis,texture2D(occ,v).g,vis,1.);}` });
    function bake(hole, land, c, sd, occ) {
      const b = c.bounds, z = sd.clone(), x = V3().crossVectors(up, z).normalize(), y = V3().crossVectors(z, x), lo = V3(1e9, 1e9, 1e9), hi = V3(-1e9, -1e9, -1e9), e = 18; let top = 0; for (let i = 0; i < c.h.length; i += 7) top = Math.max(top, c.h[i]);
      for (const X of [b.X0 + 4, b.X1 - 4]) for (const Y of [b.Y0 + 4, b.Y1 - 4]) for (const h of [-1, top + e]) { const p = V3(X, h, -Y), l = V3(p.dot(x), p.dot(y), p.dot(z)); lo.min(l); hi.max(l); }
      const mid = lo.clone().add(hi).multiplyScalar(.5), size = hi.clone().sub(lo), o = V3().addScaledVector(x, mid.x).addScaledVector(y, mid.y).addScaledVector(z, hi.z + 5); Object.assign(cam, { left: -size.x / 2, right: size.x / 2, top: size.y / 2, bottom: -size.y / 2, near: 0, far: size.z + 10 }); cam.updateProjectionMatrix(); cam.matrixAutoUpdate = false; cam.matrix.makeBasis(x, y, z).setPosition(o); cam.updateMatrixWorld(true);
      U.sunM.value.makeTranslation(.5, .5, .5).multiply(new T.Matrix4().makeScale(.5, .5, .5)).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); U.sunR.value.set(1 / size.x, 1 / size.y, 1 / (size.z + 10)); groundM.uniforms.sunV.value.setFromMatrix4(cam.matrixWorldInverse);
      lod(null, null, 1); hole.updateMatrixWorld(true); const swap = []; hole.traverse(m => { if (!m.isMesh && !m.isLine) return; swap.push([m, m.material, m.visible]); const d = m === land ? plainD : m.userData.dep; if (d) m.material = d; else m.visible = false; });
      U.sunT.value = null; const rt = gl.getRenderTarget(), sa = gl.shadowMap.enabled, par = hole.parent, sc = new T.Scene(); sc.add(hole); gl.shadowMap.enabled = false; gl.setRenderTarget(sunRT); gl.clear(); gl.render(sc, cam); for (const [m, a, v] of swap) { m.material = a; m.visible = v; }
      U.sunT.value = sunRT.depthTexture; const w = b.X1 - b.X0, h = b.Y1 - b.Y0, k = Math.min(5, 4096 / Math.max(w, h)); if (shRT) shRT.dispose(); shRT = new T.WebGLRenderTarget(w * k | 0, h * k | 0, { depthBuffer: false, generateMipmaps: false, magFilter: T.LinearFilter, minFilter: T.LinearFilter }); groundM.uniforms.occ.value = occ;
      const g = new T.Mesh(land.geometry, groundM); g.frustumCulled = false; const s2 = new T.Scene(); s2.add(g); gl.setRenderTarget(shRT); gl.setClearColor('#fff', 1); gl.clear(); gl.render(s2, cam); gl.setClearColor('#000', 1); gl.setRenderTarget(rt); gl.shadowMap.enabled = sa; par.add(hole); U.shade.value = shRT.texture; key = ''; occ.dispose();
      shRT.at = (X, Z) => { const px = new Uint8Array(9 * 4); gl.readRenderTargetPixels(shRT, Math.max(0, Math.round((X - b.X0) * k) - 1), Math.max(0, Math.round((-Z - b.Y0) * k) - 1), 3, 3, px); let s = 0; for (let i = 0; i < 9; i++) s += px[i * 4]; return s / 2295; };
    }
    return { loaded, place, lod, bake, dep, plainD, SUN, light: (x, z) => shRT ? shRT.at(x, z) : 1, detail: n => { cap = n; key = ''; } };
  }
  G.Nature = { create };
})(window);
