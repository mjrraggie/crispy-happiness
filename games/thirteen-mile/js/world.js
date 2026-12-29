/* Sky, light, water and banks. The gravel, weed bed, grass, clouds and cottonwoods are all lifted from photos of the river. */
(() => {
  const T = THREE, { clamp, lerp, ss, noise, fbm, rng, river: R } = BH, C = h => new T.Color(h), V3 = (x, y, z) => new T.Vector3(x, y, z);
  // photos should come through close to how they were shot: straight up to the highlights, then a soft shoulder
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 c ) { c *= toneMappingExposure; float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.14); c=max(c,0.); c=c*(.80+.42*smoothstep(0.,.42,l)); vec3 k=vec3(.70); vec3 h=k+(1.-k)*(1.-exp(-(c-k)/(1.-k))); return mix(c,h,step(k,c)); }`);
  // ---- light through the day
  const DAY = [
    { t: 0, az: 118, el: 30, sun: '#ffe9c8', si: 2.7, zen: '#1f5fb8', hor: '#a9c9e8', lit: '#fff8ec', dark: '#a9b7ca', cov: .85, amb: '#a9c4e6', gnd: '#877b5c', ai: .95, haze: '#b3c8da', bill: '#fff4e2', bi: .98, water: '#0a222c' },
    { t: .25, az: 160, el: 50, sun: '#fff5e4', si: 3.0, zen: '#1b58b2', hor: '#a3c6ea', lit: '#ffffff', dark: '#aebccf', cov: 1, amb: '#adc8ea', gnd: '#8c805f', ai: 1, haze: '#b5cadf', bill: '#ffffff', bi: 1.05, water: '#0a2430' },
    { t: .5, az: 215, el: 46, sun: '#fff1da', si: 3.0, zen: '#1d5ab0', hor: '#a8c8e6', lit: '#fffdf6', dark: '#a5b3c8', cov: 1, amb: '#abc5e6', gnd: '#8c7d5a', ai: 1, haze: '#b6c8d8', bill: '#fffaf0', bi: 1.04, water: '#0a232d' },
    { t: .75, az: 268, el: 17, sun: '#ffcf8f', si: 2.7, zen: '#3a6cab', hor: '#ead6b4', lit: '#fff0d2', dark: '#9d9db4', cov: 1, amb: '#a3b4d0', gnd: '#8d7448', ai: .82, haze: '#d6c5a6', bill: '#ffdfae', bi: .98, water: '#0d2a2e' },
    { t: 1, az: 292, el: 4.5, sun: '#ff9a52', si: 1.7, zen: '#39598f', hor: '#ffb26b', lit: '#ffb978', dark: '#75658a', cov: 1.1, amb: '#8c8fb4', gnd: '#6c5244', ai: .62, haze: '#d99b72', bill: '#d99f78', bi: .60, water: '#0c1f28' }];
  const U = { // shared by every shader below
    uTime: { value: 0 }, uSun: { value: V3(0, 1, 0) }, uSunCol: { value: C('#fff') }, uZen: { value: C('#fff') }, uHor: { value: C('#fff') }, uLit: { value: C('#fff') }, uDark: { value: C('#fff') }, uCov: { value: 1 }, uHaze: { value: C('#fff') }, uBill: { value: C('#fff') }, uClouds: { value: null }, uCRot: { value: 0 }, uLow: { value: 0 }, uAmb: { value: C('#fff') },
    uMap: { value: null }, uBed: { value: null }, uGravel: { value: null }, uGrass: { value: null }, uRip: { value: null }, uRefl: { value: null }, uReflM: { value: new T.Matrix4() }, uDeep: { value: C('#fff') }, uPol: { value: 0 }, uBoat: { value: new T.Vector4() }, uBoatYaw: { value: 0 }, uRings: { value: Array.from({ length: 12 }, () => new T.Vector4(0, 0, -99, 0)) }, uWind: { value: 1 }
  };
  const SKY = `
  uniform vec3 uSun,uSunCol,uZen,uHor,uLit,uDark,uHaze; uniform float uCov,uCRot,uLow; uniform sampler2D uClouds;
  vec3 skyCol(vec3 d,float lod,float sharp){ float y=max(d.y,0.); float sd=max(dot(d,uSun),0.);
    vec3 c=mix(uHor,uZen,1.-pow(1.-y,2.6+1.6*uLow)); c=mix(c,uHor*1.04,exp(-y*(11.-4.*uLow)));
    vec3 g=normalize(vec3(uSun.x,0.,uSun.z)); float az=max(dot(normalize(vec3(d.x,.0001,d.z)),g),0.); c+=uSunCol*uLow*(.42*pow(az,5.)*exp(-y*5.5)+.18*pow(az,2.)*exp(-y*3.));
    vec2 uv=vec2(atan(d.x,d.z)*.15915494+uCRot,asin(clamp(d.y,0.,1.))/1.0821); vec3 m=textureLod(uClouds,uv,lod).rgb; float a=smoothstep(.03,.92,m.r*uCov)*step(uv.y,1.)*smoothstep(1.,.8,uv.y); float sh=smoothstep(.25,.95,m.g);
    vec3 cl=mix(uDark,uLit*(1.03+.1*(1.-uLow)),sh); cl+=uSunCol*pow(sd,6.)*(.25+.5*uLow)*(.4+sh); cl=mix(cl,uHor,exp(-y*9.)*.55);
    c=mix(c,cl,a*.94); c+=uSunCol*(pow(sd,40.)*.18+pow(sd,350.)*.6)*(1.-.6*a); c+=uSunCol*sharp*smoothstep(.99985,.99993,sd)*14.; return c; }`;
  const HAZE = `vec3 haze(vec3 c,vec3 w,float k){ vec3 v=w-cameraPosition; float d=length(v); vec3 n=v/d; float s=pow(max(dot(n,uSun),0.),4.); vec3 h=mix(uHaze,uHaze*.7+uSunCol*.45,s*(.35+.5*uLow)); return mix(c,h,(1.-exp(-d*k))); }`;
  const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
  // ---- light under the surface, shared with the fish
  BH.under = { uDeep: U.uDeep, uPol: U.uPol, uUSun: U.uSunCol };
  BH.underGLSL = `
