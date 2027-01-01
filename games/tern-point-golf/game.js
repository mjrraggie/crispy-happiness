{
  const { YD, DEG, R, BAG, simulate, shapeOffset, lieFor, puttSpeed } = Phys, { clamp, mix, ss, rng } = Course, T = THREE;
  const $ = id => document.getElementById(id), show = (id, v) => $(id).hidden = !v, FT = 3.28084, calmUI = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };
  const KEY = 'harbour-town-1', save = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) return s; const o = JSON.parse(localStorage.getItem('tern-point-1')); return o ? { opt: o.opt, taught: o.taught, pt: o.pt } : {}; } catch (e) { return {}; } })();
  const opt = Object.assign({ diff: 'club', sound: true, left: false, who: 0, holes: '1-18', tee: 0 }, save.opt), best = Object.assign({}, save.best); let taught = save.taught || 0, rounds = save.plays || 0;
  const store = as => { try { localStorage.setItem(KEY, JSON.stringify({ opt, best, taught, plays: rounds, pt: save.pt, round: round ? round.done ? null : as ? Object.assign({}, round, as) : round : save.round || null })); } catch (e) { } };

  const W3 = World.create($('gl')), { scene, cam } = W3, man = Golfer.create(scene, opt), fx = $('fx').getContext('2d');
  let vw = 1, vh = 1, dpr = 1, quality = 1, fixedQ = false, qWas = 0;
  function resize() { vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); W3.gl.setPixelRatio(dpr * quality); W3.gl.setSize(vw, vh, false); cam.aspect = vw / vh; cam.updateProjectionMatrix(); $('fx').width = vw * dpr; $('fx').height = vh * dpr; if (course) { drawMapBase(); dirty = true; } }

  /* ---------- scene pieces owned by play ---------- */
  const [ballTex, ballNrm] = (() => { // painted cover and 336 dimples
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#1b2d52'; g.fillRect(96, 125, 74, 4); g.fillStyle = '#b3261a'; g.font = '700 26px Figtree,Arial,sans-serif'; g.textAlign = 'center'; g.fillText('3', 134, 112); g.fillStyle = '#23272b'; g.font = '700 17px Figtree,Arial,sans-serif'; g.fillText('SHOWDOWN', 390, 134); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const W = 512, H = 256, N = 336, D = [], d = new Uint8Array(W * H * 4); for (let i = 0; i < N; i++) { const y = 1 - (i + .5) / N * 2, a = i * 2.39996, q = Math.sqrt(1 - y * y); D.push([Math.cos(a) * q, y, Math.sin(a) * q]); }
    for (let y = 0; y < H; y++) { const th = (y + .5) / H * Math.PI, sy = -Math.cos(th), sr = Math.sin(th), lo = Math.max(0, ((1 - sy - .13) / 2 * N | 0) - 1), hi = Math.min(N, ((1 - sy + .13) / 2 * N | 0) + 2); for (let x = 0; x < W; x++) { const ph = x / W * 2 * Math.PI, X = -Math.cos(ph) * sr, Z = Math.sin(ph) * sr; let b = -1, k = 0; for (let i = lo; i < hi; i++) { const e = D[i], v = e[0] * X + e[1] * sy + e[2] * Z; if (v > b) { b = v; k = i; } } const o = (y * W + x) * 4, r = Math.acos(Math.min(1, b)) / .098; let nx = 0, ny = 0; if (r < 1) { const e = D[k], dx = e[0] - X, dy = e[1] - sy, dz = e[2] - Z, tx = Math.sin(ph), tz = Math.cos(ph), u = dx * tx + dz * tz, v = dy * sr - (dx * X + dz * Z) / Math.max(sr, .01) * sy * 1, m = .55 * Math.sin(Math.min(1, r) * 3.14) / (r * .098 + .004); nx = u * m; ny = v * m; } d[o] = 128 + nx * 127; d[o + 1] = 128 + ny * 127; d[o + 2] = 235; d[o + 3] = 255; } }
    const n = new T.DataTexture(d, W, H); n.magFilter = T.LinearFilter; n.minFilter = T.LinearMipmapLinearFilter; n.generateMipmaps = true; n.needsUpdate = true; return [t, n];
  })();
  const ballM = new T.Mesh(new T.SphereGeometry(R, 40, 28), new T.MeshStandardMaterial({ map: ballTex, normalMap: ballNrm, normalScale: new T.Vector2(.8, .8), roughness: .28, emissive: '#ffffff', emissiveIntensity: .17 })); ballM.castShadow = true; scene.add(ballM);
  const peg = new T.Mesh(new T.CylinderGeometry(.0055, .0022, .045, 10).translate(0, -.0225, 0), new T.MeshStandardMaterial({ color: '#e9e2d0', roughness: .6 })); peg.visible = false; scene.add(peg);
  const blobT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(.55, 'rgba(0,0,0,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const ballS = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 })); ballS.renderOrder = 3; scene.add(ballS);
  const dotsN = 90, dotP = new Float32Array(dotsN * 3), dotG = new T.BufferGeometry(); dotG.setAttribute('position', new T.BufferAttribute(dotP, 3));
  const dots = new T.Points(dotG, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { s: { value: 1 }, c: { value: new T.Color('#fff') }, n: { value: dotsN } }, vertexShader: 'uniform float s,n;varying float a;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=s*clamp(5.5-(-v.z)*.012,2.6,5.);float q=float(gl_VertexID)/n;a=n<1.5?1.:mix(1.,.16,smoothstep(.03,.16,q))+.84*smoothstep(.62,.95,q);}', fragmentShader: 'uniform vec3 c;varying float a;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c,smoothstep(.5,.36,d)*.92*a);\n#include <colorspace_fragment>\n}' })); dots.frustumCulled = false; dots.renderOrder = 6; scene.add(dots);
  const ringM = new T.Mesh(new T.RingGeometry(.8, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .95, depthTest: false, side: T.DoubleSide })); ringM.renderOrder = 5; scene.add(ringM);
  const ringD = new T.Mesh(new T.CircleGeometry(.3, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ff4b2b', transparent: true, depthTest: false })); ringD.renderOrder = 5; ringM.add(ringD);
  // tracer
  const TN = 420, trP = new Float32Array(TN * 6), trA = new Float32Array(TN * 2), trG = new T.BufferGeometry(); trG.setAttribute('position', new T.BufferAttribute(trP, 3)); trG.setAttribute('a', new T.BufferAttribute(trA, 1)); { const I = []; for (let i = 0; i < TN - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); trG.setIndex(I); }
  const tracer = new T.Mesh(trG, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { c: { value: new T.Color('#fff') }, o: { value: 0 } }, vertexShader: 'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;uniform vec3 c;uniform float o;void main(){gl_FragColor=vec4(mix(c,vec3(1.),v*v*.6),(.35+.65*v)*o);\n#include <colorspace_fragment>\n}' })); tracer.frustumCulled = false; tracer.renderOrder = 7; scene.add(tracer);
  // particles
  const PN = 480, pP = new Float32Array(PN * 3).fill(-99), pC = new Float32Array(PN * 3), pS = new Float32Array(PN), pV = [], pG = new T.BufferGeometry(); for (let i = 0; i < PN; i++) pV.push([0, 0, 0, 0]); pG.setAttribute('position', new T.BufferAttribute(pP, 3)); pG.setAttribute('color', new T.BufferAttribute(pC, 3)); pG.setAttribute('sz', new T.BufferAttribute(pS, 1)); let pi = 0;
  const parts = new T.Points(pG, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } }, vertexShader: 'attribute float sz;attribute vec3 color;varying vec3 c;uniform float h;void main(){c=color;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=max(sz*h/-v.z,1.);}', fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c*(1.12-.5*gl_PointCoord.y),smoothstep(.5,.22,d)*.92);\n#include <colorspace_fragment>\n}' })); parts.frustumCulled = false; parts.renderOrder = 6; scene.add(parts);
  function burst(x, y, z, n, col, sp, up, size, dir) { const c = new T.Color(col); for (let i = 0; i < n; i++) { const k = pi++ % PN, a = Math.random() * 6.28, r = Math.random() * sp; pP.set([x, y, z], k * 3); const j = .8 + Math.random() * .35; pC.set([c.r * j, c.g * j, c.b * j], k * 3); pS[k] = size * (.5 + Math.random()); pV[k] = [Math.cos(a) * r + (dir ? dir[0] : 0), up * (.4 + Math.random() * .8), Math.sin(a) * r + (dir ? dir[1] : 0), 1.6]; } pG.attributes.color.needsUpdate = pG.attributes.sz.needsUpdate = true; }
  // rings that spread where a ball goes in
  const ripT = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); for (const [r, w, a] of [[116, 5, .8], [92, 4, .5], [66, 3, .35]]) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; g.filter = 'blur(1.5px)'; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); } return new T.CanvasTexture(c); })();
  const rips = [0, 1, 2].map(i => { const m = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: ripT, transparent: true, depthWrite: false })); m.visible = false; m.userData.t = -9; m.renderOrder = 4; scene.add(m); return m; }), ripple = (x, z) => rips.forEach((m, i) => { m.position.set(x, -.11, z); m.userData.t = -i * .38; });
  // green reading grid: coloured lines, with beads that run downhill
  const gridL = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .6, depthWrite: false })), bead = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, s: { value: 1 } }, vertexShader: 'attribute vec3 b;attribute vec2 k;uniform float t,s;void main(){float f=fract(k.y+t*k.x);vec4 v=modelViewMatrix*vec4(mix(position,b,f),1.);gl_Position=projectionMatrix*v;gl_PointSize=s*clamp(16./-v.z+1.6,2.,5.5);}', fragmentShader: 'void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(1.);}' })); gridL.frustumCulled = bead.frustumCulled = false; gridL.renderOrder = 4; bead.renderOrder = 4; scene.add(gridL, bead);
  function buildGrid() {
    const L = [], C = [], A = [], B = [], K = [], dx = course.hole.x - ball.x, dz = course.hole.z - ball.z, d = Math.hypot(dx, dz) || 1, fx_ = dx / d, fz_ = dz / d, st = d > 14 ? 1 : d > 6 ? .7 : .5, w = Math.max(2, Math.min(5, d * .35)), n0 = -Math.ceil(1.2 / st), n1 = Math.ceil((d + 2.2) / st), m = Math.ceil(w / st);
    const pt = (i, j) => { const x = ball.x + fx_ * i * st - fz_ * j * st, z = ball.z + fz_ * i * st + fx_ * j * st; return [x, course.height(x, z) + .012, z, course.sd.green(x, -z)]; }, cA = new T.Color('#eafff0'), cB = new T.Color('#f2c95c'), cC = new T.Color('#ff4b2b'), c = new T.Color();
    for (let i = n0; i <= n1; i++) for (let j = -m; j <= m; j++) { const a = pt(i, j); if (a[3] < -1) continue; for (const [p, q] of [[1, 0], [0, 1]]) { if (i + p > n1 || j + q > m) continue; const b = pt(i + p, j + q); if (b[3] < -1) continue; const s = (a[1] - b[1]) / st, k = Math.abs(s); c.copy(cA).lerp(cB, clamp(k / .03, 0, 1)); if (k > .03) c.lerp(cC, clamp((k - .03) / .035, 0, 1)); L.push(a[0], a[1], a[2], b[0], b[1], b[2]); C.push(c.r, c.g, c.b, c.r, c.g, c.b); A.push(a[0], a[1] + .01, a[2]); B.push(b[0], b[1] + .01, b[2]); K.push(s * 17 / st * .6, (i * .37 + j * .61) % 1 + 1); } }
    const F = (a, n) => new T.Float32BufferAttribute(a, n); gridL.geometry.dispose(); bead.geometry.dispose(); gridL.geometry = new T.BufferGeometry(); gridL.geometry.setAttribute('position', F(L, 3)); gridL.geometry.setAttribute('color', F(C, 3)); bead.geometry = new T.BufferGeometry(); bead.geometry.setAttribute('position', F(A, 3)); bead.geometry.setAttribute('b', F(B, 3)); bead.geometry.setAttribute('k', F(K, 2));
  }

  /* ---------- round state ---------- */
  let course, round = null, mode = 'home', ball = { x: 0, y: 0, z: 0 }, aim = 0, club = BAG[0], shape = 0, high = 0, surf = 'tee', lie, slope = [0, 0], putting = false, puttMax = 6, need = null, scout = false, pv = null, dirty = false, sw = null, pb = null, tMode = 0, slowmo = 1, shake = 0, punch = 0, confetti = [], look = 0, follow = 0, tapWait = null, holdFast = false, lastRes = null;
  const tour = () => (round ? round.diff : opt.diff) === 'tour', distPin = () => Math.hypot(course.hole.x - ball.x, course.hole.z - ball.z), fwd = () => [Math.sin(aim), -Math.cos(aim)], timers = [];
  const later = (s, f) => { timers.push([s, f]); }, clearT = () => { timers.length = 0; };
  const setMode = m => { mode = m; tMode = 0; };
  const today = () => { const d = new Date(); return d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); };

  function loadHole(i, seed) {
    unreact();
    const r = rng(seed * 31 + i * 977 + 5); r(); const a = r() * 6.28, sp = i === 16 ? 2 + r() * 3.6 : i > 14 ? 1 + r() * 4 : .5 + r() * 3.4; Course.trim(i);
    course = Course.build(i, r() * 4 | 0, [Math.sin(a) * sp, -Math.cos(a) * sp], tour() ? .054 : .07, round ? round.tee | 0 : opt.tee); W3.load(course, seed); drawMapBase(); Sfx.wind(sp); tracer.material.uniforms.o.value = 0;
  }
  let cutting = false; const cut = f => { if (cutting) return; cutting = true; $('cut').classList.add('on'); setTimeout(() => { cutting = false; f(); requestAnimationFrame(() => requestAnimationFrame(() => $('cut').classList.remove('on'))); }, 290); };

  // move to a hole, waiting behind the curtain when its survey is still on the way
  function toHole(i, f) {
    if (cutting) return; if (Course.ready(i)) return cut(f); cutting = true; const c = $('cut'); c.classList.add('on', 'wait');
    Course.load(i).then(() => { setTimeout(() => { cutting = false; f(); requestAnimationFrame(() => requestAnimationFrame(() => c.classList.remove('on', 'wait'))); }, 60); }, () => { cutting = false; c.classList.remove('on', 'wait'); toast('', 'That hole could not load. Check your connection and try again.', 3); });
  }
  const dayKey = (a, b, t) => (a === 15 && b === 17 ? 'dayS' : 'day:' + a + '-' + b) + (t ? '@' + t : '');
  const span_ = v => { const [a, b] = String(v).split('-').map(Number), ok = a >= 1 && b <= 18 && a <= b; return ok ? [a - 1, b - 1] : [0, 17]; }, nameOf = (a, b) => a === b ? 'Hole ' + (a + 1) : ({ '0-17': 'Full 18', '0-8': 'Front 9', '9-17': 'Back 9', '15-17': 'Last three' })[a + '-' + b] || `Holes ${a + 1} to ${b + 1}`, parOf = (a, b) => Course.HOLES.slice(a, b + 1).reduce((t, h) => t + h.par, 0), bestKey = r => r.diff + (r.a === 15 && r.b === 17 ? '' : ':' + r.a + '-' + r.b) + (r.tee ? '@' + r.tee : '');
  function startRound(kind, saved) {
    if (cutting) return; const [a, b] = span_(opt.holes), next = saved || { kind, a, b, tee: opt.tee, seed: kind === 'daily' ? today() : Math.random() * 1e9 | 0, day: today(), diff: opt.diff, hole: a, shots: 0, scores: [], drive: 0, close: null, pure: 0, swings: 0 };
    toHole(next.hole, () => { round = next; save.round = null; show('home', 0); show('card', 0); loadHole(round.hole, round.seed); if (saved && saved.at) { ball = { x: saved.at[0], z: saved.at[1], y: 0 }; enterHole(true); } else enterHole(); });
  }
  function enterHole(resumed) {
    clearT(); confetti = []; if (!resumed) { ball = { x: course.tee.x, z: course.tee.z, y: 0 }; round.shots = 0; round.at = null; }
    show('card', 0); show('hud', 1); $('hud').classList.add('off'); $('hn').textContent = course.n; $('hp').textContent = 'Par ' + course.par; man.show(true); man.set(0); man.look(0); store();
    if (round.hole < round.b) setTimeout(() => Course.load(round.hole + 1).catch(() => { }), 2500); if (resumed) { address(true); return; }
    $('in').textContent = course.name; $('ip').textContent = `Par ${course.par}, ${course.yards} yards from the ${course.set.name.toLowerCase() === 'heritage' ? 'Heritage' : course.set.name.toLowerCase()} tees`; $('it').textContent = course.note; show('intro', 1); address(true, true); setMode('fly'); hideAids();
  }
  function endFly() { if (mode !== 'fly' || cutting) return; const t = tMode; cut(() => { show('intro', 0); setMode('aim'); $('hud').classList.remove('off'); snap = true; refresh(); teach(); }); setMode('wait'); tMode = t; }

  const hideAids = () => { dots.visible = ringM.visible = gridL.visible = bead.visible = false; };
  // full-swing carry from this lie on flat ground in still air
  const reachC = {}, flat = { height: () => 0, grad: () => [0, 0], surface: () => 'fairway', wind: [0, 0], hole: { x: 0, y: 0, z: 1e5 }, holeR: .05, base: 0 }; function reach(c) { return c.kind === 'putter' ? c.carry || 0 : reachC[surf + c.id] ??= simulate(flat, [0, R, 0], { club: c, power: 1, aim: 0, shape: 0, height: 0, lie: lieFor(surf, c), slopeUp: 0, slopeSide: 0 }, { calm: 1, noTrees: 1, stopAtGround: 1 }).carry; }
  function clubFor(m) { for (let i = BAG.length - 2; i >= 0; i--) if (reach(BAG[i]) * .985 >= m) return BAG[i]; return BAG[surf === 'tee' ? 0 : 1]; }
  function plays() { const d = distPin(), dx = (course.hole.x - ball.x) / d, dz = (course.hole.z - ball.z) / d, w = (course.wind[0] * dx + course.wind[1] * dz) * 2.237; return { d, dh: course.hole.y - ball.y, m: d + (course.hole.y - ball.y) * .9 - d * w * (w > 0 ? .0065 : .011) }; }
  function blocked(a, L) { // would a normal flight on this line meet a tree?
    for (let d = 3; d < L * .93; d++) { const x = ball.x + Math.sin(a) * d, z = ball.z - Math.cos(a) * d, y = ball.y + d * .26 * (1 - d / (L * .95)); for (const t of course.near(x, z)) { const e = Math.hypot(t.x - x, t.z - z); if (e < t.trunk + .3 && y < t.y + t.cy || e < t.r * .85 && Math.abs(y - t.y - t.cy) < t.ch * .85) return true; } } return false;
  }
  function address(jump, quiet) {
    ball.y = course.height(ball.x, ball.z) + R; surf = course.surface(ball.x, ball.z); const p = plays(), g = course.grad(ball.x, ball.z); shape = high = 0; scout = false; need = null;
    putting = surf === 'green' || surf === 'fringe' && p.d < 12; aim = Math.atan2(course.hole.x - ball.x, -(course.hole.z - ball.z));
    if (putting) club = BAG[BAG.length - 1];
    else {
      club = clubFor(p.m - (p.d > 60 ? 4 : p.d * .35)); if (p.d < 38) club = BAG[surf === 'bunker' ? 12 : 11];
      if (surf === 'tee' && course.par > 3) club = BAG[0];
      if (p.d > reach(club) * 1.12 && course.par > 3) { // lay up along the fairway
        const go = reach(club) * 1.03; let bd = 1e9; const f = course.H.fairway; for (let i = 0; i < f.length - 1; i++) for (let k = 0; k <= 10; k++) { const x = mix(f[i][0], f[i + 1][0], k / 10), y = mix(f[i][1], f[i + 1][1], k / 10), e = Math.abs(Math.hypot(x - ball.x, y + ball.z) - go) + (y < -ball.z ? 500 : 0); if (e < bd) { bd = e; aim = Math.atan2(x - ball.x, y + ball.z); } }
      }
      if (surf === 'tee' && course.par > 3 && blocked(aim, Math.min(p.d, reach(club)))) { // trees across that line: the longest open shot along the hole
        const f = course.H.fairway; let bd = 1e9; for (let i = 0; i < f.length - 1; i++) for (let k = 0; k <= 10; k++) { const x = mix(f[i][0], f[i + 1][0], k / 10), y = mix(f[i][1], f[i + 1][1], k / 10), d = Math.hypot(x - ball.x, y + ball.z), a = Math.atan2(x - ball.x, y + ball.z), s = course.surface(x, -y), e = -y - ball.z; if (d < 90 || d > reach(BAG[0]) * 1.03 || e > 0 || blocked(a, d)) continue; const v = Math.hypot(course.hole.x - x, course.hole.z + y) + (s === 'fairway' || s === 'green' ? 0 : 25); if (v < bd) { bd = v; aim = a; club = d > reach(BAG[1]) ? BAG[0] : clubFor(d - 6); } }
      }
    }
    const f = fwd(); slope = [Math.atan(g[0] * f[0] + g[1] * f[1]) / DEG, Math.atan(g[0] * -f[1] + g[1] * f[0]) / DEG];
    man.setClub(club); man.set(0); man.look(0); look = 0; follow = 0; setClubUI(); placeMan(); if (putting) buildGrid();
    $('hs').textContent = 'Shot ' + (round.shots + 1); $('hud').classList.toggle('putt', putting); show('map', !putting); show('spin', !putting);
    if (quiet) return; setMode('aim'); $('hud').classList.remove('off'); snap = jump; tracer.material.uniforms.o.value = 0; refresh(); round.at = [ball.x, ball.z]; store(); teach();
  }
  function placeMan() { man.place(course, ball.x, ball.z, aim, W3.U.sunD.value, opt.left); const f = fwd(); W3.clearView(course, ball.x, ball.z, f[0], f[1]); }
  function setClubUI() {
    lie = lieFor(surf, club); const c = reach(club); $('cn').textContent = club.name.replace('Pitching wedge', 'Pitching').replace(' wedge', ' wedge'); $('cd').textContent = putting ? `to ${fmtFt(puttRange())}` : Math.round(c * YD) + ' yd';
    const pw = Math.round((lie.speed ** 2 - 1) * 100), side = slope[1] * (opt.left ? -1 : 1), bits = [Phys.SURF[surf].label + (pw < -1 && !putting ? ` ${pw}%` : '')]; if (!putting) { if (Math.abs(slope[0]) > 3) bits.push(slope[0] > 0 ? 'Uphill lie' : 'Downhill lie'); if (Math.abs(slope[1]) > 4) bits.push(slope[1] > 0 ? 'Drifts left' : 'Drifts right'); } void side; $('lie').textContent = bits.join(' · ');
  }
  const fmtFt = m => m * FT < 10 ? (m * FT).toFixed(1) + ' ft' : Math.round(m * FT) + ' ft';
  function puttRange() { const p = plays(), m = Math.max(.6, p.d + p.dh * 13) * (surf === 'green' ? 1.35 : 2.1); puttMax = [2, 4, 8, 14, 24, 40, 60].find(v => v >= m) || 60; return puttMax; }
  function pickClub(d) { if (mode !== 'aim') return; let i = BAG.indexOf(club) + d; const onG = surf === 'green'; if (sw || cutting || i < 0 || i >= BAG.length || onG) return; if (BAG[i].kind === 'putter' && surf !== 'fringe' && surf !== 'fairway') return; club = BAG[i]; putting = club.kind === 'putter'; if (putting) { scout = false; buildGrid(); } need = null; man.setClub(club); show('map', !putting); show('spin', !putting); setClubUI(); refresh(); Sfx.ui(); }

  /* ---------- prediction ---------- */
  function mkShot(p, extra) { return Object.assign({ club, power: p, aim, shape, height: high, lie, slopeUp: slope[0], slopeSide: -slope[1] }, extra); }
  const from = () => [ball.x, ball.y, ball.z];
  const guideAir = () => { const w = Object.create(course), f = fwd(), k = tour() ? 0 : course.wind[0] * f[0] + course.wind[1] * f[1]; w.wind = [f[0] * k, f[1] * k]; return w; };
  const SPAN = [.07, .12, .2, .34, .58]; let span = 1; const spanFor = n => n == null || putting ? 1 : SPAN.find(v => n <= v * .84) || 1;
  function solveNeed() { // calm-air power that finishes pin high
    const d = distPin(); if (putting) { const p = plays(); if (surf !== 'green') { const A = Math.atan2(course.hole.x - ball.x, -(course.hole.z - ball.z)); let a = .02, b = 1.08; for (let i = 0; i < 9; i++) { const m = (a + b) / 2, r = simulate(course, from(), { putt: puttSpeed(m * puttMax), aim: A }, { dt: .01 }); if (r.result !== 'holed' && Math.hypot(r.end[0] - ball.x, r.end[2] - ball.z) < d + .25) a = m; else b = m; } return b; } return clamp((Math.max(.3, p.d + p.dh * 13.5) + .25) / puttMax, .02, 1.08); }
    const so = shapeOffset(course, from(), mkShot(.8)); let a = .02, b = 1.1; const f = [(course.hole.x - ball.x) / d, (course.hole.z - ball.z) / d], air = guideAir(), run = p => { const r = simulate(air, from(), mkShot(p, { startOff: so }), { noTrees: 1, dt: .014 }); return r.result === 'water' ? r.carry : (r.end[0] - ball.x) * f[0] + (r.end[2] - ball.z) * f[1]; };
    if (run(1) < d * .97) return null; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (run(m) < d) a = m; else b = m; } return (a + b) / 2;
  }
  function refresh() {
    const p = plays(); if (putting) { $('dn').textContent = (p.d * FT < 10 ? (p.d * FT).toFixed(1) : Math.round(p.d * FT)); $('du').textContent = 'ft'; const i = Math.round(p.dh * 39.37); $('dp').textContent = Math.abs(i) < 1 ? 'Level' : `${Math.abs(i)} in ${i > 0 ? 'uphill' : 'downhill'}`; }
    else { $('dn').textContent = Math.round(p.d * YD); $('du').textContent = 'yd'; const m = Math.round(p.m * YD); $('dp').textContent = `Plays ${m}`; }
    const w = Math.hypot(...course.wind); $('wn').textContent = Math.round(w * 2.237); need = solveNeed(); span = spanFor(need); if (!putting && !sw) { const c = reach(club); $('cd').textContent = span < 1 ? `to ${Math.round(p.d * YD * span / need * .97)} yd` : Math.round(c * YD) + ' yd'; } dirty = true;
  }
  function preview(p) {
    if (putting) {
      const r = simulate(course, from(), { putt: puttSpeed(Math.max(.05, p * puttMax)), aim }, { dt: .01 }), n = r.path.length / 3, lim = tour() ? .9 : Math.max(1.2, distPin() * .62); let acc = 0, k = 0, px = ball.x, pz = ball.z, nx = 0; const gap = Math.max(.07, lim / 70);
      for (let i = 0; i < n && k < dotsN && acc < lim; i++) { const x = r.path[i * 3], y = r.path[i * 3 + 1], z = r.path[i * 3 + 2]; acc += Math.hypot(x - px, z - pz); px = x; pz = z; if (acc >= nx) { nx += gap; if (acc > .08) { dotP.set([x, y + .005, z], k * 3); k++; } } }
      dots.material.uniforms.n.value = 1; dotG.setDrawRange(0, k); dotG.attributes.position.needsUpdate = true; const f = fwd(), D = p * puttMax; pv = { x: ball.x + f[0] * D, z: ball.z + f[1] * D, d: D }; pv.y = course.height(pv.x, pv.z);
    } else {
      const so = shapeOffset(course, from(), mkShot(p)), r = simulate(guideAir(), from(), mkShot(p, { startOff: so }), { noTrees: 1, stopAtGround: 1, dt: .012 }), n = r.path.length / 3, k = Math.min(dotsN, n); for (let i = 0; i < k; i++) { const j = Math.min(n - 1, Math.floor(i / k * n)) * 3; dotP[i * 3] = r.path[j]; dotP[i * 3 + 1] = r.path[j + 1]; dotP[i * 3 + 2] = r.path[j + 2]; }
      dots.material.uniforms.n.value = k; dotG.setDrawRange(tour() ? 0 : 1, tour() ? Math.floor(k * .22) : k); dotG.attributes.position.needsUpdate = true; pv = { x: r.end[0], y: Math.max(.1, r.end[1]), z: r.end[2], d: r.carry, so };
    }
    dirty = false;
  }

  /* ---------- the swing ---------- */
  const BEAT = 820, pullMax = () => Math.min(vh * .25, 225);
  function ballScreen() { return W3.project(ball.x, ball.y, ball.z, vw, vh); }
  function down(e) {
    Sfx.start(); if (mode === 'fly') return endFly(); if (rc && rc.skip && rc.t > .3) { const q = rc.skip; rc.skip = null; q(); return; } if (mode === 'hit') { holdFast = true; return; } if (sw && e.isPrimary) { sw = null; man.set(0); } if (mode !== 'aim' || sw || cutting) return; // a new first finger means the last one was lost
    if (putting) show('tip', 0); const y = e.clientY, b = ballScreen(); try { $('gl').setPointerCapture(e.pointerId); } catch (_) { }
    if (!scout && y > b[1] - 46) sw = { id: e.pointerId, x0: e.clientX, y0: y, max: clamp((vh - 14 - y) / 1.1, 70, pullMax()), pts: [[e.clientX, y, e.timeStamp]], st: 'back', p: 0, beat0: 0, nb: 0 };
    else sw = { id: e.pointerId, st: 'aim', x: e.clientX, y, a: aim, moved: 0 };
  }
  function move(e) {
    if (!sw || e.pointerId !== sw.id) return; e.preventDefault();
    if (sw.st === 'aim') { const dx = e.clientX - sw.x; sw.moved += Math.abs(dx); sw.x = e.clientX; const k = putting ? .055 : scout ? .035 : .075; aim += dx * k * DEG * (390 / Math.min(vw, 620)); if (Math.abs(dx) > 0) { placeMan(); dirty = true; } return; }
    for (const q of e.getCoalescedEvents ? (e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) : [e]) feel(q.clientX, q.clientY, q.timeStamp);
  }
  function feel(x, y, t) {
    const s = sw; if (!s || s.st === 'done') return; const P = s.pts; P.push([x, y, t]); const dy = y - s.y0, p = clamp((dy - 6) / s.max, 0, span < 1 ? 1 : 1.1);
    let i = P.length - 1; while (i > 0 && t - P[i - 1][2] < 45) i--; i = Math.min(i, P.length - 2); const v = (P[i][1] - y) / Math.max(4, t - P[i][2]); // upward px per ms
    if (s.st === 'back') {
      if (v > (putting ? .16 : clamp(s.p * s.max / 300, .14, .42)) && s.p > .012 && p < s.p - .015) { let k = P.length - 1, top = P[k]; for (; k >= 0 && t - P[k][2] < 170; k--) if (P[k][1] >= top[1]) top = P[k]; s.st = 'down'; s.top = top; s.pow = clamp((top[1] - s.y0 - 6) / s.max, 0, span < 1 ? 1 : 1.1); if (s.pow < .012) { s.st = 'back'; return; } }
      else { if (Math.floor(p * 10) !== Math.floor(s.p * 10)) buzz(4); if (p !== s.p) { s.p = p; dirty = true; } if (!s.beat0 && p > .05) s.beat0 = performance.now(); }
    } else if (s.st === 'down') { s.p2 = p; if (v < .03 && t - s.top[2] > 260) { s.st = 'back'; s.p = p; dirty = true; } }
    if (s.st === 'down' && y <= s.y0 + 4) { const q = P[P.length - 2], f = q[1] > y ? clamp((q[1] - s.y0) / (q[1] - y), 0, 1) : 1; strike(mix(q[2], t, f), mix(q[0], x, f), Math.min(y, s.y0)); }
  }
  function up(e) {
    holdFast = false; if (!sw || e.pointerId !== sw.id) return; const s = sw;
    if (s.st === 'aim') { sw = null; if (s.moved > 2) refresh(); else if (scout) toggleScout(); return; }
    if (e.type !== 'pointercancel') feel(e.clientX, e.clientY, e.timeStamp);
    if (sw && s.st === 'down') { const P = s.pts, a = s.top, b = P[P.length - 1], v = (a[1] - b[1]) / Math.max(8, b[2] - a[2]); if (e.type !== 'pointercancel' && a[1] - b[1] > (a[1] - s.y0) * .3) { const dt = (b[1] - s.y0) / Math.max(.1, v); strike(b[2] + dt, b[0] + (b[0] - a[0]) / Math.max(8, b[2] - a[2]) * dt, s.y0); return; } }
    if (sw === s) { if (s.p > .05) toast('', 'Flick up through the ball to swing', 1.6); sw = null; man.set(0); refresh(); }
  }
  function strike(t, x, y) {
    const s = sw; s.st = 'done'; sw = null; const pow = Math.max(.008, s.pow * span), dyy = Math.max(10, s.top[1] - y), th = Math.atan2(x - s.top[0], dyy) / DEG, easy = !tour(), wm = lie.win * (pow > 1 ? 1 - (pow - 1) * 5 : 1);
    let q = 2, e = 0, dir = 0, curve = 0, st = { speed: 1, la: 1, spin: 1 }, word = 'Pure', sub = [], sim;
    if (putting) {
      const o = Math.max(0, Math.abs(th) - (easy ? 5 : 2.5)); dir = Math.sign(th) * Math.min(easy ? 1.6 : 3, o * (easy ? .07 : .16)); word = ''; if (Math.abs(dir) > .25) sub.push(`${dir > 0 ? 'Pushed' : 'Pulled'} ${Math.abs(dir).toFixed(1)}°`);
      sim = simulate(course, from(), { putt: puttSpeed(Math.max(.04, pow * puttMax)), aim, dirErr: dir });
    } else {
      const T0 = beatT(pow), ph = (t - (s.beat0 || t) - 22) % T0; e = ph > T0 / 2 ? ph - T0 : ph; if (t - (s.beat0 || t) < T0 * .5) e = -T0 * .3;
      const w1 = (easy ? 78 : 44) * wm, w2 = (easy ? 160 : 98) * wm, ae = Math.abs(e);
      if (ae > w2) { q = 0; if (e < 0) { st = { speed: .93, la: .55, spin: .75 }; word = 'Thin'; sub.push('Early on the beat'); } else { st = { speed: .84, la: 1.06, spin: .7 }; word = 'Fat'; sub.push('Late on the beat'); } }
      else if (ae > w1) { q = 1; st.speed = .985; word = 'Solid'; sub.push(e < 0 ? 'A touch early' : 'A touch late'); }
      const o = Math.max(0, Math.abs(th) - (easy ? 6 : 3.5)); dir = Math.sign(th) * Math.min(easy ? 8 : 13, o * (easy ? .22 : .38)) * lie.err + Math.sign(e) * clamp((ae - w1) / 100, 0, 2) * (easy ? .8 : 1.5) * lie.err * (opt.left ? -1 : 1); curve = dir * 1.1;
      if (Math.abs(dir) > .5) { sub.push(`${Math.abs(dir).toFixed(1)}° ${dir > 0 ? 'right' : 'left'}`); if (q === 2) word = Math.abs(dir) > 2.5 ? (dir > 0 ? 'Pushed' : 'Pulled') : 'Pure'; if (Math.abs(dir) > 2.5) q = Math.min(q, 1); }
      sim = simulate(course, from(), mkShot(pow, { startOff: shapeOffset(course, from(), mkShot(pow)), dirErr: dir, curve, strike: st })); round.swings++; if (q === 2) round.pure++;
    }
    lastRes = { e, dir, q, th, pow }; fire(sim, q, pow, word, sub, s);
  }
  const beatT = p => BEAT * (p > 1 ? 1 - (p - 1) * 1.6 : 1);
  function fire(sim, q, pow, word, sub, s) {
    hideAids(); round.shots++; if (taught < 9) { taught++; } show('tip', 0); $('hud').classList.add('off'); scout = false; setMode('hit'); follow = .001; holdFast = false;
    const land = sim.events.find(v => /bounce|splash|slam|land|trunk/.test(v.type)), H = course.hole, near = land ? Math.hypot(land.x - H.x, land.z - H.z) : 99, f = fwd(); let min = 99, minT = 0; for (let i = 0; i < sim.path.length; i += 3) { const d = Math.hypot(sim.path[i] - H.x, sim.path[i + 2] - H.z); if (d < min) { min = d; minT = i / 180; } }
    pb = { sim, t: 0, ei: 0, q, pow, tl: land ? land.t : 0, pin: !putting && sim.carry > 60 && near < 15 && sim.result !== 'water', min, minT, from: [ball.x, ball.y, ball.z], f, done: false, start: distPin(), ring: s ? { t: performance.now(), q } : null, camUp: 0 };
    if (pb.pin) pb.cam = pinCam(sim, land, f);
    { // keep the outcome now, so closing the page mid-flight cannot replay the shot
      const w = sim.result === 'water', E = w ? dropSpot(sim, pb.from) : sim.result === 'holed' ? [H.x + .15, H.z] : clearStand(sim.end[0], sim.end[2]); store({ shots: round.shots + (w ? 1 : sim.result === 'holed' ? -1 : 0), at: [E[0], E[1]] }); }
    Sfx.hit(club.kind, pow, q); buzz(q === 2 ? [18, 30, 12] : q ? 20 : [10, 20, 40]); if (!calmUI) { shake = putting ? 0 : (.35 + pow * .65) * (q === 2 ? 1 : .7); punch = putting ? 0 : q === 2 ? 1 : .5; slowmo = !putting && q === 2 && pow > .5 ? .06 : 1; }
    tracer.material.uniforms.c.value.set(q === 2 ? '#f2c95c' : q ? '#ffffff' : '#ff8a6b'); tracer.material.uniforms.o.value = putting ? 0 : 1;
    if (!putting) { toast(word, sub.join(', '), 1.5, q === 2 ? 'gold' : q ? '' : 'bad'); const c = surf === 'bunker' ? '#f3dfb0' : surf === 'tee' ? '#8bbf55' : '#6f9a45'; burst(ball.x, ball.y, ball.z, surf === 'bunker' ? 130 : club.kind === 'wood' ? 12 : 34, c, 1.3, surf === 'bunker' ? 4 : 2.6, .028, [f[0] * 2.6, f[1] * 2.6]); const L = sim.launch; $('stats').innerHTML = [['Ball mph', Math.round(L.speed * 2.237)], ['Launch', L.la.toFixed(1) + '°'], ['Spin rpm', Math.round(L.rpm / 10) * 10], ['Apex ft', Math.round(sim.apex * FT)], ['Carry yd', Math.round(sim.carry * YD)]].map(v => `<div><b>${v[1]}</b><i>${v[0]}</i></div>`).join(''); show('stats', pow > .15); }
    else if (sub.length) toast('', sub.join(', '), 1.4);
  }

  function pinCam(sim, land, f) { // a spot that sees the landing, the roll and the flag, and that the ball never crosses
    const H = course.hole, E = sim.end, mx = (E[0] + H.x) / 2, mz = (E[2] + H.z) / 2, sep = Math.max(Math.hypot(E[0] - H.x, E[2] - H.z), .7 * Math.hypot(land.x - H.x, land.z - H.z)), P = sim.path, i0 = Math.max(0, (land.t - .9) * 60 | 0); let best = -1e9, out = null;
    for (const D of [8 + sep * .8, 11 + sep, 15 + sep * 1.3]) for (let k = 0; k < 20; k++) { const a = k / 20 * 6.283, x = mx + Math.cos(a) * D, z = mz + Math.sin(a) * D, g = course.height(x, z); if (g < .3) continue; if (course.stand && course.stand.has(x, z, 2)) continue; const y = Math.max(g + 1.7, H.y + 2.1 + D * .06); let m = 99, block = 0; for (let i = i0; i < P.length / 3; i += 4) m = Math.min(m, Math.hypot(P[i * 3] - x, P[i * 3 + 2] - z)); if (m < 4) continue; for (let q = 1; q < 8; q++) if (course.stand && course.stand.has(mix(x, mx, q / 8), mix(z, mz, q / 8), .5) || course.height(mix(x, mx, q / 8), mix(z, mz, q / 8)) > mix(y, H.y, q / 8) + .1) block++; for (const t of course.trees) { const ex = mx - x, ez = mz - z, l = Math.hypot(ex, ez), u = ((t.x - x) * ex + (t.z - z) * ez) / l; if (u > -3 && u < l && Math.abs((t.x - x) * ez - (t.z - z) * ex) / l < t.r) block += 3; }
      const c = Math.cos(a) * f[0] + Math.sin(a) * f[1], sc = -block * 4 - Math.abs(c - .35) * 2.2 - (D - 8 - sep * .8) * .06 - Math.abs((E[0] - H.x) * Math.sin(a) - (E[2] - H.z) * Math.cos(a)) / D * 5 / Math.min(1.4, cam.aspect * 1.6) - Math.max(0, g - H.y - 1.5) * .6; if (sc > best) { best = sc; out = { x, y, z, mx, mz, D, sep }; } }
    return out;
  }
  const at = (t, o) => { const p = pb.sim.path, n = p.length / 3 - 1, i = clamp(t * 60, 0, n), k = Math.min(n - 1, i | 0), f = i - k; if (n < 1) return o.set(p[0], p[1], p[2]); return o.set(mix(p[k * 3], p[k * 3 + 3], f), mix(p[k * 3 + 1], p[k * 3 + 4], f), mix(p[k * 3 + 2], p[k * 3 + 5], f)); };
  const vB = new T.Vector3(), vO = new T.Vector3(), vL = new T.Vector3(), qR = new T.Quaternion(), vX = new T.Vector3();
  function playback(dt) {
    slowmo += (1 - slowmo) * Math.min(1, dt * 7); let rate = putting ? 1 : pb.t < pb.tl ? 1.2 : 1.1; const S = pb.sim, H = course.hole; drama = false;
    at(pb.t, vO); if (!holdFast && pb.min < .45 && pb.minT > pb.t - .1 && pb.minT - pb.t < (putting ? .9 : .8) && pb.t > .5 && Math.hypot(vO.x - H.x, vO.z - H.z) < (putting ? 1.3 : 3)) { rate = .42; drama = true; }
    if (holdFast && tMode > .4) rate = 3.2; pb.t = Math.min(S.time + .02, pb.t + dt * rate * slowmo); at(pb.t, vB);
    const dx = vB.x - vO.x, dz = vB.z - vO.z, l = Math.hypot(dx, dz); if (l > 1e-5) { vX.set(dz / l, 0, -dx / l); const air = pb.t < pb.tl; qR.setFromAxisAngle(air ? vX.negate() : vX, Math.min(1.1, l / R * (air ? .12 : 1))); ballM.quaternion.premultiply(qR); }
    ball.x = vB.x; ball.y = vB.y; ball.z = vB.z;
    while (pb.ei < S.events.length && S.events[pb.ei].t <= pb.t) { const v = S.events[pb.ei++]; const vol = v.v || 0;
      if (v.type === 'bounce') { if (vol > .6) { Sfx.bounce(v.surface, vol); if (v.surface === 'bunker') { burst(v.x, v.y, v.z, 80, '#ecd9b4', 1.3, 3.2, .035); burst(v.x, v.y, v.z, 14, '#e6d5b8', .7, 1.4, .16); buzz(25); } else if (vol > 4) { burst(v.x, v.y, v.z, 10, v.surface === 'green' ? '#8fcf62' : '#7a9c48', .9, 1.6, .035); buzz(8); } } }
      else if (v.type === 'splash') { Sfx.splash(); buzz([30, 40, 30]); burst(v.x, .05, v.z, 130, '#dfeef0', 1.5, 7, .07); burst(v.x, .05, v.z, 90, '#f4feff', 3.2, 3.6, .05); ripple(v.x, v.z); } else if (v.type === 'leaf') { Sfx.leaf(); burst(v.x, v.y, v.z, 14, '#5d8f4a', 1.6, .8, .1); } else if (v.type === 'trunk') { Sfx.trunk(); buzz(30); }
      else if (v.type === 'pin') { Sfx.pin(); buzz(30); if (!calmUI) shake = .3; toast('Off the pin', '', 1.2, 'gold'); } else if (v.type === 'lip') { Sfx.lip(); Sfx.ooh(); buzz([12, 30, 12]); toast('Lip out', '', 1.3); } else if (v.type === 'drop' || v.type === 'slam') { pb.t = S.time + .02; }
    }
    if (!putting && !pb.planted && pb.t > Math.min(1.2, pb.tl * .5) && Math.hypot(S.end[0] - pb.from[0], S.end[2] - pb.from[2]) > 24 && S.result === 'rest') { pb.planted = 1; W3.plant(course, S.end[0], S.end[2]); }
    if (pb.t >= S.time && !pb.done) { pb.done = true; settle(); }
  }
  let drama = false;
  /* ---------- the camera turns to the golfer after a shot worth reacting to ---------- */
  let rc = null; const unreact = () => { rc = null; $('toast').classList.remove('up'); man.play(null); };
  function react(name, skip) {
    const m = man.root.position, f = opt.left ? -1 : 1, lx = -.8, ca = Math.cos(aim), sa = Math.sin(aim), W = (x, z) => [m.x + x * f * ca - z * sa, m.z + x * f * sa + z * ca], S = W3.U.sunD.value, body = W(lx, 0); let bs = -1e9, B = null;
    for (const a of [.35, -.2, .9, -.75, 1.4, -1.3, 2.2, 3.1]) { const p = W(lx + Math.cos(a) * 4.7, -Math.sin(a) * 4.7), dx = (p[0] - body[0]) / 4.7, dz = (p[1] - body[1]) / 4.7, lit = dx * S.x + dz * S.z; let q = -Math.abs(a - .35) * .35 - Math.abs(lit - .35) * .9; if (course.height(p[0], p[1]) < .1 || Math.abs(course.height(p[0], p[1]) - m.y) > 1.6) q -= 3; for (const t of course.trees) for (let i = 1; i < 6; i++) if (Math.hypot(t.x - body[0] - dx * i, t.z - body[1] - dz * i) < Math.min(t.r, 2.2)) q -= 2; for (const t of course.bushes) if (Math.hypot(t.x - body[0] - dx * 3.4, t.z - body[1] - dz * 3.4) < 2.4) q -= 1.5; if (q > bs) { bs = q; B = { a, p, body }; } }
    cut(() => { $('toast').classList.add('up'); rc = { ...B, t: 0, skip }; man.show(true); man.play(name, { yaw: Math.PI / 2 + B.a, x: lx, cut: 1 }); snap = true; });
  }
  function clearStand(x, z) { const s = course.stand; return s && s.has(x, z, .7) ? [...s.at(s.uv(x, z)[0], -2.2), true] : [x, z, false]; }
  function settle() {
    const S = pb.sim, H = course.hole; ball.x = S.end[0]; ball.z = S.end[2]; ball.y = S.end[1]; const from_ = pb.from, tot = Math.hypot(ball.x - from_[0], ball.z - from_[2]);
    if (S.result === 'holed') return holeOut();
    if (S.result === 'water') { round.shots++; toast(course.sd.marsh(S.end[0], -S.end[2]) > 0 ? 'In the marsh' : 'Splash', 'Penalty stroke, taking a drop', 2.2, 'bad'); Sfx.sad(); ballM.visible = false; later(.35, () => react('no')); later(3.1, () => { unreact(); snap = true; const q = dropSpot(S, from_); ball.x = q[0]; ball.z = q[1]; ball.y = course.height(q[0], q[1]) + R; tracer.material.uniforms.o.value = 0; finish(); }); return; }
    const cs = clearStand(ball.x, ball.z), relief = cs[2]; if (relief) { ball.x = cs[0]; ball.z = cs[1]; ball.y = course.height(ball.x, ball.z) + R; }
    const s = course.surface(ball.x, ball.z), d = distPin(); if (round.shots === 1 && course.par > 3 && s === 'fairway') round.drive = Math.max(round.drive, Math.round(tot * YD));
    if (round.shots === 1 && course.par === 3 && s === 'green') round.close = Math.round(d * FT * 10) / 10;
    if (s === 'green' && d < (tour() ? .3 : .45) && round.shots < course.par + 6) { toast('Tap-in', '', 1.1); later(.7, tapIn); return; }
    if (putting) toast('', fmtFt(d) + ' left', 1.3); else { toast(s === 'green' ? fmtFt(d) : Math.round(tot * YD) + ' yd', s === 'green' ? 'On the green' : relief ? 'Free relief from the grandstand' : `${Phys.SURF[s].label}, ${Math.round(d * YD)} yd left`, 1.9, s === 'green' && d < 5 ? 'gold' : ''); if (s === 'green' && !['green', 'fringe'].includes(surf)) { Sfx.clap(d < 5 ? 34 : 14); W3.applaud(d < 5 ? .85 : .4, d < 1.5 ? .4 : 0); if (d < 4) Sfx.chime(3); } }
    if (!putting && s === 'green' && d < 2.6 && tot > 45) { let once = 0; const go = () => { if (once) return; if (cutting) { later(.2, go); return; } once = 1; cut(() => { unreact(); finish(); }); }; later(1.7, () => react('pump', go)); later(4.6, go); return; }
    later(putting ? 1.05 : 1.9, finish);
  }
  function finish() { if (round.shots >= course.par + 6) { toast('Picked up', 'On to the next', 1.6, 'bad'); later(1.7, () => endHole(true)); return; } show('stats', 0); ballM.visible = true; pb = null; address(false); }
  function dropSpot(S, fr) { // last dry ground the ball crossed
    let x = fr[0], z = fr[2]; const p = S.path, ok = (a, b) => course.height(a, b) > .5 && course.sd.land(a, -b) > 4 && !/bunker|water|path/.test(course.surface(a, b)); let hit = false; for (let i = p.length - 3; i >= 0; i -= 3) if (ok(p[i], p[i + 2])) { x = p[i]; z = p[i + 2]; hit = true; break; }
    if (course.drop && (!hit || Math.hypot(x - course.tee.x, z - course.tee.z) < 60)) { x = course.drop[0]; z = -course.drop[1]; } if (!ok(x, z)) { x = fr[0]; z = fr[2]; }
    for (const t of course.trees) { const d = Math.hypot(t.x - x, t.z - z); if (d < 2) { x += (x - t.x) / (d + .01) * 2; z += (z - t.z) / (d + .01) * 2; } } return [x, z];
  }
  function tapIn() { round.shots++; const H = course.hole, d = distPin(), a = Math.atan2(H.x - ball.x, -(H.z - ball.z)), n = Math.max(6, Math.round(d * 90)), path = [], x = ball.x, z = ball.z; for (let i = 0; i <= n; i++) { const X = mix(x, H.x, i / n), Z = mix(z, H.z, i / n); path.push(X, course.height(X, Z) + R, Z); } Sfx.hit('putter', .1, 2); pb = { sim: { path, events: [], time: n / 60, result: 'holed', end: [H.x, H.y + R, H.z], carry: 0 }, t: 0, ei: 0, tl: 0, min: 9, minT: 0, from: [x, 0, z], f: [Math.sin(a), -Math.cos(a)], done: false }; putting = true; }
  function holeOut() {
    const H = course.hole, s = round.shots, n = s - course.par; if (s === 1 && course.par === 3) round.close = 0; setMode('drop'); ball.vx = ball.x; ball.vz = ball.z; Sfx.cup(); buzz([15, 40, 15, 40, 25]); show('stats', 0);
    const name = s === 1 ? 'Ace!' : n <= -3 ? 'Albatross' : ({ '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double' })[n] || '+' + n; toast(name, pb.start > 8 && pb.sim.carry > 5 ? `Holed from ${Math.round(pb.start * YD)} yd` : '', 2.6, n < 0 ? 'gold' : '');
    if (n < 1 || s === 1) { Sfx.chime(n < 0 ? 6 : 3); Sfx.clap(n < 0 ? 90 : 30); W3.applaud(n < 0 ? 1 : .6, n <= -2 || s === 1 ? .8 : n < 0 ? .35 : 0); }
    void H; let once = 0; const go = () => { if (!once++) endHole(false); }; later(1.15, () => react(n <= -2 || s === 1 ? 'big' : n < 0 ? 'pump' : n === 0 ? 'wave' : n === 1 ? 'shrug' : 'no', go)); later(n < 0 ? 5 : 4.2, go);
  }
  const rel = n => n === 0 ? 'Even' : n > 0 ? '+' + n : '−' + -n;
  function endHole(pick) {
    if (pick) round.shots = Math.min(round.shots, course.par + 6);
    round.scores.push({ s: round.shots, p: course.par, pick }); round.at = null; round.hole++; round.shots = 0; const { a, b } = round, last = round.hole > b, tot = round.scores.reduce((a, h) => a + h.s, 0), n = round.scores.reduce((a, h) => a + h.s - h.p, 0); hideAids(); setMode('card'); pb = null; $('hud').classList.add('off'); show('stats', 0); show('tip', 0);
    let msg = ''; if (last) { round.done = true; rounds++; const k = bestKey(round), dk = dayKey(a, b, round.tee | 0), old = best[k]; if (old == null || n < old) { best[k] = n; msg = old == null ? '' : 'New best round'; } if (round.drive > (best.drive || 0)) best.drive = round.drive; if (round.close != null && round.close < (best.close ?? 1e9)) best.close = round.close; if (round.kind === 'daily' && round.day === today()) { if (best.day !== round.day) { for (const q in best) if (/^day/.test(q)) delete best[q]; best.day = round.day; } best[dk] = best[dk] == null ? n : Math.min(best[dk], n); } }
    const nx = Course.HOLES[round.hole]; $('ch').textContent = last ? rel(n) : `${rel(n)} thru ${round.scores.length}`; $('cp').textContent = last ? `${nameOf(a, b)}: ${tot} strokes, par ${parOf(a, b)}${msg ? '. ' + msg + '!' : ''}` : `Next: hole ${nx.n}, par ${nx.par}, ${Course.TEES[round.hole][round.tee | 0][2]} yards.`;
    $('ct').innerHTML = card(last) + (last ? `<div class="kv"><span><b>${round.drive ? round.drive + ' yd' : '–'}</b>Best drive</span><span><b>${round.close === 0 ? 'Holed' : round.close != null ? round.close + ' ft' : '–'}</b>Par 3 tee shot</span><span><b>${round.swings ? Math.round(round.pure / round.swings * 100) + '%' : '–'}</b>Pure strikes</span></div>` : '');
    $('next').textContent = last ? 'Play again' : 'Next hole'; if (!last) Course.load(round.hole).catch(() => { }); show('fin', last); show('card', 1); if (last) { Sfx.chime(n <= 0 ? 6 : 3); Sfx.clap(60); } store();
  }
  function card(all) { // one table for each nine; between holes only the nine being played
    const { a, b, scores } = round, out = [], at_ = round.hole - 1; for (const [p, q, t] of [[0, 8, 'Out'], [9, 17, 'In']]) { const f = Math.max(a, p), l = Math.min(b, q); if (f > l || !all && (at_ < f || at_ > l)) continue; const H = Course.HOLES.slice(f, l + 1), S = H.map((h, i) => scores[f + i - a]), sum = S.reduce((v, h) => v + (h ? h.s : 0), 0), end = a < 9 && b > 8 ? t : 'Total';
      out.push(`<table class="${H.length > 5 ? 'nine' : ''}"><tr><th>Hole</th>${H.map(h => `<th>${h.n}</th>`).join('')}<th>${end}</th></tr><tr><td>Par</td>${H.map(h => `<td>${h.par}</td>`).join('')}<td>${H.reduce((v, h) => v + h.par, 0)}</td></tr><tr><td>You</td>${S.map(h => { if (!h) return '<td>–</td>'; const d = h.s - h.p; return `<td><b class="${d < 0 ? 'u' : d > 0 ? 'o' : ''}">${h.s}</b></td>`; }).join('')}<td><b>${sum}</b></td></tr></table>`); } return out.join('');
  }
  function toast(a, b, t, cls) { const e = $('toast'); e.className = (cls || '') + (rc ? ' up' : ''); e.children[0].textContent = a; e.children[1].textContent = b; void e.offsetWidth; e.classList.add('on'); toastT = t || 1.6; } let toastT = 0;
  function teach() { let m = ''; if (putting) m = (save.pt || 0) < 2 ? 'Beads roll downhill. Drag to aim, pull back for pace' : ''; else if (taught < 3) m = ['Put your thumb on the ball and pull down', 'Flick up when the white ring meets the ball', 'Drag the view to aim. Crosswind is not in the guide'][taught]; if (putting) save.pt = (save.pt || 0) + 1; $('tip').firstChild.textContent = m; $('tip').classList.toggle('putt', putting); show('tip', !!m); }
  $('tip').addEventListener('click', () => { if (putting) save.pt = 2; else taught = Math.max(taught, 3); show('tip', 0); store(); Sfx.ui(); }); // a tap puts the tips away for good

  /* ---------- camera ---------- */
  const cp = new T.Vector3(0, 30, 60), cl = new T.Vector3(), tp = new T.Vector3(), tl = new T.Vector3(); let fov = 56, tf = 56, snap = true;
  const ground = (v, h) => { v.y = Math.max(v.y, course.height(v.x, v.z) + h, .5); };
  let nearCam = false; function avoid(v) { // come in closer when a tree stands at the camera or between it and the ball
    const hit = q => { for (let i = 0; i <= 6; i++) { const u = q * (1 - i / 7), x = mix(ball.x, v.x, u), y = mix(ball.y, v.y, u), z = mix(ball.z, v.z, u); for (const t of course.trees) { const d = Math.hypot(t.x - x, t.z - z); if (d < t.trunk + .5 && y < t.y + t.cy || d < t.r + (i ? -.4 : .8) && Math.abs(y - t.y - t.cy) < t.ch + (i ? 0 : .6)) return true; } } return false; };
    nearCam = false; for (const q of [1, .75, .5, .32]) if (!hit(q) || q === .32) { nearCam = q < 1; v.set(mix(ball.x, v.x, q), mix(ball.y, v.y, q), mix(ball.z, v.z, q)); return; }
  }
  function addressCam(o = ball) { const f = fwd(), d = o === ball ? distPin() : 99, b = putting ? 2.5 + Math.min(2.4, d * .13) : 4.5 + clamp((club.len - .95) * 6, 0, 1.15), h = putting ? 1.15 + Math.min(1.5, d * .085) : 1.72; tf = 56; tp.set(o.x - f[0] * b, o.y + h, o.z - f[1] * b); const y0 = tp.y; ground(tp, .9); void y0; const p = Math.atan2(tp.y - o.y, b) - Math.atan(.3 * Math.tan(tf / 2 * DEG)); tl.set(tp.x + f[0] * 20, tp.y - Math.tan(p) * 20, tp.z + f[1] * 20); if (sw && sw.st !== 'aim' && !calmUI) { const k = sw.p || 0; tp.x -= f[0] * k * .35; tp.z -= f[1] * k * .35; tf = 56 - k * 2.5; } }
  function camera(dt) {
    let k = 5; const f = fwd(), H = course.hole;
    if (rc) { rc.t += dt; const b = rc.body, p = rc.p, e = 1 - .16 * ss(0, 4.5, rc.t), y = man.root.position.y, sw_ = Math.sin(rc.t * .5) * .10; tp.set(mix(b[0], p[0], e) + sw_ * (p[1] - b[1]) * .2, y + 1.36, mix(b[1], p[1], e) - sw_ * (p[0] - b[0]) * .2); ground(tp, .7); tl.set(b[0], y + (mode === 'card' ? .62 : 1.04), b[1]); tf = mode === 'card' ? 40 : 33; k = mode === 'card' ? 2 : 12; }
    else if (mode === 'home') { const a = Math.sin(tMode * .13) * .16, s = Math.sin(a), c = Math.cos(a), bx = -f[0] * c - f[1] * s, bz = -f[1] * c + f[0] * s, w = clamp(cam.aspect, .4, 1.8), D = 6.2, sh = mix(.62, .1, ss(.5, 1.5, w)); tp.set(ball.x + bx * D + f[1] * sh, ball.y + 1.35, ball.z + bz * D - f[0] * sh); { const q = mix(.25, -3.2, ss(.5, 1.5, w)); tl.set(ball.x + f[0] * 12 - f[1] * q, ball.y + mix(.05, 1.9, ss(.5, 1.5, w)), ball.z + f[1] * 12 + f[0] * q); } ground(tp, .7); tf = 50; k = 3; }
    else if (mode === 'fly' || mode === 'wait') { const TX = course.tee.x, TY = -course.tee.z, F = [[TX, TY - 16], ...course.H.fairway.filter(p => p[1] > TY + 40), [H.x, -H.z]], u = clamp(tMode / 5.6, 0, 1), e = u * u * (3 - 2 * u), at_ = v => { v = clamp(v, 0, 1) * (F.length - 1); const i = Math.min(F.length - 2, v | 0), q = v - i; return [mix(F[i][0], F[i + 1][0], q), mix(F[i][1], F[i + 1][1], q)]; }, a = at_(e * .86), b = at_(e * .86 + .24); tp.set(a[0], 0, -a[1] + 10); tp.y = Math.max(0, course.height(a[0], -a[1])) + mix(9, 22, Math.sin(u * 3.14)); for (const t of course.trees) { const d = Math.hypot(t.x - tp.x, t.z - tp.z) - t.r; if (d < 9) tp.y = Math.max(tp.y, mix(tp.y, t.y + t.h + 3, 1 - ss(1, 9, d))); } tl.set(b[0], Math.max(2, course.height(b[0], -b[1])) + 1, -b[1] - 8); tf = 58; k = tMode < .1 ? 99 : 3; if (tMode > 6 && mode === 'fly') endFly(); }
    else if (mode === 'aim') { if (scout && pv) { const d = clamp(pv.d * .22, 16, 42); tp.set(pv.x - f[0] * d, pv.y + d * .8, pv.z - f[1] * d); tl.set(pv.x + f[0] * d * .2, pv.y, pv.z + f[1] * d * .2); ground(tp, 5); tf = 56; k = 4; } else { addressCam(); k = sw ? 9 : 5; } }
    else if (pb && (mode === 'hit' || mode === 'drop')) {
      const S = pb.sim, F = pb.f;
      if (putting) { const d = Math.hypot(ball.x - H.x, ball.z - H.z), b = clamp(1.4 + d * .3, 1.7, 4.2); tp.set(ball.x - F[0] * b, ball.y + .7 + b * .28, ball.z - F[1] * b); tl.set(mix(ball.x, H.x, .5), ball.y, mix(ball.z, H.z, .5)); tf = drama || mode === 'drop' ? 42 : 52; k = tMode < .35 ? .8 : 2.6; ground(tp, .5); }
      else if (pb.cam && pb.t > pb.tl - .85) { const c = pb.cam; if (!pb.cutIn) { pb.cutIn = 1; snap = true; } tp.set(c.x, c.y, c.z); const u = ss(pb.tl - .85, pb.tl + .1, pb.t), dw = Math.hypot(ball.x - H.x, ball.z - H.z), vx = H.x - tp.x, vz = H.z - tp.z, vl = Math.hypot(vx, vz), lat = Math.abs((ball.x - tp.x) * vz - (ball.z - tp.z) * vx) / vl, dd = Math.hypot(ball.x - tp.x, ball.z - tp.z), m = clamp((.5 * cam.aspect * dd - 1.2) / (lat + .01), 0, .5), bx = mix(ball.x, H.x, m), bz = mix(ball.z, H.z, m), by = mix(ball.y, H.y, m); tl.set(mix(ball.x, bx, .35 + .65 * u), mix(ball.y, by + .15, .35 + .65 * u), mix(ball.z, bz, .35 + .65 * u)); const d = tp.distanceTo(tl), al = Math.abs(dd - vl); tf = clamp(2 * Math.atan(Math.max((lat * .55 + 1.1) / cam.aspect, al * .16 + 1.2) / Math.min(d, vl)) / DEG, drama ? 17 : 22, 56); k = 9; }
      else if (pb.t < .95 && pb.pow > .45 || pb.t < .5 && pb.pow > .25 || pb.t < .25) { addressCam({ x: pb.from[0], y: pb.from[1], z: pb.from[2] }); { const bx = ball.x - tp.x, bz = ball.z - tp.z, u = 20 / Math.max(6, Math.hypot(bx, bz)), w = ss(.15, .8, pb.t) * .55; tl.set(mix(tl.x, tp.x + bx * u, w), mix(tl.y, tp.y + (ball.y - tp.y) * u, w), mix(tl.z, tp.z + bz * u, w)); } k = 5; }
      else { const lag = clamp(pb.pow * 1.25, .35, 1.15), grd = pb.t > pb.tl, b = grd ? 6.5 : mix(4, 10, pb.pow), t0 = Math.max(0, pb.t - (grd ? lag * Math.max(0, 1 - (pb.t - pb.tl) * .5) : lag)); at(t0, vL); tp.set(vL.x - F[0] * b, vL.y + (grd ? 2.7 : 2.2 + 2 * pb.pow), vL.z - F[1] * b); avoid(tp); let nr = 0; if (grd && Math.hypot(ball.x - H.x, ball.z - H.z) < 14) { const vx = H.x - cp.x, vz = H.z - cp.z, vl = Math.hypot(vx, vz) + .01, lat = Math.abs((ball.x - cp.x) * vz - (ball.z - cp.z) * vx) / vl; nr = clamp((.36 * cam.aspect * Math.hypot(ball.x - cp.x, ball.z - cp.z) - .5) / (lat + .01), 0, .35); } tl.set(mix(ball.x, H.x, nr), mix(ball.y + .3, H.y, nr), mix(ball.z, H.z, nr)); if (S.result === 'water' && pb.t > pb.tl - .8) tp.y += 3; ground(tp, nearCam ? 1 : 2); tf = grd ? 50 : 58; k = grd ? 3.2 : 3.6; }
    } else if (mode === 'card') { tp.set(H.x + Math.cos(tMode * .12 + 1) * 17, H.y + 7, H.z + Math.sin(tMode * .12 + 1) * 17); tl.set(H.x, H.y + 1, H.z); ground(tp, 4); k = 1.6; }
    if (snap) { cp.copy(tp); cl.copy(tl); fov = tf; snap = false; } else { const a = 1 - Math.exp(-k * dt), b = 1 - Math.exp(-Math.min(k * 1.7, 14) * dt); cp.lerp(tp, a); cl.lerp(tl, b); fov += (tf - fov) * a; }
    cam.position.copy(cp); if (shake > .002) { const q = shake * .035; cam.position.x += (Math.random() - .5) * q; cam.position.y += (Math.random() - .5) * q * 1.6; shake *= Math.exp(-dt * 9); } punch *= Math.exp(-dt * 8); cam.fov = fov - punch * 3.5; cam.updateProjectionMatrix(); cam.lookAt(cl); cam.updateMatrixWorld();
  }

  /* ---------- overlay: power track, beat ring, labels ---------- */
  function overlay(dt) {
    fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, vw, vh); fx.lineCap = 'round'; fx.textAlign = 'center'; const INK = '#0a1a2c', PAP = '#ffffff', RED = '#e5432d', F = (s, w) => fx.font = `${w || 700} ${s}px "Big Shoulders Display",Impact,sans-serif`;
    if (mode === 'aim' && !scout) {
      const [bx, by] = ballScreen(), s = sw && sw.st !== 'aim' ? sw : null, max = s ? s.max : Math.min(pullMax(), vh - by - 26), p = s ? (s.st === 'down' ? s.p2 ?? s.pow : s.p) : 0, pw = s ? (s.st === 'down' ? s.pow : s.p) : 0, y = q => by + 20 + q * (Math.min(max, (vh - by - 40) / 1.1));
      fx.lineWidth = 14; fx.strokeStyle = 'rgba(8,20,34,.5)'; fx.beginPath(); fx.moveTo(bx, y(0)); fx.lineTo(bx, y(span < 1 ? 1 : 1.1)); fx.stroke(); if (span === 1) { fx.lineWidth = 10; fx.strokeStyle = 'rgba(255,75,43,.75)'; fx.beginPath(); fx.moveTo(bx, y(1.015)); fx.lineTo(bx, y(1.1)); fx.stroke(); }
      if (pw > .005) { fx.strokeStyle = pw > 1 ? RED : PAP; fx.beginPath(); fx.moveTo(bx, y(0)); fx.lineTo(bx, y(pw)); fx.stroke(); }
      fx.fillStyle = PAP; for (const q of [.25, .5, .75, 1]) { fx.globalAlpha = .8; fx.fillRect(bx - 13, y(q) - 1, 26, 2); } fx.globalAlpha = 1;
      if (need != null && need <= 1.1 && !tour()) { const ny = y(need / span); fx.fillStyle = '#f2c95c'; fx.strokeStyle = INK; fx.lineWidth = 2.5; fx.beginPath(); fx.moveTo(bx - 12, ny); fx.lineTo(bx - 25, ny - 8); fx.lineTo(bx - 25, ny + 8); fx.closePath(); fx.stroke(); fx.fill(); F(17, 900); fx.textAlign = 'right'; fx.lineWidth = 4; fx.strokeText('pin', bx - 30, ny + 6); fx.fillText('pin', bx - 30, ny + 6); fx.textAlign = 'center'; }
      const ky = y(s ? p : 0), idle = !s; if (idle) { const u = (performance.now() / 1500) % 1; fx.globalAlpha = (1 - u) * .9; fx.fillStyle = PAP; fx.beginPath(); fx.arc(bx, y(.02 + ss(0, .8, u) * .6), 9, 0, 7); fx.fill(); fx.globalAlpha = 1; } else { fx.fillStyle = PAP; fx.strokeStyle = INK; fx.lineWidth = 3; fx.beginPath(); fx.arc(bx, ky, 13, 0, 7); fx.fill(); fx.stroke(); }
      if (s && pw > .01 && pv) { const t = putting ? fmtFt(pw * puttMax) : Math.round(pv.d * YD) + ' yd'; F(34, 900); fx.textAlign = 'left'; fx.lineWidth = 6; fx.strokeStyle = INK; fx.fillStyle = pw > 1 ? '#ffb7a6' : PAP; fx.strokeText(t, bx + 24, ky + 11); fx.fillText(t, bx + 24, ky + 11); fx.textAlign = 'center'; }
      if (!putting) { // beat ring: strike when it closes on the white band
        const r0 = 17, wpx = 60 * (tour() ? 44 : 78) * lie.win / BEAT; fx.strokeStyle = 'rgba(255,250,240,.35)'; fx.lineWidth = wpx * 2; fx.beginPath(); fx.arc(bx, by, r0 + 3, 0, 7); fx.stroke(); fx.strokeStyle = PAP; fx.lineWidth = 2; fx.beginPath(); fx.arc(bx, by, r0 + 3, 0, 7); fx.stroke();
        if (s && s.beat0) { const T0 = beatT(pw), el = performance.now() - s.beat0, ph = (el % T0) / T0, n = el / T0 | 0; if (n > s.nb) { s.nb = n; Sfx.beat(n % 2 === 0); buzz(6); } const hot = ph > .92 || ph < .06 && el > T0; fx.strokeStyle = hot ? '#f2c95c' : '#fff'; fx.lineWidth = hot ? 6 : 4; fx.globalAlpha = .35 + ph * .65; fx.beginPath(); fx.arc(bx, by, r0 + 3 + 60 * (1 - ph), 0, 7); fx.stroke(); fx.globalAlpha = 1; }
      }
      if (s && s.pts.length > 2 && s.st === 'down') { fx.strokeStyle = 'rgba(255,210,60,.9)'; fx.lineWidth = 4; fx.beginPath(); s.pts.slice(-14).forEach((q, i) => { const X = bx + q[0] - s.x0, Y = by + q[1] - s.y0; i ? fx.lineTo(X, Y) : fx.moveTo(X, Y); }); fx.stroke(); }
    }
    if (mode === 'aim' && pv && !putting) { const q = W3.project(pv.x, pv.y, pv.z, vw, vh); if (q[2] && q[1] > 0) { F(scout ? 30 : 22, 900); fx.lineWidth = 5; fx.strokeStyle = INK; fx.fillStyle = PAP; const t = Math.round(pv.d * YD) + (scout ? ' yd carry' : ''), hq = W3.project(course.hole.x, course.hole.y + 2.9, course.hole.z, vw, vh); if (!scout && Math.abs(hq[0] - q[0]) < 34 && q[1] > hq[1] - 40) { q[0] -= 38; q[1] += 12; } fx.strokeText(t, q[0], q[1] - (scout ? 26 : 13)); fx.fillText(t, q[0], q[1] - (scout ? 26 : 13)); } }
    if (/aim|hit|fly/.test(mode) && !putting) { const H = course.hole, q = W3.project(H.x, H.y + 2.9, H.z, vw, vh), d = cam.position.distanceTo(vB.set(H.x, H.y, H.z)); if (q[2] && d > 45 && mode !== 'hit') { fx.fillStyle = RED; fx.strokeStyle = PAP; fx.lineWidth = 2; fx.beginPath(); fx.moveTo(q[0], q[1] - 3); fx.lineTo(q[0] - 8, q[1] - 17); fx.lineTo(q[0] + 8, q[1] - 17); fx.closePath(); fx.fill(); fx.stroke(); } }
    if (pb && pb.ring && !putting) { const a = (performance.now() - pb.ring.t) / 420, b = W3.project(...pb.from, vw, vh); if (a < 1 && b[2]) { fx.globalAlpha = 1 - a; fx.strokeStyle = pb.ring.q === 2 ? '#f2c95c' : '#fff'; fx.lineWidth = 7 * (1 - a) + 1; fx.beginPath(); fx.arc(b[0], b[1], 18 + a * (pb.ring.q === 2 ? 130 : 70), 0, 7); fx.stroke(); fx.globalAlpha = 1; } }
    confetti = confetti.filter(c => c[1] < vh + 30); for (const c of confetti) { c[3] += 640 * dt; c[2] *= .985; c[0] += c[2] * dt; c[1] += Math.min(c[3], 210) * dt; c[4] += dt * 6; fx.save(); fx.translate(c[0], c[1]); fx.rotate(c[4]); fx.fillStyle = c[5]; fx.fillRect(-c[6] / 2, -c[6] / 2 * Math.cos(c[4] * 1.7), c[6], c[6] * Math.cos(c[4] * 1.7)); fx.restore(); }
  }

  /* ---------- map ---------- */
  let mapB = null, mk = 1;
  function drawMapBase() {
    const { X0, X1, Y0, Y1 } = course.bounds, hC = Math.min(vh * .27, 210), k = Math.min(hC / (Y1 - Y0), 74 / (X1 - X0)), w = Math.round((X1 - X0) * k), h = Math.round((Y1 - Y0) * k), c = $('mc'), q = 2; mk = k; c.width = w * q; c.height = h * q; c.style.width = w + 'px'; c.style.height = h + 'px'; mapB = document.createElement('canvas'); mapB.width = w * q; mapB.height = h * q; const g = mapB.getContext('2d'), im = g.createImageData(w * q, h * q), K = { green: [190, 240, 140], fringe: [120, 185, 85], fairway: [122, 187, 84], tee: [190, 240, 140], rough: [74, 124, 60], deep: [150, 148, 84], bunker: [250, 232, 185], straw: [92, 104, 58], path: [196, 184, 160], water: [38, 110, 150], marsh: [158, 146, 82] };
    for (let j = 0; j < h * q; j++) for (let i = 0; i < w * q; i++) { const x = X0 + (i + .5) / k / q, z = -(Y1 - (j + .5) / k / q), sf = course.surface(x, z), v = K[sf === 'water' && course.sd.marsh(x, -z) > 0 ? 'marsh' : sf], o = (j * w * q + i) * 4; im.data[o] = v[0]; im.data[o + 1] = v[1]; im.data[o + 2] = v[2]; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); g.fillStyle = 'rgba(24,60,40,.8)'; for (const t of course.trees) { g.beginPath(); g.arc((t.x - X0) * k * q, (Y1 + t.z) * k * q, t.r * k * q * .9, 0, 7); g.fill(); }
  }
  function drawMap() { if (!mapB || putting) return; const g = $('mc').getContext('2d'), { X0, Y1 } = course.bounds, k = mk * 2, P = (x, z) => [(x - X0) * k, (Y1 + z) * k]; g.drawImage(mapB, 0, 0); const b = P(ball.x, ball.z), h = P(course.hole.x, course.hole.z); if (pv) { const t = P(pv.x, pv.z); g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(...b); g.lineTo(...t); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(t[0], t[1], 8, 0, 7); g.lineWidth = 4; g.stroke(); } g.fillStyle = '#ff4b2b'; g.beginPath(); g.moveTo(h[0], h[1]); g.lineTo(h[0], h[1] - 20); g.lineTo(h[0] + 13, h[1] - 14); g.lineTo(h[0] + 2, h[1] - 9); g.fill(); g.fillStyle = '#fff'; g.strokeStyle = '#0e3b3d'; g.lineWidth = 3; g.beginPath(); g.arc(b[0], b[1], 6, 0, 7); g.stroke(); g.fill(); }
  const toggleScout = () => { if (mode !== 'aim' || sw || putting) return; scout = !scout; Sfx.ui(); };

  /* ---------- frame ---------- */
  function drawTracer() { if (!pb || putting || !pb.t) return; const n = Math.min(pb.sim.path.length / 3, Math.min(pb.t, pb.tl + .6) * 60 | 0), st = Math.max(1, Math.ceil(n / (TN - 2))); let k = 0; const P = pb.sim.path, put = (x, y, z, i) => { const dx = x - cam.position.x, dy = y - cam.position.y, dz = z - cam.position.z, d = Math.hypot(dx, dy, dz), j = Math.min(P.length / 3 - 2, i) * 3; let tx = P[j + 3] - P[j], ty = P[j + 4] - P[j + 1], tz = P[j + 5] - P[j + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; let nx = dy * tz - dz * ty, ny = dz * tx - dx * tz, nz = dx * ty - dy * tx; const m = Math.hypot(nx, ny, nz) || 1, w = Math.min(d * .0021, .16) / m; trP.set([x + nx * w, y + ny * w, z + nz * w, x - nx * w, y - ny * w, z - nz * w], k * 6); k++; }; for (let i = 0; i < n && k < TN - 1; i += st) put(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i); if (pb.t <= pb.tl + .6) put(ball.x, ball.y, ball.z, n); for (let i = 0; i < k; i++) trA[i * 2] = trA[i * 2 + 1] = i / k; trG.setDrawRange(0, Math.max(0, k - 1) * 6); trG.attributes.position.needsUpdate = trG.attributes.a.needsUpdate = true; if (pb.t > pb.tl + .5) tracer.material.uniforms.o.value *= .985; }
  let last = 0, slowF = 0, frames = 0;
  function frame(now) {
    requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (!course || document.hidden || TernPoint.hold) return; const dt = clamp(raw, .001, .05); step(dt);
    if (raw < .2 && !fixedQ) { frames++; slowF += raw; if (frames >= 90) { const avg = slowF / frames; frames = slowF = 0; // step the resolution down while that helps; a phone held at 30 fps by its battery saver gets full quality back
      if (qWas && avg > qWas * .9) { quality = 1; fixedQ = true; W3.lite(false); resize(); } else if (avg > .0235 && quality > .55) { qWas = avg; quality -= .15; W3.lite(quality < .8); resize(); } else qWas = 0; } }
  }
  function step(dt, blind) { tMode += dt;
    for (let i = timers.length - 1; i >= 0; i--) { timers[i][0] -= dt; if (timers[i][0] <= 0) { const f = timers.splice(i, 1)[0][1]; f(); } } if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
    if (mode === 'hit' && pb && !pb.done) playback(dt);
    if (mode === 'drop') { const H = course.hole, k = Math.min(1, tMode / .22); ball.x = mix(ball.vx, H.x, k); ball.z = mix(ball.vz, H.z, k); ball.y = H.y + R - k * k * .13; }
    if (mode === 'aim') { const s = sw && sw.st !== 'aim' ? sw : null, p = s ? s.p * span : need != null && !tour() ? Math.min(1, need) : putting ? Math.min(1, distPin() / puttMax) : span; if (dirty) { preview(Math.max(.01, p)); drawMap(); }
      dots.visible = !!pv; dots.material.uniforms.s.value = dpr * quality * 1.1; const rv = pv && (!putting || s); ringM.visible = !!rv; if (rv) { const d = cam.position.distanceTo(vB.set(pv.x, pv.y, pv.z)), sc = putting ? .1 : clamp(d * .022, .7, 4.5); ringM.position.set(pv.x, pv.y + .05, pv.z); ringM.scale.setScalar(sc * (1 + Math.sin(tMode * 5) * .05)); }
      gridL.visible = bead.visible = putting; bead.material.uniforms.t.value += dt; bead.material.uniforms.s.value = dpr * quality; 
      const want = (s ? (s.st === 'down' ? (s.p2 ?? s.pow) : s.p) : 0) * span, g = putting ? want * .9 : want > 0 ? .16 + .84 * Math.pow(Math.min(1, want), .75) : 0, cur = man.s, sp = s && s.st === 'down' ? 40 : 16; man.set(cur + (g - cur) * Math.min(1, dt * sp), s && s.st === 'down' ? 1 : 0); man.trail(s && s.st === 'down' ? 1 : 0); }
    if (follow > 0) { follow = Math.min(1, follow + dt * (putting ? 1.6 : 1.4 * man.pace)); const e = 1 - Math.pow(1 - follow, putting ? 3 : 2.4), pw = pb ? pb.pow ?? .1 : .1; man.set(-(putting ? .75 * pw : mix(.3, 1, Math.min(1, pw))) * e); man.trail(follow < .4 ? 1 : 0); look += ((putting ? .35 : follow > .3 ? 1 : 0) - look) * Math.min(1, dt * 7); man.look(look); }
    $('hud').classList.toggle('sw', !!sw && sw.st !== 'aim'); camera(dt); if (pb && !putting && pb.t > pb.tl && mode === 'hit') W3.openView(course, ball); W3.U.crowdR.value = pb && pb.cutIn ? pb.cam.D * .9 : 3.5; { const mr = man.root.position; man.show(!!rc || !(putting && /hit|drop/.test(mode) && Math.hypot(cam.position.x - mr.x, cam.position.z - mr.z) < 1.5)); man.update(dt); } drawTracer();
    const d = cam.position.distanceTo(vB.set(ball.x, ball.y, ball.z)), px = R / d / Math.tan(cam.fov / 2 * DEG) * vh / 2, s = clamp((mode === 'hit' && !putting ? 3 : 4) / px, 1, 60); ballM.scale.setScalar(s); const gy = Math.max(0, course.height(ball.x, ball.z)), hgt = ball.y - gy - R; const up = surf === 'tee' && !putting && !pb && /^(DR|3W)$/.test(club.id) ? .036 : 0; peg.visible = up > 0 && mode === 'aim'; if (up) peg.position.set(ball.x, ball.y + up - R + .002, ball.z); ballM.position.set(ball.x, ball.y + up + (hgt < .3 && mode !== 'drop' ? (s - 1) * R * .9 : 0), ball.z); ballM.visible = mode !== 'home' && !(pb && pb.done && pb.sim.result === 'water'); ballS.visible = ballM.visible && mode !== 'drop'; ballS.position.set(ball.x, gy + .012, ball.z); ballS.scale.setScalar(R * s * 3.2 * (1 + hgt * .02)); ballS.material.opacity = clamp(.9 - hgt * .012, .25, .9);
    for (let i = 0; i < PN; i++) { const v = pV[i]; if (v[3] <= 0) continue; v[3] -= dt; v[1] -= 9.8 * dt; { const q = Math.exp(-dt * .9); v[0] *= q; v[2] *= q; } pP[i * 3] += v[0] * dt; pP[i * 3 + 1] += v[1] * dt; pP[i * 3 + 2] += v[2] * dt; if (v[3] <= 0) pP[i * 3 + 1] = -99; } pG.attributes.position.needsUpdate = true; parts.material.uniforms.h.value = vh * dpr * quality;
    for (const m of rips) { const t = m.userData.t += dt; m.visible = t > 0 && t < 2.6; if (m.visible) { m.scale.setScalar(.15 + t * 1.5); m.material.opacity = .55 * Math.pow(1 - t / 2.6, 1.6); } }
    const pinU = W3.pin; if (pinU) { const c = cam.position.distanceTo(pinU.position); const ps = clamp(c * .075, 1, 22); pinU.userData.pole.scale.set(ps, 1, ps); const fs = clamp(c * .014, 1, 3); pinU.userData.flag.scale.setScalar(fs); pinU.userData.flag.position.y = 2.18 - .18 * fs; pinU.userData.sleeve.scale.set(ps, fs, ps); pinU.userData.sleeve.position.y = 2.18 - .18 * fs; { const near = Math.hypot(ball.x - pinU.position.x, ball.z - pinU.position.z) < (putting ? 9 : 0), st = pinU.userData.stick, u = clamp((st.userData.u || 0) + (near ? dt : -dt) * 1.6, 0, 1); st.userData.u = u; st.position.y = u * u * 2.6; st.visible = u < .98; } }
    { const f = Math.atan2(cl.x - cp.x, -(cl.z - cp.z)), w = Math.atan2(course.wind[0], -course.wind[1]); $('wa').setAttribute('transform', `rotate(${((w - f) / DEG).toFixed(1)})`); }
    W3.tick(dt, course); Sfx.tick(tMode); if (blind) return; overlay(dt); W3.mirror(); W3.draw();
  }

  /* ---------- wiring ---------- */
  const cv = $('gl'); cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); document.addEventListener('touchmove', e => { if (!e.target.closest?.('.sheet')) e.preventDefault(); }, { passive: false }); document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault());
  addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { last = performance.now(); Sfx.pause(document.hidden); });
  addEventListener('keydown', e => { if (mode !== 'aim' || sw || cutting || !$('set').hidden || !$('shape').hidden || e.target.matches('input')) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { aim += (e.key === 'ArrowLeft' ? -1 : 1) * (putting ? .25 : .5) * DEG; placeMan(); refresh(); } if (e.key === 'ArrowUp') pickClub(-1); if (e.key === 'ArrowDown') pickClub(1); });
  const click = (id, f) => $(id).addEventListener('click', () => { Sfx.start(); if (!cutting) f(); });
  click('cu', () => pickClub(-1)); click('cl', () => pickClub(1)); click('map', toggleScout); click('daily', () => setup('daily')); click('free', () => setup('free')); click('back', () => { show('start', 0); }); click('teeoff', () => { show('start', 0); startRound(setKind); }); click('resume', () => { if (save.round) startRound(save.round.kind, save.round); });
  click('next', () => { if (round.done) startRound(round.kind === 'daily' ? 'daily' : 'free'); else toHole(round.hole, () => { loadHole(round.hole, round.seed); enterHole(); }); });
  const goHome = () => cut(() => { clearT(); toastT = .01; pb = null; sw = null; const live = round && !round.done ? round : null; if (live && live.hole <= live.b) save.round = live; round = live; store(); round = null; for (const i of ['card', 'hud', 'set', 'tip', 'stats', 'intro', 'shape']) show(i, 0); home(); });
  click('quit', goHome); click('leave', goHome);
  click('copy', () => { const n = round.scores.reduce((a, h) => a + h.s - h.p, 0), t = `Harbour Town Showdown${round.kind === 'daily' ? ', ' + new Date(round.day / 1e4 | 0, (round.day / 100 | 0) % 100 - 1, round.day % 100).toLocaleDateString() : ''}: ${nameOf(round.a, round.b)}, ${rel(n)} (${round.scores.map(h => h.s).join(', ')}), ${Course.SETS[round.tee | 0].name} tees, ${round.diff === 'tour' ? 'Tour' : 'Club'} swing`; const done = v => { $('copy').textContent = v; setTimeout(() => $('copy').textContent = 'Copy score', 1600); }; try { navigator.clipboard.writeText(t).then(() => done('Copied'), () => done(t)); } catch (e) { done(t); } });
  const openSet = () => { $('d' + (opt.diff === 'tour' ? 1 : 0)).checked = true; $('snd').checked = opt.sound; $('lef').checked = opt.left; for (const i of ['d0', 'd1']) $(i).disabled = !!round; show('leave', !!round); show('set', 1); };
  click('opts', openSet); click('menu', () => { if (mode === 'aim' && !sw) openSet(); }); click('ok', () => { show('set', 0); store(); if (round) { placeMan(); setClubUI(); } else records(); });
  { // the golfers: tap a shirt to switch
    const rows = [...document.querySelectorAll('.cast')], pick = i => { opt.who = i; man.dress(i); for (const r of rows) [...r.children].forEach((b, k) => b.setAttribute('aria-checked', k === i)); };
    for (const r of rows) Golfer.CAST.forEach((k, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.innerHTML = `<svg viewBox="0 0 48 48"><path d="M15 16 24 19 33 16 43 23 39 31 35 29V45H13V29L9 31 5 23Z" fill="${k.shirt}"/><path d="M19 15 24 23 29 15Z" fill="#c98f6b"/><circle cx="24" cy="11" r="6.4" fill="#d39c78"/>${k.hat ? `<path d="M17.8 9a6.2 6.6 0 0 1 12.4 0L37 13 11 13Z" fill="${k.cap}"/><path d="M11 13H37L31 10.6H17Z" fill="${k.bill}"/>` : `<path d="M17.4 10a6.6 6.6 0 0 1 13.2 0L36 11.6 17.4 11Z" fill="${k.cap}"/>`}${k.bib ? `<path d="M16 45V29L18.5 18 24 27 29.5 18 32 29V45Z" fill="${k.bib}"/>` : ''}${k.arms ? '<path d="M7 28 4 44M41 28 44 44" fill="none" style="stroke:#d39c78;stroke-width:4;stroke-linecap:round"/>' : ''}${k.chair ? '<circle cx="12" cy="38" r="7.5" fill="none" style="stroke:#0a1218;stroke-width:4"/><circle cx="36" cy="38" r="7.5" fill="none" style="stroke:#0a1218;stroke-width:4"/><circle cx="12" cy="38" r="2.6" fill="#5fae3a"/><circle cx="36" cy="38" r="2.6" fill="#5fae3a"/>' : ''}${k.shades ? '<path d="M19 12h11v2.6H19Z" fill="#111"/>' : ''}</svg><span>${k.name}</span>`; b.addEventListener('click', () => { pick(i); store(); }); r.append(b); }); pick(opt.who | 0); }
  for (const i of ['d0', 'd1']) $(i).addEventListener('change', () => { opt.diff = $('d1').checked ? 'tour' : 'club'; }); $('snd').addEventListener('change', () => { opt.sound = $('snd').checked; Sfx.mute(!opt.sound); }); $('lef').addEventListener('change', () => { opt.left = $('lef').checked; document.body.classList.toggle('left', opt.left); if (course) placeMan(); });
  // strike point on the ball
  const setDot = () => { const x = (shape * (opt.left ? 1 : 1) * -1 * 34 + 50) + '%', y = high * 34 + 50 + '%'; for (const i of [$('sb'), $('big')]) { i.firstElementChild.style.left = x; i.firstElementChild.style.top = y; } const a = Math.abs(shape) < .12 ? 'Straight' : (shape > 0) !== opt.left ? 'Fade' : 'Draw', b = high < -.15 ? 'low' : high > .15 ? 'high' : ''; $('st').textContent = a === 'Straight' ? (b ? b[0].toUpperCase() + b.slice(1) : a) : a + (b ? ' ' + b : ''); $('sx').textContent = `${a === 'Straight' ? 'Straight' : a + ', bends ' + (shape > 0 ? 'right' : 'left')}, ${b === 'low' ? 'low with more run' : b === 'high' ? 'high with more spin' : 'normal height'}`; };
  const bigE = e => { const r = $('big').getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.max(1, Math.hypot(x, y) / .72); shape = clamp(-x / l / .68, -1, 1); high = clamp(y / l / .68, -1, 1); if (Math.abs(shape) < .1) shape = 0; if (Math.abs(high) < .1) high = 0; setDot(); dirty = true; };
  $('big').addEventListener('pointerdown', e => { $('big').setPointerCapture(e.pointerId); $('big')._d = 1; bigE(e); }); $('big').addEventListener('pointermove', e => { if ($('big')._d) bigE(e); }); for (const n of ['pointerup', 'pointercancel']) $('big').addEventListener(n, () => { $('big')._d = 0; });
  click('spin', () => { if (mode === 'aim' && !sw) { setDot(); show('shape', 1); } }); click('s1', () => { show('shape', 0); refresh(); }); click('s0', () => { shape = high = 0; setDot(); dirty = true; });
  const addr0 = address; address = function (...a) { addr0(...a); show('shape', 0); setDot(); };

  function home() {
    setMode('home'); rc = null; hideAids(); loadHole(17, 3); { const x = 13, z = -384; ball = { x, y: course.height(x, z) + R, z }; aim = Math.atan2(course.S.lamp[0] - 14 - x, course.S.lamp[1] + z); club = BAG[5]; surf = 'fairway'; man.show(true); man.setClub(club); placeMan(); man.set(0); man.play('idle', { yaw: .34, x: -.55, cut: 1 }); } snap = true; show('home', 1); show('load', 0); show('resume', !!save.round); if (save.round) $('resume').textContent = `Resume at hole ${save.round.hole + 1}`; $('daily').classList.toggle('go', !save.round);
    records();
  }
  function records() {
    const v = []; const [a, b] = span_(opt.holes), dk = dayKey(a, b, opt.tee), bk = bestKey({ diff: opt.diff, a, b, tee: opt.tee }); if (best.day === today() && best[dk] != null) v.push([rel(best[dk]), 'Today']); if (best[bk] != null) v.push([rel(best[bk]), a === b ? 'Best here' : 'Best round']); if (best.drive) v.push([best.drive, 'Longest drive, yd']); if (best.close != null) v.push([best.close, 'Closest tee shot, ft']); $('recs').innerHTML = v.slice(0, 4).map(x => `<span><b>${x[0]}</b>${x[1]}</span>`).join('');
  }
  if (save.round && save.round.a == null && save.round.hole < 3) Object.assign(save.round, { a: 15, b: 17, hole: save.round.hole + 15 }); // a round begun when the game had three holes
  if (save.round && (!save.round.seed || !(save.round.hole >= save.round.a && save.round.hole <= save.round.b && save.round.b < 18))) save.round = null;
  /* Starting a round: which holes, then which tees */
  let setKind = 'daily'; { const [a, b] = span_(opt.holes); opt.holes = `${a + 1}-${b + 1}`; opt.tee = Course.SETS[opt.tee] ? +opt.tee : 0; }
  const radio = (box, items, get, set) => { const paint = () => items.forEach((q, i) => q.el.setAttribute('aria-checked', q.v === get())); items.forEach(q => { q.el.type = 'button'; q.el.setAttribute('role', 'radio'); q.el.addEventListener('click', () => { set(q.v); Sfx.ui(); store(); fresh(); records(); }); $(box).append(q.el); }); return paint; }, make = html => { const b = document.createElement('button'); b.innerHTML = html; return b; };
  const spans = radio('spans', ['1-18', '1-9', '10-18'].map(v => ({ v, el: make(`<b>${nameOf(...span_(v))}</b><i>Par ${parOf(...span_(v))}</i>`) })), () => opt.holes, v => { opt.holes = v; Course.load(span_(v)[0]).catch(() => { }); });
  const sets = radio('tees', Course.SETS.map((s, v) => ({ v, el: make(`<em style="background:${s.band ? `linear-gradient(${s.color} 36%,${s.band} 36% 64%,${s.color} 64%)` : s.color}"></em><b>${s.name}</b><i></i>`) })), () => opt.tee, v => { opt.tee = v; });
  { const e = $('holes'), o = (v, t) => { const q = document.createElement('option'); q.value = v; q.textContent = t; e.append(q); }; o('', 'Or play just…'); o('16-18', nameOf(15, 17)); for (const h of Course.HOLES) o(h.n + '-' + h.n, `Hole ${h.n}, par ${h.par}`); e.addEventListener('change', () => { opt.holes = e.value || '1-18'; store(); fresh(); records(); Sfx.ui(); Course.load(span_(opt.holes)[0]).catch(() => { }); }); }
  function fresh() { const [a, b] = span_(opt.holes); spans(); sets(); $('holes').value = opt.holes; if (!$('holes').value) $('holes').value = ''; $('holes').classList.toggle('on', !!$('holes').value); [...$('tees').children].forEach((el, t) => { el.lastElementChild.textContent = Course.TEES.slice(a, b + 1).reduce((v, h) => v + h[t][2], 0).toLocaleString('en-US') + ' yd'; }); $('teeoff').textContent = `Tee off: ${nameOf(a, b)}, ${Course.SETS[opt.tee].name} tees`; }
  function setup(kind) { if (cutting) return; setKind = kind; $('sh').textContent = kind === 'daily' ? 'Today’s round' : 'Random round'; fresh(); show('start', 1); }
  Sfx.mute(!opt.sound); resize(); $('home').classList.add('busy'); Promise.all([man.loaded, W3.loaded, Course.load(17)]).then(() => { home(); Course.load(save.round ? save.round.hole : span_(opt.holes)[0]).catch(() => { }); $('home').classList.remove('busy'); requestAnimationFrame(t => { last = t; frame(t); }); }, () => { $('load').textContent = 'The course could not load. Check your connection and reload.'; });
  document.body.classList.toggle('left', !!opt.left);
  window.TernPoint = { hold: false, w3: W3, man, get s() { return { mode, ball, aim, club: club.id, need, putting, puttMax, round, surf, lastRes, pv, course, sw, pb }; }, step, fps: () => quality, info: () => W3.gl.info, setAim: a => { aim = a; placeMan(); refresh(); }, jump: h => Course.load(h).then(() => { round = round || { kind: 'free', a: h, b: h, seed: 5, day: 0, diff: opt.diff, scores: [], drive: 0, close: null, pure: 0, swings: 0 }; show('home', 0); round.hole = h; loadHole(h, round.seed); enterHole(); }), put: (x, z) => { ball.x = x; ball.z = z; address(true); }, by: ballScreen, max: pullMax, span: () => span };
}
