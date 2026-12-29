// Grows the trees and bushes with EZ-Tree (MIT) and packs them, near and far versions, into trees.json.
// Usage: node build_trees.mjs <folder holding ez.mjs and node_modules/three> <output folder>
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
globalThis.document = { createElementNS: () => ({ addEventListener() { }, removeEventListener() { }, set src(v) { } }) };
const { Tree } = await import(pathToFileURL(path.resolve(process.argv[2], 'ez.mjs'))), OUT = process.argv[3];
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
// name, preset, seed, size to fit [radius, height], near and far [leaf cards, card width in metres, wood triangles], changes
const loblolly = (from, n) => o => { Object.assign(o.branch.sections, { 1: 4 }); o.branch.segments[1] = 3; o.type = 'deciduous'; o.branch.start[1] = from; o.branch.children[0] = n; o.branch.angle[1] = 68; o.leaves.count = 18; }; // a tall bare trunk with an open crown at the top
const JOBS = [
  ['oakA', 'Oak Medium', 7012, [4.5, 8.9], [1500, .92, 3200], [330, 1.75, 420], o => { o.branch.start[1] = .42; o.branch.angle[1] = 62; o.branch.children[0] = 8; o.leaves.count = 14; }],
  ['oakB', 'Oak Medium', 318, [4.5, 8.7], [1500, .92, 3200], [330, 1.75, 420], o => { o.branch.start[1] = .46; o.branch.angle[1] = 66; o.branch.children[0] = 8; o.leaves.count = 14; }],
  ['pineA', 'Pine Medium', 1201, [2.8, 11.6], [1500, .80, 2600], [330, 1.55, 420], loblolly(.60, 22)],
  ['pineB', 'Pine Large', 77, [2.9, 11.9], [1500, .84, 2600], [330, 1.6, 420], loblolly(.54, 20)],
  ['bush', 'Bush 1', 5, [1.25, 1.35], [300, .5, 260], null, o => { o.branch.sections = { 0: 3, 1: 3, 2: 3, 3: 2 }; o.leaves.count = 6; }]];
const out = {};
for (const [name, preset, seed, [R, H], near, far, change] of JOBS) {
  const t = new Tree(); t.loadPreset(preset); t.options.seed = seed; change(t.options); t.generate();
  const L = t.leavesMesh.geometry, B = t.branchesMesh.geometry, lp = L.attributes.position, lu = L.attributes.uv, bp = B.attributes.position, bu = B.attributes.uv, r = rng(seed);
  let top = 0; const rad = []; for (let i = 0; i < lp.count; i++) { top = Math.max(top, lp.getY(i)); rad.push(Math.hypot(lp.getX(i), lp.getZ(i))); } rad.sort((a, b) => a - b);
  const sy = H / top, sx = R / rad[rad.length * .97 | 0], P = (i) => [lp.getX(i) * sx, lp.getY(i) * sy, lp.getZ(i) * sx], sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = a => Math.hypot(...a);
  const cards = []; for (let q = 0; q < lp.count; q += 4) { const c = {}; for (let k = 0; k < 4; k++) c[`${Math.round(lu.getX(q + k))}${Math.round(lu.getY(q + k))}`] = P(q + k); const o = c['00'], U = sub(c['10'], o), V = sub(c['01'], o), base = add(o, U, .5), l = len(V); cards.push({ base, u: U.map(v => v / len(U)), v: V.map(x => x / l) }); }
  if (name[0] === 'o') for (let i = cards.length; i--;) if (cards[i].base[1] < 3.3) cards.splice(i, 1); // pruned up, like a parkland oak
  // how open to the sky each spot in the crown is, from a grid of leaf density
  const cell = R / 7, grid = new Map(), key = p => p.map(v => Math.floor(v / cell)).join(), shade = (p, W) => { let s = 0, n = 0; for (let a = 0; a < 6; a++) for (const e of [.15, .6, 1.2]) { const d = [Math.cos(a * 1.05) * Math.cos(e), Math.sin(e), Math.sin(a * 1.05) * Math.cos(e)]; let k = 0; for (let i = 1; i < 12; i++) k += grid.get(key(add(p, d, i * cell * .8))) || 0; s += Math.exp(-k * W); n++; } return s / n; };
  for (const c of cards) { const k = key(add(c.base, c.v, .3)); grid.set(k, (grid.get(k) || 0) + 1); } const W = 7 / cards.length * (H / 4);
  const pack = ([n, w, tris]) => { const pick = cards.map(c => [r(), c]).sort((a, b) => a[0] - b[0]).slice(0, n).map(a => a[1]), q = new Int16Array(pick.length * 10), S = 2000;
    pick.forEach((c, i) => { const k = w * (.75 + r() * .5), o = add(add(c.base, c.u, -k / 2), c.v, -k * .06); q.set([...o, ...c.u.map(v => v * k), ...c.v.map(v => v * k)].map(v => Math.round(v * S)), i * 10); q[i * 10 + 9] = Math.min(255, shade(add(c.base, c.v, k / 2), W) * 255) | 0; });
    const idx = Array.from(B.index.array.slice(0, tris * 3)), m = new Map(), pos = [], uv = []; const ii = idx.map(i => { if (!m.has(i)) { m.set(i, m.size); pos.push(bp.getX(i) * sx, bp.getY(i) * sy, bp.getZ(i) * sx); uv.push(bu.getX(i), bu.getY(i)); } return m.get(i); });
    console.log(name, 'cards', pick.length, 'wood', ii.length / 3, 'scale', sx.toFixed(3), sy.toFixed(3), 'low', Math.min(...pick.map(c => c.base[1])).toFixed(1), 'uv', Math.max(...uv).toFixed(1)); return { cards: b64(q), pos: b64(Int16Array.from(pos, v => Math.round(v * S))), uv: b64(Int16Array.from(uv, v => Math.round(v * 512))), idx: b64(Uint16Array.from(ii)) }; };
  out[name] = { near: pack(near), far: far && pack(far) };
}
fs.writeFileSync(path.join(OUT, 'trees.json'), JSON.stringify(out)); console.log(fs.statSync(path.join(OUT, 'trees.json')).size);