uniform vec3 uDeep,uUSun; uniform float uPol; vec4 underwater(vec4 c,vec3 w){ vec3 v=normalize(cameraPosition-w); float dep=max(-w.y,0.); float path=dep*(1.+1./max(v.y+.35,.45)); vec3 ab=exp(-path*vec3(.62,.27,.25)*(1.-.45*uPol)); float f=pow(1.-max(v.y,0.),4.); vec3 o=mix(uDeep*1.3,c.rgb*(.72+.55*uPol),ab); float a=(1.-f*(1.-.8*uPol))*mix(.55,.96,uPol)*smoothstep(-.02,.05,dep); return vec4(o,a*c.a); }
`;
  const W = BH.world = { U, group: new T.Group(), day: {}, rings: 0 };
  W.ring = (x, z, amp = 1) => { U.uRings.value[W.rings++ % 12].set(x, z, U.uTime.value, amp); };

  // ---------------------------------------------------------------- water
  const WATER_F = `
  precision highp float; varying vec3 vW; varying vec2 vSD; varying vec2 vTan; uniform float uTime,uPol,uBoatYaw,uWind; uniform sampler2D uMap,uBed,uGravel,uRip,uRefl; uniform mat4 uReflM; uniform vec3 uDeep,uAmb; uniform vec4 uBoat,uRings[12];
  ${SKY}${HAZE}
  vec4 rmap(vec2 sd){ vec4 m=texture2D(uMap,vec2(sd.x/${R.LEN}.,sd.y/${R.HALF * 2}.+.5)); m.x=m.x*3.6-.6; m.z*=1.7; return m; }
  vec3 rip(vec2 p,float lod){ vec3 t=texture2D(uRip,p,lod).rgb; return vec3((t.rg-.5)*7.,(t.b-.5)*6.); }
  void main(){
    vec3 toC=cameraPosition-vW; float dist=length(toC); vec3 V=toC/dist; vec4 M=rmap(vSD); float dep=M.x; if(dep<-.03) discard;
    vec2 tn=normalize(vTan), nr=vec2(tn.y,-tn.x);           // downstream, and toward the left bank
    float sp=M.z, rf=M.w; vec2 q=vec2(vSD.y,vSD.x);
    float ph=uTime*.22, a=fract(ph), b=fract(ph+.5), w=abs(1.-2.*a); vec2 fa=vec2(0.,-sp*(a-.5)/.22), fb=vec2(0.,-sp*(b-.5)/.22)+vec2(3.1,1.7);
    vec3 r1=mix(rip((q+fa)/8.3,0.),rip((q+fb)/8.3+.31,0.),w), r2=mix(rip((q.yx+fa.yx)/2.7+.17,0.),rip((q.yx+fb.yx)/2.7+.63,0.),w).yxz;
    vec3 r3=rip(q/31.+vec2(uTime*.012,-uTime*.018),0.), r4=rip((q*mat2(.8,.6,-.6,.8)+vec2(uTime*.35,uTime*.2))/1.15,0.);
    float gust=.75+.5*r3.z*.4; float amp=uWind*(.055+.10*rf+.035*smoothstep(.4,1.4,sp))*clamp(gust,.45,1.4)*smoothstep(-.02,.35,dep);
    vec2 sl=(r1.xy*.9+r2.xy*(.45+.35*exp(-dist*.04))+r4.xy*(.42+.4*rf)*exp(-dist*.035)+r3.xy*.45)*amp;
    vec2 swp=nr*sl.x+tn*sl.y;                                 // slope in world xz
    for(int i=0;i<12;i++){ vec4 g=uRings[i]; float t=uTime-g.z; if(t<0.||t>5.) continue; vec2 e=vW.xz-g.xy; float d=length(e), c=.42*t+.05; float x=(d-c); float env=exp(-x*x*22./(1.+t*1.4))*exp(-t*.85)*g.w; swp+=e/max(d,.03)*sin(x*26.)*env*.55; }
    vec2 bl=vW.xz-uBoat.xy; float cb=cos(uBoatYaw), sb=sin(uBoatYaw); vec2 lb=vec2(bl.x*cb-bl.y*sb,bl.x*sb+bl.y*cb); // boat space: x across, y toward the bow
    { float bt=(lb.y+2.42)/4.92, bf=-.135+.26*pow(abs(bt-.46)/.54,2.3); if(uBoat.w>.5&&bt>.02&&bt<.98&&bf<.0){ float a1=smoothstep(-.1,.45,bt), by=.50+.30*pow(abs(bt-.42)/.58,2.)*(bt>.42?1.45:1.6), bv=-bf/(by-bf); bv+=.10*sin(bv*3.1416); float bw=bt<.45?mix(mix(.40,.66,a1),mix(.60,.985,a1),bv):mix(.66*pow(max(0.,1.-pow((bt-.45)/.53,2.2)),.8),.985*pow(max(0.,1.-pow((bt-.45)/.55,2.35)),.72),bv); if(abs(lb.x)<bw) discard; } }
    float hull=length(max(abs(lb)-vec2(.62,1.8),0.))-.32; float wk=exp(-max(hull,0.)*2.2); swp+=nr*sin(hull*17.-uTime*5.)*.05*wk*uBoat.z;
    vec3 N=normalize(vec3(-swp.x,1.,-swp.y));
    float sig=clamp(amp*1.5+dist*.0016,.02,.34); float ndv=max(dot(N,V),.015); float F=.02+.98*pow(1.-ndv,5.*exp(-2.2*sig))/(1.+14.*pow(sig,1.5)); F=clamp(F,0.,1.);
    // sky, clouds and the far bank, mirrored
    vec3 Rf=reflect(-V,N); Rf.y=abs(Rf.y)+sig*.32*exp(-Rf.y*6.); Rf=normalize(Rf); vec3 sky=skyCol(Rf,1.5+3.5*smoothstep(5.,90.,dist),0.);
    vec4 rp=uReflM*vec4(vW.x,0.,vW.z,1.); vec2 ruv=rp.xy/rp.w; vec2 s3=(r1.xy*.9+r3.xy*.45+r2.xy*.42*exp(-dist*.05))*amp; s3=nr*s3.x+tn*s3.y+(swp-nr*sl.x-tn*sl.y); ruv+=vec2(dot(s3,vec2(V.z,-V.x)),-dot(s3,V.xz)*1.5-.004)*vec2(.55,.85)*(.35+.65*smoothstep(1.,14.,dist)); vec4 rt=texture2D(uRefl,clamp(ruv,.002,.998)); vec3 refl=mix(sky,rt.rgb/max(rt.a,.001),clamp(rt.a,0.,1.)*.96);
    // the bed, bent by the surface
    vec3 I=refract(-V,normalize(vec3(-swp.x*.55,1.,-swp.y*.55)),.752); vec2 off=I.xz/max(-I.y,.35); vec2 o2=vec2(dot(off,tn),dot(off,nr)); float dd=max(dep,.0); vec4 M2=rmap(vSD+o2*dd); dd=max(M2.x,.0); M2=rmap(vSD+o2*dd); dd=max(mix(dd,M2.x,.5),.0); vec2 bw=vW.xz+off*dd;
    vec2 bs=vSD+o2*dd; vec3 bed=texture2D(uBed,bw/2.3).rgb; vec3 bed2=texture2D(uBed,bw*mat2(.8,.6,-.6,.8)/5.1).rgb; bed=mix(bed,bed2,.42)*(.75+.5*texture2D(uBed,bw/19.).g/.35*.55); vec3 gv=texture2D(uGravel,bw/2.3).rgb; bed=mix(bed,gv*vec3(.80,.74,.58),smoothstep(.45,.05,dd)*.6);
    float sway=sin(bs.x*1.7+uTime*1.3+bs.y*2.)*.18; float st=rip(vec2((bs.y+sway*.35)/1.25,bs.x/7.5),0.).z; float st2=rip(vec2((bs.y+sway*.2)/3.1+.4,bs.x/9.3),0.).z; vec3 wd=mix(vec3(.050,.068,.018),vec3(.30,.29,.085),smoothstep(-1.4,2.6,st+st2*.9))*(.6+.9*texture2D(uBed,bw/3.7).g/.35*.5); float wm=smoothstep(.22,.62,M2.y+st*.10+st2*.10); bed=mix(bed,wd,wm*.93);
    float ca=1.-abs(rip((bs.yx+vec2(uTime*.09,-uTime*.12))/1.5,0.).z*.55+rip((bs.xy-vec2(uTime*.11,uTime*.06))/1.9+.4,0.).z*.55); ca=pow(clamp(ca,0.,1.),5.); float sunup=smoothstep(.03,.5,uSun.y); vec3 light=uAmb*.36+uSunCol*(.62+1.0*ca*exp(-dd*.55)*smoothstep(.03,.25,dd))*sunup*.8+uSunCol*.08;
    // the boat's shadow on the bed
    vec2 bh=bl+off*dd-uSun.xz/max(uSun.y,.18)*(-dd*.75-.35); vec2 ls=vec2(bh.x*cb-bh.y*sb,bh.x*sb+bh.y*cb); float shd=smoothstep(.25+.5*dd,-.25,length(max(abs(ls)-vec2(.55,1.7),0.))-.42)*uBoat.w; light*=1.-.68*shd*sunup;
    float path=dd*(1.+1./max(-I.y,.4)); vec3 ab=exp(-path*vec3(.64,.265,.25)*(1.-.62*uPol)); bed=mix(bed,bed*bed*2.6+bed*.25,uPol*.6); vec3 scat=uDeep*(.55+.45*sunup)*(1.-.35*shd); vec3 body=mix(scat,bed*light,ab);
    body*=1.-.5*exp(-max(hull,0.)*5.)*uBoat.w;
    F*=1.-.88*uPol; vec3 col=mix(body,refl,F);
    // sun on the ripples
    vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.); float gl=pow(nh,mix(1500.,240.,clamp(sig*3.,0.,1.)))*(.8+5.*exp(-dist*.05)); vec3 r5=rip((q+vec2(0.,-sp*uTime))/.61,0.); float spark=smoothstep(1.35,2.4,r5.z+r2.z*.35)*pow(nh,60.); col+=uSunCol*(gl*1.4+spark*2.2)*(1.-.9*uPol)*smoothstep(0.,.06,uSun.y+.03)*(1.-.75*wk*uBoat.w);
    // broken water
    vec3 r6=mix(rip((q*vec2(1.,.35)+fa*.35)/1.9+.2,0.),rip((q*vec2(1.,.35)+fb*.35)/1.9+.77,0.),w); float fm=smoothstep(2.2,5.,r1.z*.9+r6.z*1.2+r4.z*.9+r5.z*1.1+rf*1.3)*rf; float edge=smoothstep(.10,.0,dep)*smoothstep(.2,1.2,r2.z+r1.z*.5)*.25; col=mix(col,vec3(.86,.9,.92)*(uAmb*.45+uSunCol*.62*sunup+.08),clamp(fm*.85+edge*.4,0.,.7));
    col=haze(col,vW,.0003); gl_FragColor=vec4(col,smoothstep(-.012,.055,dep)); ${OUT} }`;
  const WATER_V = `attribute vec2 aSD,aTan; varying vec3 vW; varying vec2 vSD,vTan; void main(){ vSD=aSD; vTan=aTan; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
  function waterMesh() {
    const g = new T.Group(), ds = 3, nx = 14, CH = 130, m = new T.ShaderMaterial({ uniforms: U, vertexShader: WATER_V, fragmentShader: WATER_F, transparent: true, depthWrite: false });
    for (let c = 0; c * CH < R.LEN; c++) { const s0 = c * CH, s1 = Math.min(R.LEN, s0 + CH), n = Math.round((s1 - s0) / ds), P = [], S = [], Q = [], I = []; for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n), h = R.heading(s); for (let j = 0; j <= nx; j++) { const d = lerp(-34, 34, j / nx), p = R.pos(s, d); P.push(p.x, 0, p.z); S.push(s, d); Q.push(Math.sin(h), Math.cos(h)); } } const w = nx + 1; for (let i = 0; i < n; i++) for (let j = 0; j < nx; j++) { const k = i * w + j; I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
      const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.setAttribute('aSD', new T.Float32BufferAttribute(S, 2)); b.setAttribute('aTan', new T.Float32BufferAttribute(Q, 2)); b.setIndex(I); const o = new T.Mesh(b, m); o.renderOrder = 2; g.add(o); } return g;
  }
  // ---------------------------------------------------------------- land
  const CLIFFS = [{ s0: 372, s1: 640, side: 0, col: ['#a8583a', '#c98a63', '#8d4630', '#d2a583'], h: 44, gap: 16 }, { s0: 672, s1: 935, side: 0, col: ['#a7a190', '#c5bfa9', '#8c8878', '#b9a98a'], h: 36, gap: 13 }, { s0: -60, s1: 190, side: 0, col: ['#dcb18c', '#ecd4b4', '#cba07c', '#e8dcbd'], h: 62, gap: 60 }];
  CLIFFS.forEach(c => { let a = 0; for (let s = Math.max(0, c.s0); s < c.s1; s += 10) a += R.thal(s); c.side = Math.sign(a) || 1; });
  const land = (s, d) => { const h = R.half(s), x = Math.abs(d) - h, raw = -R.depth(s, d); if (x < 0) return raw; const top = 1.05 + .5 * noise(s * .02, d > 0 ? 3 : 8) + x * .014 + 1.2 * ss(18, 60, x) * (fbm(s * .02, d * .02, 3) + .4); return top * (1 - Math.exp(-raw / top * 1.25)) + (x > 1 ? .08 * noise(s * .5, d * .5) : 0); };
  W.land = land;
  const LAND = m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'attribute vec3 aMix; varying vec3 vMix; varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMix=aMix; vWp=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = `varying vec3 vMix; varying vec3 vWp; uniform sampler2D uGravel,uGrass,uBed;uniform float uTime; uniform vec3 uSun,uSunCol,uHaze; uniform float uLow;\n${HAZE}\n` + s.fragmentShader.replace('#include <map_fragment>', `{ vec2 p=vWp.xz; float far=smoothstep(12.,70.,length(cameraPosition-vWp)); vec3 gv=texture2D(uGravel,p/2.3).rgb; gv=mix(gv,texture2D(uGravel,p.yx/7.1).rgb,.35+.4*far); vec3 gs=mix(texture2D(uGrass,p/3.1).rgb,texture2D(uGrass,p.yx/11.3).rgb,.3+.5*far); float mac=texture2D(uGrass,p/71.).g; gs*=vec3(1.22,1.12,.92)*(.72+mac*.95); gs=mix(gs,gs*vec3(.80,1.05,.62),smoothstep(.28,.5,texture2D(uBed,p/47.).g)*.65);
        vec3 er=texture2D(uGravel,vec2(p.x+p.y,vWp.y*2.4)/2.4).rgb*vec3(.62,.50,.36); float n=texture2D(uGrass,p/1.7).r-.35; vec3 c=mix(gv,gs,smoothstep(.35,.65,vMix.x+n*.7)); c=mix(c,er,smoothstep(.3,.7,vMix.y+n*.4)); float wet=smoothstep(.16,.02,vWp.y+n*.05); c*=mix(1.,.46,wet); c=mix(c,c*c*1.5+c*.35,.35); diffuseColor.rgb=c*1.12; }`)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=haze(gl_FragColor.rgb,vWp,.00042);'); }; return m; };
  function landMesh() {
    const g = new T.Group(), X = [-3, -1.2, -.4, 0, .35, .8, 1.4, 2.2, 3.4, 5, 7.5, 11, 16, 24, 36, 55, 85, 140, 260, 460], CH = 130, m = LAND(new T.MeshStandardMaterial({ roughness: .95, metalness: 0, envMapIntensity: .55 }));
    const strip = (P, A, n, w, flip) => { const I = []; for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j++) { const k = i * w + j; flip ? I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w) : I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); } const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.setAttribute('aMix', new T.Float32BufferAttribute(A, 3)); b.setIndex(I); b.computeVertexNormals(); const o = new T.Mesh(b, m); o.receiveShadow = true; g.add(o); };
    for (const sd of [-1, 1]) for (let c = 0; c * CH < R.LEN; c++) { const s0 = c * CH, n = 52, P = [], A = []; for (let i = 0; i <= n; i++) { const s = Math.min(R.LEN, s0 + CH * i / n), h = R.half(s); for (const x of X) { const d = sd * (h + x), p = R.pos(s, d), y = land(s, d), y2 = land(s, d - sd * .5), steep = x > -.5 ? (y - y2) / .5 : 0; P.push(p.x, y, p.z); A.push(ss(.32, .85, y) * (1 - ss(.0, .0001, -x)), ss(.38, .75, steep), 0); } } strip(P, A, n, X.length, sd < 0); }
    for (const b of R.BARS) { const n = 44, w = 25, P = [], A = []; for (let i = 0; i <= n; i++) for (let j = 0; j < w; j++) { const s = b.s + (i / n * 2 - 1) * b.a * 1.25, d = b.d + (j / (w - 1) * 2 - 1) * b.b * 1.35, p = R.pos(s, d); P.push(p.x, Math.max(-.35, -R.depth(s, d)), p.z); A.push(.62 * ss(.28, .5, -R.depth(s, d)), 0, 0); } strip(P, A, n, w, false); }
    // boulders
    const rg = new T.IcosahedronGeometry(1, 3), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), k = 1 + .22 * noise(x * 1.7 + 5, z * 1.7 + y * 2.3) + .07 * noise(x * 6, y * 6 + z * 5); rp.setXYZ(i, x * k * 1.25, y * k * .72, z * k); } rg.computeVertexNormals(); { const A = new Float32Array(rp.count * 3); rg.setAttribute('aMix', new T.BufferAttribute(A, 3)); }
    const rk = R.ROCKS.map(r => ({ r, D: R.depth(r.s, r.d) })).filter(o => o.D < .75 && o.D > -.3), im = new T.InstancedMesh(rg, new T.MeshStandardMaterial({ color: '#8d8373', roughness: .75, map: U.uGravel.value }), rk.length), mm = new T.Matrix4(); rk.forEach((o, i) => { const p = R.pos(o.r.s, o.r.d); mm.compose(V3(p.x, -o.D * .7 + o.r.r * .12, p.z), new T.Quaternion().setFromAxisAngle(V3(0, 1, 0), i * 2.4), V3(1, 1, 1).multiplyScalar(o.r.r)); im.setMatrixAt(i, mm); }); im.frustumCulled = false; g.add(im); return g;
  }
  function cliffMesh() {
    const g = new T.Group(); for (const c of CLIFFS) { const nS = Math.round((c.s1 - c.s0) / 2.2), nH = 44, P = [], Cc = [], I = [], cols = c.col.map(C), col = C('#fff'), gr = C('#8f8a5c');
      for (let i = 0; i <= nS; i++) { const s = lerp(c.s0, c.s1, i / nS), e = Math.pow(Math.sin(Math.PI * clamp(i / nS, 0, 1)), .55), H = c.h * e * (.72 + .5 * (fbm(s * .017, c.h, 3) + .35)), sc = clamp(s, 0, R.LEN), base = R.pos(sc, 0), hd = R.heading(sc), ex = s - sc;
        for (let j = 0; j <= nH; j++) { const v = j / nH, y = v * H, band = Math.floor(v * 11 + noise(s * .012, 5) * .8), led = noise(band * 7.3, 2) * 1.6, gul = Math.abs(noise(s * .055, v * 1.1)) * 9 * (1 - v * .4) + Math.abs(noise(s * .19, v * 3)) * 2.6, talus = 16 * Math.pow(1 - v, 2.6), top = v > .93 ? (v - .93) / .07 * 34 : 0, d = c.side * (R.half(sc) + c.gap + 13 - talus + v * 7 + led + gul + top + noise(s * .5, y * .5) * .5);
          P.push(base.x + Math.cos(hd) * d + Math.sin(hd) * ex, y - .2 + (v > .93 ? noise(s * .1, d * .1) : 0), base.z - Math.sin(hd) * d + Math.cos(hd) * ex); const k = Math.abs(noise(band * 3.1 + 1, c.h)) * 3.99; col.copy(cols[k | 0]).lerp(cols[((k | 0) + 1) % 4], .35 * noise(s * .08, y * .7) + .3); col.multiplyScalar(.86 + .26 * noise(s * .4, y * 2.2) - .2 * clamp(gul / 9, 0, 1)); col.lerp(gr, v > .93 ? .9 : ss(.35, .08, v) * .75 * (.6 + .5 * noise(s * .3, j))); Cc.push(col.r, col.g, col.b); } }
      const w = nH + 1; for (let i = 0; i < nS; i++) for (let j = 0; j < nH; j++) { const k = i * w + j; c.side > 0 ? I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1) : I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
      const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.setAttribute('color', new T.Float32BufferAttribute(Cc, 3)); b.setIndex(I); b.computeVertexNormals();
      const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .97, envMapIntensity: .6, side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = `varying vec3 vWp; uniform sampler2D uGrass; uniform vec3 uSun,uSunCol,uHaze; uniform float uLow;\n${HAZE}\n` + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n { float t=texture2D(uGrass,vec2((vWp.x+vWp.z)*.16,vWp.y*1.5)/17.).g, t2=texture2D(uGrass,vec2(vWp.x-vWp.z,vWp.y*1.3)/41.).g; diffuseColor.rgb*=.42+t*1.15+t2*1.1; }').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=haze(gl_FragColor.rgb,vWp,.0008);'); };
      g.add(new T.Mesh(b, m)); } return g;
  }
  function hills() { // the bluffs: far enough off to ride along with the camera
    const nA = 360, nR = 34, P = [], Cc = [], I = [], a1 = C('#8f8a5f'), a2 = C('#6f7350'), a3 = C('#a89a74'), c = C('#fff'), rr = [];
    for (let j = 0; j <= nR; j++) rr.push(430 + 2500 * Math.pow(j / nR, 1.35));
    const H = (a, r) => { const x = Math.cos(a) * r, z = Math.sin(a) * r, n = fbm(x * .0011 + 4, z * .0011 + 2, 3), rd = 1 - Math.abs(fbm(x * .0032 + 9, z * .0032, 3)) * 2.2, g = Math.abs(noise(x * .011, z * .011)); const up = Math.pow(Math.max(0, Math.cos(a - W.upAz)), 2.5); return -6 + ss(600, 1700, r) * (34 + 120 * Math.max(0, n + .28) + 34 * rd - 12 * g) + ss(1500, 2900, r) * (26 + up * 190 * (1 + .5 * n + .25 * rd)); };
    for (let i = 0; i <= nA; i++) for (let j = 0; j <= nR; j++) { const a = i / nA * Math.PI * 2, r = rr[j], x = Math.cos(a) * r, z = Math.sin(a) * r, y = H(a, r); P.push(x, y, z); c.copy(a1).lerp(a2, clamp(.5 + fbm(x * .004, z * .004, 3) * 1.4, 0, 1)).lerp(a3, clamp(Math.abs(noise(x * .011, z * .011)) * 1.1 - .15, 0, .8)); Cc.push(c.r, c.g, c.b); }
    const w = nR + 1; for (let i = 0; i < nA; i++) for (let j = 0; j < nR; j++) { const k = i * w + j; I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.setAttribute('color', new T.Float32BufferAttribute(Cc, 3)); b.setIndex(I); b.computeVertexNormals(); const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = `varying vec3 vWp; uniform vec3 uSun,uSunCol,uHaze; uniform float uLow;\n${HAZE}\n` + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=haze(gl_FragColor.rgb,vWp,.00040);'); }; const o = new T.Mesh(b, m); o.frustumCulled = false; return o;
  }
  // ---- cottonwoods, willow and grass: cut-outs that always face you
  const ATLAS = { grove1: [0, 0, 1032, 770, 23, 1], slope1: [1024, 0, 1024, 600, 15, 1.25], row2: [0, 775, 1197, 410, 46, 1], trees2: [1205, 605, 840, 820, 15, 1], grove2: [0, 1190, 739, 538, 19, 1], bush1: [1290, 1430, 752, 843, 6.6, 1.3], tuft0: [0, 1740, 400, 300, 1.0, 1], tuft1: [410, 1740, 400, 300, 1.0, 1], tuft2: [820, 1740, 440, 300, 1.1, 1], reed: [0, 2050, 560, 250, 1.5, 1], tuft3: [570, 2050, 560, 250, 1.4, 1] };
  function billboards(tex) {
    const r = rng(11), L = [], put = (n, s, d, k = 1, sink = .06) => { const p = R.pos(s, d), A = ATLAS[n], w = A[4] * k, h = w * A[3] / A[2]; L.push({ n, x: p.x, y: land(s, d) - h * sink, z: p.z, w, h, f: r() < .5 ? -1 : 1, t: A[5] * (.88 + r() * .26), s, d }); };
    const cliffAt = (s, sd) => CLIFFS.some(c => c.side === sd && s > c.s0 - 6 && s < c.s1 + 6);
    for (const sd of [-1, 1]) {
      for (let s = 4; s < R.LEN - 4; s += 11 + r() * 13) { const h = R.half(s), open = noise(s * .012, sd * 5 + 9); if (cliffAt(s, sd)) { if (r() < .55) put('bush1', s, sd * (h + 5 + r() * 6), .5 + r() * .35); continue; }
        if (open > .32) { if (r() < .25) put('bush1', s, sd * (h + 4 + r() * 8), .5 + r() * .5); }
        else { const q = r(); q < .42 ? put('bush1', s, sd * (h + 3 + r() * 5), .45 + r() * .45) : q < .62 ? put('bush1', s, sd * (h + 9 + r() * 7), .5 + r() * .4) : q < .86 ? put('grove2', s, sd * (h + 12 + r() * 10), .7 + r() * .3) : 0; } }
      for (let s = 0; s < R.LEN; s += 17 + r() * 15) { if (cliffAt(s, sd)) continue; const h = R.half(s), q = r(); put(q < .36 ? 'grove1' : q < .62 ? 'trees2' : 'grove2', s, sd * (h + 24 + r() * 24), .85 + r() * .4); }
      for (let s = -10; s < R.LEN + 10; s += 27 + r() * 16) { if (cliffAt(s, sd) && r() < .8) continue; put('row2', clamp(s, 0, R.LEN), sd * (R.half(clamp(s, 0, R.LEN)) + 78 + r() * 60), .9 + r() * .4); }
      for (let s = 2; s < R.LEN - 2; s += .32 + r() * .5) { const h = R.half(s), d = sd * (h + .8 + Math.pow(r(), 2) * 14), y = land(s, d); if (y < .34) continue; const q = r(); put(q < .25 ? 'tuft0' : q < .5 ? 'tuft1' : q < .72 ? 'tuft2' : q < .88 ? 'tuft3' : 'reed', s, d, .55 + r() * .75, .12); }
    }
    for (const b of R.BARS) for (let i = 0; i < 26; i++) { const s = b.s + (r() - .5) * b.a, d = b.d + (r() - .5) * b.b; if (-R.depth(s, d) > .22) put(r() < .5 ? 'tuft0' : 'reed', s, d, .4 + r() * .5, .1); }
    // both ends of the world close with trees
    for (const s of [0, R.LEN]) for (let d = -70; d <= 70; d += 16) for (let k = 0; k < 2; k++) { const p = R.pos(s, d), h = R.heading(s), o = (s ? 1 : -1) * (26 + k * 26 + r() * 12), A = ATLAS[k ? 'row2' : 'grove1'], w = A[4] * 1.1; L.push({ n: k ? 'row2' : 'grove1', x: p.x + Math.sin(h) * o, y: -.5, z: p.z + Math.cos(h) * o, w, h: w * A[3] / A[2], f: r() < .5 ? -1 : 1, t: 1, s, d }); }
    L.sort((a, b) => a.s - b.s); const g = new T.Group(), q = new T.PlaneGeometry(1, 1).translate(0, .5, 0), CH = 90;
    const frag = (cov) => `varying vec2 vU; varying vec3 vWp; varying float vTn,vV; uniform sampler2D uAt; uniform vec3 uBill,uAmb; uniform vec3 uSun,uSunCol,uHaze; uniform float uLow; ${HAZE} void main(){ vec4 t=texture2D(uAt,vU); float a=t.a*smoothstep(0.,.10,vV); ${cov ? 'a=clamp((a-.42)/max(fwidth(a),.0001)+.5,0.,1.); if(a<.02) discard;' : 'if(a<.4) discard; a=1.;'} vec3 v=normalize(vWp-cameraPosition); float into=dot(normalize(v.xz),normalize(uSun.xz)); vec3 c=t.rgb*uBill*vTn*(1.-.30*uLow*max(into,0.)+.22*uLow*max(-into,0.)); c+=t.rgb*uSunCol*uLow*pow(max(into,0.),6.)*.5*vV; c=haze(c,vWp,.0009); gl_FragColor=vec4(c,a); ${OUT} }`;
    const vert = `attribute vec4 iR; attribute vec4 iP; attribute vec2 iS; varying vec2 vU; varying vec3 vWp; varying float vTn,vV; uniform float uTime; void main(){ vec3 b=iP.xyz; vec2 f=normalize(cameraPosition.xz-b.xz); vec3 r=vec3(f.y,0.,-f.x); float sw=sin(uTime*1.7+b.x*.7+b.z)*.012*step(iS.y,2.)*position.y; vec3 p=b+r*(position.x*iS.x+sw)+vec3(0.,position.y*iS.y,0.); vU=vec2(mix(iR.x,iR.z,uv.x),mix(iR.y,iR.w,uv.y)); vV=uv.y; vTn=iP.w; vWp=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
    const un = Object.assign({ uAt: { value: tex } }, U), m = new T.ShaderMaterial({ uniforms: un, vertexShader: vert, fragmentShader: frag(1), side: T.DoubleSide, alphaToCoverage: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }), mr = new T.ShaderMaterial({ uniforms: un, vertexShader: vert, fragmentShader: frag(0).replace(OUT, ''), side: T.DoubleSide }); W.billMats = [m, mr];
    for (const big of [1, 0]) for (let s0 = -20; s0 < R.LEN + 20; s0 += CH) { const A = L.filter(o => o.s >= s0 && o.s < s0 + CH && (o.h > 2) == !!big); if (!A.length) continue; const n = A.length, iR = new Float32Array(n * 4), iP = new Float32Array(n * 4), iS = new Float32Array(n * 2); A.forEach((o, i) => { const a = ATLAS[o.n], u0 = (a[0] + 2) / 2048, u1 = (a[0] + a[2] - 2) / 2048, v1 = 1 - (a[1] + 2) / 2304, v0 = 1 - (a[1] + a[3] - 2) / 2304; iR.set(o.f > 0 ? [u0, v0, u1, v1] : [u1, v0, u0, v1], i * 4); iP.set([o.x, o.y, o.z, o.t], i * 4); iS.set([o.w, o.h], i * 2); });
      const b = new T.InstancedBufferGeometry(); b.index = q.index; b.attributes.position = q.attributes.position; b.attributes.uv = q.attributes.uv; b.setAttribute('iR', new T.InstancedBufferAttribute(iR, 4)); b.setAttribute('iP', new T.InstancedBufferAttribute(iP, 4)); b.setAttribute('iS', new T.InstancedBufferAttribute(iS, 2)); b.instanceCount = n; const c = R.pos(clamp(s0 + CH / 2, 0, R.LEN), 0); b.boundingSphere = new T.Sphere(V3(c.x, 5, c.z), big ? 240 : 85); const o = new T.Mesh(b, m); o.userData.bill = 1; o.userData.small = !big; g.add(o); }
    return g;
  }
  // ---------------------------------------------------------------- assembly
  W.load = async (get, renderer) => {
    const E = 'assets/env/'; const [cl, bed, gv, gs, rp, bk] = await Promise.all([get.tex(E + 'clouds.jpg', 0, 1), get.tex(E + 'bed.jpg', 1, 1), get.tex(E + 'gravel.jpg', 1, 1), get.tex(E + 'grass.jpg', 1, 1), get.tex(E + 'ripple.jpg', 0, 1), get.tex(E + 'bank.webp', 1)]);
    cl.wrapT = T.ClampToEdgeWrapping; for (const t of [bed, gv, gs, rp]) t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); bk.anisotropy = 4;
    const mp = new T.DataTexture(R.map, R.MW, R.MH, T.RGBAFormat); mp.magFilter = mp.minFilter = T.LinearFilter; mp.needsUpdate = true; Object.assign(U.uClouds, { value: cl }); U.uBed.value = bed; U.uGravel.value = gv; U.uGrass.value = gs; U.uRip.value = rp; U.uMap.value = mp;
    W.upAz = Math.atan2(-Math.cos(R.heading(60)), -Math.sin(R.heading(60)));
    const G = W.group; W.sky = new T.Mesh(new T.SphereGeometry(3400, 32, 20), new T.ShaderMaterial({ uniforms: U, side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 vD; ${SKY} void main(){ gl_FragColor=vec4(skyCol(normalize(vD),0.,1.),1.); ${OUT} }` })); W.sky.renderOrder = -10; W.sky.frustumCulled = false;
    W.sun = new T.DirectionalLight('#fff', 3); W.sun.castShadow = true; W.sun.shadow.mapSize.set(1024, 1024); Object.assign(W.sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 40 }); W.sun.shadow.normalBias = .018; W.sun.shadow.bias = -.0006; W.sun.shadow.radius = 2.5; W.hemi = new T.HemisphereLight('#fff', '#fff', 1);
    W.landG = landMesh(); W.cliffs = cliffMesh(); W.hills = hills(); W.water = waterMesh(); W.bills = billboards(bk); G.add(W.sky, W.sun, W.sun.target, W.hemi, W.landG, W.cliffs, W.hills, W.water, W.bills);
    W.rt = new T.WebGLRenderTarget(320, 560, { samples: 0 }); W.rcam = new T.PerspectiveCamera(); U.uRefl.value = W.rt.texture; W.pm = new T.PMREMGenerator(renderer); W.setDay(0);
  };
  W.setDay = t => { // blend between the hours
    let i = 0; while (i < DAY.length - 2 && DAY[i + 1].t < t) i++; const a = DAY[i], b = DAY[i + 1], k = clamp((t - a.t) / (b.t - a.t), 0, 1), D = W.day, mix = n => typeof a[n] === 'string' ? C(a[n]).lerp(C(b[n]), k) : lerp(a[n], b[n], k); for (const n in a) D[n] = mix(n);
    const az = D.az * Math.PI / 180, el = D.el * Math.PI / 180; U.uSun.value.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); // north is +z, east is -x
    U.uLow.value = ss(26, 5, D.el); U.uSunCol.value.copy(D.sun); U.uZen.value.copy(D.zen); U.uHor.value.copy(D.hor); U.uLit.value.copy(D.lit); U.uDark.value.copy(D.dark); U.uCov.value = D.cov; U.uHaze.value.copy(D.haze); U.uBill.value.copy(D.bill).multiplyScalar(D.bi); U.uDeep.value.copy(D.water); U.uAmb.value.copy(D.amb).multiplyScalar(D.ai); U.uCRot.value = .1 + t * .55; W.sun.color.copy(D.sun); W.sun.intensity = D.si; W.hemi.color.copy(D.amb); W.hemi.groundColor.copy(D.gnd); W.hemi.intensity = D.ai * 1.05;
  };
  W.env = (scene) => { // light for the boat and crew comes from this sky
    const s = new T.Scene(), m = W.sky.material.clone(); m.uniforms = U; m.toneMapped = false; m.fragmentShader = m.fragmentShader.replace('gl_FragColor=vec4(skyCol(normalize(vD),0.,1.),1.);', 'vec3 d=normalize(vD); vec3 c=skyCol(d,2.,0.); c=mix(c,uDark*.22+uHaze*.12,smoothstep(.02,-.12,d.y)); gl_FragColor=vec4(c,1.);'); const o = new T.Mesh(new T.SphereGeometry(50, 32, 20), m); s.add(o); const old = W.envRT; W.envRT = W.pm.fromScene(s, .03, .1, 100); scene.environment = W.envRT.texture; if (old) old.dispose(); o.geometry.dispose(); m.dispose(); };
  const clear = C('#000'), oc = C('#000');
  W.reflect = (renderer, scene, cam, hide) => {
    const r = W.rcam, p = cam.getWorldPosition(V3(0, 0, 0)), d = cam.getWorldDirection(V3(0, 0, 0)); r.position.set(p.x, -p.y, p.z); r.up.set(0, 1, 0); r.lookAt(p.x + d.x, -p.y - d.y, p.z + d.z); r.fov = cam.fov; r.aspect = cam.aspect; r.near = .3; r.far = 4000; r.updateProjectionMatrix(); r.updateMatrixWorld(); U.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(r.projectionMatrix).multiply(r.matrixWorldInverse);
    const vis = [W.sky, W.water, ...hide].filter(o => o.visible); vis.forEach(o => o.visible = false); W.bills.children.forEach(o => { o.material = W.billMats[1]; if (o.userData.small) o.visible = false; }); const sh = renderer.shadowMap.autoUpdate, tm = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = T.NoToneMapping; renderer.getClearColor(oc); const oa = renderer.getClearAlpha(); renderer.setClearColor(clear, 0); renderer.setRenderTarget(W.rt); renderer.clear(); renderer.render(scene, r); renderer.setRenderTarget(null); renderer.setClearColor(oc, oa); renderer.toneMapping = tm; renderer.shadowMap.autoUpdate = sh; vis.forEach(o => o.visible = true); W.bills.children.forEach(o => { o.material = W.billMats[0]; o.visible = true; });
  };
  W.update = (dt, cam, focus) => { U.uTime.value += dt; W.sky.position.copy(cam.position); W.hills.position.set(cam.position.x, 0, cam.position.z); W.sun.target.position.copy(focus); W.sun.position.copy(focus).addScaledVector(U.uSun.value, 18); };
})();
