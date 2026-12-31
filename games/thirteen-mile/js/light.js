/* Light: soft shadows, path traced bounce light for the boat, normal maps made from the photos, and the final film pass
   (ambient occlusion, bloom, light shafts, river mist, color grade). */
(() => {
  const T = THREE, { clamp, lerp, damp } = BH, Lt = BH.light = { q: 2 };
  // ---- shadows that start crisp where things touch and soften with distance
  { const c = T.ShaderChunk.shadowmap_pars_fragment, a = c.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), b = c.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a);
    T.ShaderChunk.shadowmap_pars_fragment = c.slice(0, a) + `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
      float phi=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), bs=0., bn=0.;
      for(int i=0;i<10;i++){ float r=sqrt((float(i)+.5)/10.)*.0065, t=float(i)*2.399963+phi; float d=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+r*vec2(cos(t),sin(t)))); if(d<shadowCoord.z-r*.5){ bs+=d; bn+=1.; } }
      if(bn>.5){ float pen=clamp((shadowCoord.z-bs/bn)*.24,1.6/shadowMapSize.x,.0075); shadow=0.; for(int i=0;i<14;i++){ float r=sqrt((float(i)+.5)/14.)*pen, t=float(i)*2.399963+phi; shadow+=texture2DCompare(shadowMap,shadowCoord.xy+r*vec2(cos(t),sin(t)),shadowCoord.z-r*.5); } shadow/=14.; }
    ` + c.slice(b); }
  // ---- light probes: traced ahead of time with five bounces, stored for any sun direction
  const NX = 14, NY = 14, NZ = 32, LO = [-1.15, -.20, -2.60], HI = [1.15, 1.95, 2.70], n3 = NX * NY * NZ, pr = Lt.probe = { u: { uPA: { value: null }, uPB: { value: null }, uPW: { value: new T.Matrix4() }, uPR: { value: new T.Matrix3() }, uPS: { value: new T.Color() }, uPOn: { value: 0 } } };
  let M = null, B = null, tb = null, lastS = new T.Vector3(9, 9, 9);
  pr.load = async url => {
    const b = Uint8Array.from(atob((await (await fetch(url)).json()).d), c => c.charCodeAt(0)).buffer, mx = new Float32Array(b, 0, 20), v = new Int8Array(b, 80), A = new Float32Array(n3 * 4); M = new Float32Array(n3 * 16); B = new Uint16Array(n3 * 4);
    for (let k = 0; k < n3; k++) { for (let c = 0; c < 4; c++) A[k * 4 + c] = v[k * 20 + c] / 127 * mx[c]; for (let c = 0; c < 16; c++) M[k * 16 + c] = v[k * 20 + 4 + c] / 127 * mx[4 + c]; }
    const mk = d => { const t = new T.Data3DTexture(d, NX, NY, NZ); t.format = T.RGBAFormat; t.type = T.HalfFloatType; t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    pr.u.uPA.value = mk(Uint16Array.from(A, x => T.DataUtils.toHalfFloat(x))); pr.u.uPB.value = tb = mk(B);
  };
  const mi = new T.Matrix4(), s = new T.Vector3(), sc = new T.Matrix4();
  pr.update = (boat, sun, col) => { // turn the stored light to where the sun is now, seen from the boat
    if (!M) return; mi.copy(boat.matrixWorld).invert(); s.copy(sun).transformDirection(mi); pr.u.uPR.value.setFromMatrix4(mi);
    const S = [NX, NY, NZ], e = sc.identity().elements; for (let i = 0; i < 3; i++) { const k = (S[i] - 1) / S[i] / (HI[i] - LO[i]); e[i * 5] = k; e[12 + i] = -LO[i] * k + .5 / S[i]; } pr.u.uPW.value.multiplyMatrices(sc, mi); pr.u.uPS.value.copy(col); pr.u.uPOn.value = 1;
    if (s.distanceTo(lastS) < .02) return; lastS.copy(s); const b1 = s.x, b2 = s.y * 2 - 1, b3 = s.z, H = T.DataUtils.toHalfFloat; for (let k = 0, m = 0; k < n3; k++) for (let a = 0; a < 4; a++, m += 4) B[k * 4 + a] = H(M[m] + M[m + 1] * b1 + M[m + 2] * b2 + M[m + 3] * b3); tb.needsUpdate = true; };
  pr.glsl = `
precision highp sampler3D; uniform sampler3D uPA,uPB; uniform mat4 uPW; uniform mat3 uPR; uniform vec3 uPS; uniform float uPOn;
void probe(vec3 vp,vec3 n,inout vec3 irr,inout vec3 ibl,inout vec3 rad){ if(uPOn<.5) return; mat3 V=mat3(viewMatrix); vec3 w=cameraPosition-vp*V; vec3 u=(uPW*vec4(w,1.)).xyz; vec3 e=smoothstep(vec3(0.),vec3(.05),u)*smoothstep(vec3(0.),vec3(.05),1.-u); float k=e.x*e.y*e.z; if(k<=0.) return;
 vec3 b=uPR*(n*V); vec4 Y=vec4(.282095,.325735*b); float v=clamp(dot(texture(uPA,u),Y)/(.61+.39*b.y),.34,1.15); v=mix(1.,v,k); irr*=v; ibl*=v; rad*=mix(1.,v,.8); irr+=uPS*(3.14159*max(dot(texture(uPB,u),Y),0.)*k); }`;
  pr.patch = s => { Object.assign(s.uniforms, pr.u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + pr.glsl).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n probe(vViewPosition,geometryNormal,irradiance,iblIrradiance,radiance);'); };
  pr.wrap = m => { const f = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = function (s, r) { f.call(m, s, r); pr.patch(s); }; m.customProgramCacheKey = () => 'P' + (k ? k.call(m) : ''); return m; };
  // ---- full screen passes
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null); quad.frustumCulled = false; const qs = new T.Scene(); qs.add(quad);
  const mat = (u, f, o) => new T.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: 'varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v;\n' + f, depthTest: false, depthWrite: false, toneMapped: false }, o));
  const run = (rd, m, t) => { quad.material = m; rd.setRenderTarget(t); rd.render(qs, cam); };
  // a real normal map, read from the light and dark of a photo
  const nCache = new Map(); Lt.normals = (rd, tex, w, h, k, alpha) => { const t = nCache.get(tex) || new T.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false }); nCache.set(tex, t); t.texture.wrapS = t.texture.wrapT = tex.wrapS; t.texture.anisotropy = 4;
    const m = mat({ t: { value: tex }, p: { value: new T.Vector2(1 / w, 1 / h) } }, `uniform sampler2D t; uniform vec2 p; float H(vec2 u){ ${alpha ? 'return textureLod(t,u,5.).a*3.2+textureLod(t,u,3.).a*1.2+dot(textureLod(t,u,1.).rgb,vec3(.5));' : 'float a=0.; for(int i=0;i<4;i++) a+=pow(dot(textureLod(t,u,float(i)).rgb,vec3(.3,.6,.1)),.45)*(.5+.35*float(i)); return a;'} }
      void main(){ vec2 g=vec2(H(v+vec2(p.x,0.))-H(v-vec2(p.x,0.)),H(v+vec2(0.,p.y))-H(v-vec2(0.,p.y)))*${k.toFixed(2)}; vec3 n=normalize(vec3(-g,1.)); gl_FragColor=vec4(n*.5+.5,1.); }`); run(rd, m, t); rd.setRenderTarget(null); m.dispose(); return t.texture; };
  // ---- the film pass
  const hf = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, RT = (w, h, o) => new T.WebGLRenderTarget(w, h, o || hf), V2 = (x = 1, y = 1) => new T.Vector2(x, y);
  Lt.Post = class {
    constructor(rd, W) {
      this.rd = rd; this.W = W; const U = W.U, d = this.d = { tC: { value: null }, tD: { value: null }, tA: { value: null }, tB: { value: null }, tS: { value: null }, px: { value: V2() }, res: { value: V2() }, iP: { value: new T.Matrix4() }, iV: { value: new T.Matrix4() }, P: { value: new T.Matrix4() }, cp: { value: new T.Vector3() }, sun2: { value: new T.Vector3() }, uAO: { value: 1 }, uSh: { value: 0 }, uMist: { value: 0 }, uBl: { value: 1 }, uExp: { value: 1 }, uSat: { value: 1 }, uCon: { value: 1 }, uLift: { value: new T.Color(0, 0, 0) }, uGain: { value: new T.Color(1, 1, 1) }, uTime: U.uTime, uSun: U.uSun, uSunCol: U.uSunCol, uHaze: U.uHaze, uLow: U.uLow };
      const POS = 'uniform sampler2D tD; uniform mat4 iP; vec3 vpos(vec2 u,float z){ vec4 q=iP*vec4(vec3(u,z)*2.-1.,1.); return q.xyz/q.w; }';
      this.mAO = mat(d, `${POS} uniform mat4 P; uniform vec2 px; vec2 sn(vec2 u){ return (floor(u/px)+.5)*px; }
        void main(){ vec2 v=sn(v+px*.25); float z=textureLod(tD,v,0.).x; if(z>=1.){ gl_FragColor=vec4(1.,1.,0.,1.); return; } vec3 p=vpos(v,z); float far=-p.z; if(far>38.){ gl_FragColor=vec4(1.,far,0.,1.); return; }
          vec2 e=px; vec3 l=vpos(v-vec2(e.x,0.),textureLod(tD,v-vec2(e.x,0.),0.).x), r=vpos(v+vec2(e.x,0.),textureLod(tD,v+vec2(e.x,0.),0.).x), b=vpos(v-vec2(0.,e.y),textureLod(tD,v-vec2(0.,e.y),0.).x), t=vpos(v+vec2(0.,e.y),textureLod(tD,v+vec2(0.,e.y),0.).x);
          vec3 dx=abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p, dy=abs(b.z-p.z)<abs(t.z-p.z)?p-b:t-p; vec3 n=normalize(cross(dx,dy)); float phi=6.2831853*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))), o=0.; float R=.34+far*.02;
          for(int i=0;i<10;i++){ float a=float(i)*2.399963+phi, q=(float(i)+.5)/10.; vec2 u=sn(v+vec2(cos(a),sin(a))*q*R*vec2(P[0][0],P[1][1])*.5/far); vec3 s=vpos(u,textureLod(tD,u,0.).x)-p; float dd=dot(s,s), nd=dot(s,n)-.012-far*.0016; o+=max(nd,0.)/(dd+.012)*smoothstep(R*R*1.7,R*R*.3,dd)*(.25+q); }
          float ao=pow(clamp(1.-o*R*.40,0.,1.),1.35); gl_FragColor=vec4(mix(ao,1.,smoothstep(24.,38.,far)),far,0.,1.); }`);
      this.mBl = mat(Object.assign({ dir: { value: V2() }, tI: { value: null } }, d), `uniform sampler2D tI; uniform vec2 dir; void main(){ vec2 c=texture2D(tI,v).xy; float s=c.x*.28, w=.28; for(int i=1;i<4;i++) for(int k=-1;k<=1;k+=2){ vec2 q=texture2D(tI,v+dir*float(i*k)*1.35).xy; float a=exp(-abs(q.y-c.y)*(9./(1.+c.y*.35)))*(.24-.05*float(i)); s+=q.x*a; w+=a; } gl_FragColor=vec4(s/w,c.y,0.,1.); }`);
      this.mBr = mat(Object.assign({ tI: { value: null }, p: { value: V2() } }, d), `uniform sampler2D tI; uniform vec2 p; vec3 g(vec2 o){ vec3 c=min(texture2D(tI,v+o*p).rgb,vec3(24.)); return c/(1.+max(c.r,max(c.g,c.b))*.25); } void main(){ vec3 c=(g(vec2(-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.)))*.25; float l=max(c.r,max(c.g,c.b)); c/=max(1.-l*.25,.05); l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(max(c*smoothstep(.72,1.5,l),0.),1.); }`);
      this.mDn = mat({ tI: { value: null }, p: { value: V2() } }, 'uniform sampler2D tI; uniform vec2 p; void main(){ gl_FragColor=vec4((texture2D(tI,v).rgb*4.+texture2D(tI,v+p).rgb+texture2D(tI,v-p).rgb+texture2D(tI,v+vec2(p.x,-p.y)).rgb+texture2D(tI,v+vec2(-p.x,p.y)).rgb)/8.,1.); }');
      this.mUp = mat({ tI: { value: null }, p: { value: V2() }, k: { value: .8 } }, 'uniform sampler2D tI; uniform vec2 p; uniform float k; void main(){ vec3 c=(texture2D(tI,v+vec2(p.x,0.)).rgb+texture2D(tI,v-vec2(p.x,0.)).rgb+texture2D(tI,v+vec2(0.,p.y)).rgb+texture2D(tI,v-vec2(0.,p.y)).rgb)/6.+(texture2D(tI,v+p*.7).rgb+texture2D(tI,v-p*.7).rgb)/6.; gl_FragColor=vec4(c*k,1.); }', { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true });
      // light shafts: how much open sky lies between here and the sun
      this.mM = mat(d, 'uniform sampler2D tD,tC; void main(){ float z=textureLod(tD,v,0.).x; vec3 c=min(textureLod(tC,v,0.).rgb,vec3(3.)); gl_FragColor=vec4(vec3(step(1.,z)*(.35+.65*clamp(dot(c,vec3(.33)),0.,1.6))),1.); }');
      this.mS = mat(Object.assign({ tI: { value: null }, st: { value: 1 } }, d), 'uniform sampler2D tI; uniform vec3 sun2; uniform float st; void main(){ vec2 e=(sun2.xy-v)*st; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), s=0., w=0.; for(int i=0;i<10;i++){ float k=(float(i)+j)/10.; vec2 u=v+e*k; float a=(1.-k*.55); vec2 q=smoothstep(vec2(-.04),vec2(.02),u)*smoothstep(vec2(-.04),vec2(.02),1.-u); s+=mix(.42,texture2D(tI,clamp(u,.002,.998)).r,q.x*q.y)*a; w+=a; } gl_FragColor=vec4(vec3(s/w),1.); }');
      // everything together, then the print
      const F = `uniform sampler2D tC,tD,tA,tB,tS,uRipT; uniform vec2 px,res; uniform mat4 iP,iV; uniform vec3 cp,sun2,uSun,uSunCol,uHaze,uLift,uGain; uniform float uAO,uSh,uMist,uBl,uExp,uSat,uCon,uTime,uLow;
        vec3 film(vec3 c){ float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.10*uSat); c=max(c,0.); c=c*(.80+.42*smoothstep(0.,.42,l)); c*=mix(vec3(1.),uGain,smoothstep(.12,.8,l)); c+=uLift*(1.-smoothstep(0.,.35,l))*c.g; c=max(mix(vec3(.18),c,uCon),c*.55); vec3 k=vec3(.62); vec3 h=k+(1.-k)*(1.-exp(-(c-k)/(1.-k)*.86)); c=mix(c,h,step(k,c)); return c; }
        void main(){ vec3 c=texture2D(tC,v).rgb; if(!(c.r>=0.)) c=vec3(0.);
          #if Q>0
          float z=textureLod(tD,v,0.).x; vec4 q=iP*vec4(vec3(v,z)*2.-1.,1.); vec3 p=q.xyz/q.w; float dist=length(p); vec3 r=mat3(iV)*(p/dist); if(z>=1.) dist=5000.; float tw=r.y<-.0005?-cp.y/r.y:1e6; bool wet=tw<dist; dist=min(dist,tw);
          #if Q>1
          float ao=1.; { vec2 s=1./vec2(textureSize(tA,0)); float w=0.,a=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1))-.5; vec2 t=texture2D(tA,v+o*s).xy; float b=1./(.02+abs(t.y+p.z)); a+=t.x*b; w+=b; } ao=a/w; } if(!wet&&z<1.){ ao=mix(1.,ao,uAO); vec3 cc=clamp(c*.6,0.,.7); c*=mix(vec3(ao),max(vec3(ao),((ao*(2.04*cc-.33)+(-4.79*cc+.64))*ao+(2.75*cc+.69))*ao),.75); }
          #endif
          // mist lies on the water and catches the sun
          float sd=max(dot(r,uSun),0.), fh=.55; float a0=exp(-max(cp.y,0.)/fh), od; { float ry=abs(r.y)<1e-3?1e-3*(r.y<0.?-1.:1.):r.y; float e=min(dist,420.); od=a0*fh/ry*(1.-exp(-clamp(ry*e/fh,-30.,30.))); } vec3 wp=cp+r*min(dist,60.); float nz=texture2D(uRipT,(wp.xz+vec2(uTime*.35,uTime*.2))/61.).b+texture2D(uRipT,(wp.xz-vec2(uTime*.2,-uTime*.1))/23.+.3).b*.5; od*=uMist*.045*(.25+1.5*smoothstep(.45,1.0,nz)); float shaft=1.;
          #if Q>1
          shaft=texture2D(tS,v).r;
          #endif
          float ph=.42+1.5*pow(sd,5.)+3.*pow(sd,28.); c=mix(c,(uHaze*.62+uSunCol*ph*.30*mix(1.,shaft*1.5,.8)),1.-exp(-od));
          #if Q>1
          c+=uSunCol*uSh*pow(sd,3.)*max(shaft-.10,0.)*(1.-.7*float(wet))*(.35+.65*smoothstep(4.,90.,dist));
          #endif
          c+=texture2D(tB,v).rgb*uBl;
          #endif
          c*=uExp; vec2 e=(v-.5)*vec2(min(1.,res.x/res.y*1.35),1.); c*=1.-dot(e,e)*.42; c=film(c); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
          float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*(.012+.016*(1.-dot(c,vec3(.33)))); gl_FragColor=vec4(c,1.); }`;
      this.mF = [0, 1, 2].map(q => mat(Object.assign({ uRipT: U.uRip }, d), `#define Q ${q}\n` + F));
    }
    size(w, h) { // w,h in real pixels
      const q = Lt.q; if (this.w === w && this.h === h && this.q === q) return; this.dispose(); this.w = w; this.h = h; this.q = q; const o = { type: T.HalfFloatType, samples: 4, minFilter: T.LinearFilter, magFilter: T.LinearFilter }; this.rt = RT(w, h, o); if (q) { this.rt.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = T.NearestFilter; }
      const f = (k, n) => RT(Math.max(8, w / k | 0), Math.max(8, h / k | 0), n); this.b = []; if (q) for (let i = 0; i < 5; i++) this.b.push(f(4 << i)); if (q > 1) { this.a = [f(2), f(2)]; this.s = [f(4), f(4)]; }
    }
    dispose() { for (const t of [this.rt, ...(this.b || []), ...(this.a || []), ...(this.s || [])]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } this.a = this.s = this.b = this.rt = null; }
    render(scene, c) {
      const rd = this.rd, d = this.d, W = this.W, D = W.day, q = Lt.q; rd.setRenderTarget(this.rt); rd.clear(); rd.render(scene, c); d.tC.value = this.rt.texture; d.tD.value = this.rt.depthTexture; d.px.value.set(1 / this.w, 1 / this.h); d.res.value.set(this.w, this.h); d.iP.value.copy(c.projectionMatrixInverse); d.P.value.copy(c.projectionMatrix); d.iV.value.copy(c.matrixWorld); d.cp.value.setFromMatrixPosition(c.matrixWorld);
      d.uExp.value = D.exp; d.uSat.value = D.sat; d.uCon.value = D.con; d.uLift.value.copy(D.lift); d.uGain.value.copy(D.gain); d.uMist.value = D.mist; d.uBl.value = .10 + .05 * D.shaft; const au = rd.autoClear; rd.autoClear = false;
      if (q) {
        const s = d.sun2.value.copy(W.U.uSun.value).multiplyScalar(1000).add(d.cp.value).applyMatrix4(c.matrixWorldInverse), front = s.z < 0; s.applyMatrix4(c.projectionMatrix); s.set(s.x * .5 + .5, s.y * .5 + .5, front ? 1 : 0); const off = Math.max(0, Math.abs(s.x - .5) - .5, Math.abs(s.y - .5) - .5); d.uSh.value = front ? .72 * D.shaft * clamp(1 - off / .9, 0, 1) : 0;
        if (q > 1) { run(rd, this.mAO, this.a[0]); const m = this.mBl.uniforms; m.tI.value = this.a[0].texture; m.dir.value.set(1 / this.a[0].width, 0); run(rd, this.mBl, this.a[1]); m.tI.value = this.a[1].texture; m.dir.value.set(0, 1 / this.a[0].height); run(rd, this.mBl, this.a[0]); d.tA.value = this.a[0].texture;
          run(rd, this.mM, this.s[0]); const n = this.mS.uniforms; if (front) { n.tI.value = this.s[0].texture; n.st.value = .9; run(rd, this.mS, this.s[1]); n.tI.value = this.s[1].texture; n.st.value = .09; run(rd, this.mS, this.s[0]); } d.tS.value = this.s[0].texture; }
        const b = this.b, u = (m, t, k = 1) => { m.uniforms.tI.value = t.texture; m.uniforms.p.value.set(k / t.width, k / t.height); }; u(this.mBr, this.rt); run(rd, this.mBr, b[0]); for (let i = 1; i < 5; i++) { u(this.mDn, b[i - 1]); run(rd, this.mDn, b[i]); } for (let i = 3; i >= 0; i--) { u(this.mUp, b[i + 1], 1.2); run(rd, this.mUp, b[i]); } d.tB.value = b[0].texture;
      }
      run(rd, this.mF[q], null); rd.autoClear = au;
    }
  };
})();
