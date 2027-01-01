/* The picture after the scene is drawn: contact shading (ambient occlusion), light shafts marched through the trees' own shadows, glow round bright things, film tone and colour grade.
   The scene goes to a high-range target first; phones that cannot do that keep the direct path. */
(function (G) {
  const T = THREE;
  function samples() { // can this device draw smooth-edged high-range colour?
    try {
      const g = document.createElement('canvas').getContext('webgl2'); if (!g || !(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'))) return 0;
      const n = Math.min(4, Math.max(0, ...(g.getInternalformatParameter(g.RENDERBUFFER, g.RGBA16F, g.SAMPLES) || [0]))); if (n < 2) return 0;
      const f = g.createFramebuffer(), r = g.createRenderbuffer(), d = g.createRenderbuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.bindRenderbuffer(g.RENDERBUFFER, r); g.renderbufferStorageMultisample(g.RENDERBUFFER, n, g.RGBA16F, 64, 64); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, r);
      g.bindRenderbuffer(g.RENDERBUFFER, d); g.renderbufferStorageMultisample(g.RENDERBUFFER, n, g.DEPTH_COMPONENT24, 64, 64); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, d); const ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE && !g.getError(); g.getExtension('WEBGL_lose_context')?.loseContext(); return ok ? n : 0;
    } catch (e) { return 0; }
  }
  function create(gl, U, n) {
    const HF = T.HalfFloatType, rt = (o) => new T.WebGLRenderTarget(4, 4, Object.assign({ type: HF, depthBuffer: false, generateMipmaps: false }, o)), main = rt({ depthBuffer: true, samples: n, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) }), fx = rt(), B = [rt(), rt(), rt(), rt()], size = new T.Vector2();
    const P = { col: { value: main.texture }, dep: { value: main.depthTexture }, fxT: { value: fx.texture }, src: { value: null }, glow: { value: B[0].texture }, px: { value: new T.Vector2() }, tanV: { value: new T.Vector2() }, nf: { value: new T.Vector2() }, camW: { value: new T.Matrix4() }, full: { value: 1 }, up: { value: 0 }, tone: { value: new T.Vector4(1, 1, 1, 1) }, mist: { value: 0 }, shaft: { value: 1 }, pr: { value: 1 } };
    Object.assign(U, { mist: P.mist, shaft: P.shaft, warm: P.tone });
    const mk = (f, tone) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: !!tone, uniforms: Object.assign({}, U, P), vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform vec2 px;' + f });
    // highp matters: Safari reads a plain sampler2D at half precision, which turns flat ground into steps
    const LIN = 'uniform highp sampler2D dep;uniform vec2 nf,tanV;float lin(vec2 q){float d=texture2D(dep,q).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}';
    const fxM = mk(`${LIN}uniform mat4 camW,sunM;uniform highp sampler2D sunT;uniform vec3 sunD,sunR;uniform float mist;
      vec3 vp(vec2 q){return vec3((q*2.-1.)*tanV,-1.)*lin(q);}
      void main(){vec2 f=mod(floor(gl_FragCoord.xy),4.);float j=mod(f.x*5.+f.y*7.+floor(f.y*.5)*3.,16.)/16.+.03;float z=lin(u);vec3 p=vec3((u*2.-1.)*tanV,-1.)*z;float ao=1.;
      if(z<260.){vec3 a=vp(u+vec2(px.x,0.))-p,b=p-vp(u-vec2(px.x,0.)),c=vp(u+vec2(0.,px.y))-p,d=p-vp(u-vec2(0.,px.y));vec3 dx=abs(a.z)<abs(b.z)?a:b,dy=abs(c.z)<abs(d.z)?c:d;vec3 n=normalize(cross(dx,dy));
        float R=mix(.55,2.4,smoothstep(4.,60.,z)),rs=clamp(R/z/tanV.y*.5,.004,.11),s=0.;for(int i=0;i<10;i++){float r=(float(i)+j)/10.,an=float(i)*2.39996+j*6.2832;vec2 o=vec2(cos(an)*px.x/px.y,sin(an))*rs*r;vec2 q=u+o;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)continue;vec3 v=vp(q)-p;float l=dot(v,v);s+=max(0.,dot(v,n)-.006*z-.020)/(l+.02*R)*smoothstep(R*R*2.2,R*R*.4,l);}
        ao=clamp(1.-s*R*.17,0.,1.);ao=mix(ao,1.,smoothstep(90.,250.,z));}
      vec3 C=camW[3].xyz,v=normalize(mat3(camW)*p);float L=min(length(p),130.),lit=0.,tr=1.;
      for(int i=0;i<14;i++){float t0=L*pow(float(i)/14.,1.5),t1=L*pow(float(i+1)/14.,1.5),t=mix(t0,t1,j);vec3 w=C+v*t;vec3 q=(sunM*vec4(w,1.)).xyz;float s=q.x<0.||q.x>1.||q.y<0.||q.y>1.?.6:step(q.z-sunR.z*.8,texture2D(sunT,q.xy).r);
        float de=(.0019*exp(-max(w.y,0.)*.035)+mist*.030*exp(-max(w.y+.2,0.)*1.15)*smoothstep(4.,26.,t))*(t1-t0);lit+=s*de*tr;tr*=exp(-de);}
      gl_FragColor=vec4(ao,lit,z,1.-tr);}`);
    const downM = mk(`uniform sampler2D src;uniform float up;void main(){vec3 c=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*px;vec3 t=clamp(texture2D(src,u+o).rgb,0.,24.);if(up<.5){float l=max(t.r,max(t.g,t.b));t*=smoothstep(.75,2.4,l);float k=1./(1.+l);c+=t*k;w+=k;}else{c+=t;w+=1.;}}gl_FragColor=vec4(c/w,1.);}`);
    const upM = mk(`uniform sampler2D src;void main(){vec3 c=texture2D(src,u).rgb*4.;c+=(texture2D(src,u+vec2(px.x,0.)).rgb+texture2D(src,u-vec2(px.x,0.)).rgb+texture2D(src,u+vec2(0.,px.y)).rgb+texture2D(src,u-vec2(0.,px.y)).rgb)*2.;c+=texture2D(src,u+px).rgb+texture2D(src,u-px).rgb+texture2D(src,u+vec2(px.x,-px.y)).rgb+texture2D(src,u+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/16.*.62,1.);}`); upM.blending = T.CustomBlending; upM.blendSrc = upM.blendDst = T.OneFactor; upM.transparent = true;
    const endM = mk(`${LIN}uniform sampler2D col,fxT,glow;uniform vec3 sunC,sunD,ambS;uniform mat4 camW;uniform vec4 tone;uniform float full,shaft,time,pr;
      void main(){vec3 c=max(texture2D(col,u).rgb,0.);float z=lin(u);
      if(full>.5){vec4 s=vec4(0.);float w=0.;for(int i=0;i<4;i++){vec2 o=(vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)+(fract(gl_FragCoord.xy*.5)-.5)*0.)*px;vec4 t=texture2D(fxT,u+o);float k=exp(-abs(t.b-z)/(z*.04+.04))+.0005;s+=t*k;w+=k;}s/=w;
        float l=dot(c,vec3(.3,.59,.11)),ao=mix(s.r,1.,.45*smoothstep(.25,1.1,l));c*=mix(vec3(ao),vec3(1.),vec3(.10,.05,.02));
        vec3 v=normalize(mat3(camW)*vec3((u*2.-1.)*tanV,-1.));float m=max(dot(v,sunD),0.),ph=.16+.42*pow(m,3.)+.45*pow(m,14.),far=z>2000.?.45:1.;c=c*(1.-s.a*.45*far)+(sunC*s.g*ph*shaft*1.1+ambS*s.a*.30)*far;}
      c+=min(texture2D(glow,u).rgb,vec3(6.))*.16;
      c=ACESFilmicToneMapping(c);
      float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,tone.w);vec3 sh=mix(vec3(.955,1.0,1.055),vec3(1.),smoothstep(0.,.45,l));c*=sh*mix(vec3(1.),tone.rgb,smoothstep(.12,.75,l));
      vec3 q=clamp(linearToOutputTexel(vec4(c,1.)).rgb,0.,1.);q=mix(q,q*q*(3.-2.*q),.22);
      vec2 e=(u-.5)*vec2(.85,1.);q*=1.-.42*pow(dot(e,e)*2.,1.6);
      vec2 g=floor(gl_FragCoord.xy/pr);float n=fract(52.9829189*fract(dot(g+mod(floor(time*24.),64.)*5.588238,vec2(.06711056,.00583715))));q+=(n-.5)*.017*(1.-.6*l);
      gl_FragColor=vec4(q,1.);}`, 1);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), fxM), sc = new T.Scene(), oc = new T.Camera(); quad.frustumCulled = false; sc.add(quad);
    const pass = (m, to, s) => { quad.material = m; if (s) { P.src.value = s.texture; P.px.value.set(1 / s.width, 1 / s.height); } gl.setRenderTarget(to); gl.render(sc, oc); }; let on = true;
    function render(scene, cam) {
      gl.getDrawingBufferSize(size); if (main.width !== size.x || main.height !== size.y) { main.setSize(size.x, size.y); fx.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2)); B.forEach((b, i) => b.setSize(Math.max(2, size.x >> i + 2), Math.max(2, size.y >> i + 2))); }
      gl.setRenderTarget(main); gl.render(scene, cam); const ac = gl.autoClear, sm = gl.shadowMap.autoUpdate; gl.autoClear = false; gl.shadowMap.autoUpdate = false;
      const t = Math.tan(cam.fov * Math.PI / 360); P.tanV.value.set(t * cam.aspect, t); P.nf.value.set(cam.near, cam.far); P.camW.value.copy(cam.matrixWorld); P.full.value = on && U.sunT.value ? 1 : 0; P.pr.value = gl.getPixelRatio();
      if (P.full.value) { P.px.value.set(1 / fx.width, 1 / fx.height); pass(fxM, fx); }
      P.up.value = 0; pass(downM, B[0], main); P.up.value = 1; for (let i = 1; i < 4; i++) pass(downM, B[i], B[i - 1]); for (let i = 3; i > 0; i--) pass(upM, B[i - 1], B[i]);
      P.px.value.set(1 / fx.width, 1 / fx.height); pass(endM, null); gl.autoClear = ac; gl.shadowMap.autoUpdate = sm;
    }
    return { render, set full(v) { on = v; } };
  }
  G.Post = { samples, create };
})(window);
