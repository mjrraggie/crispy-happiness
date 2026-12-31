// Draws the title in the cap's brush script, with the lighthouse at its left, and writes it into index.html between the title marks.
// Usage: node tools/build_title.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), src = fs.readFileSync(path.join(root, 'golfer.js'), 'utf8');
const INK = new Function(src.slice(src.indexOf('const INK ='), src.indexOf('  function letter(')) + ';return INK')(), glyph = {}; for (const l of INK) if (l[2]) glyph[l[0]] = l;
glyph.S = ['S', 12.4, 'M11.6,-16.4C9.6,-20.8 2.4,-20.2 2.2,-15.2C2,-10.4 10.4,-10.4 9.8,-4.8C9.2,.8 1.6,1.2 -1.4,-2.8']; glyph.h = ['h', 10.2, 'M2.4,-19.4C1.6,-12 1.2,-6 1,0M1.1,-4.6C2.6,-9.6 7.6,-10.6 7.9,-6L8,-1.6C8.2,-.2 9,-.2 10.6,-.8']; glyph.d = ['d', 10.6, 'M8,-8.2C5,-10.8 .6,-8 .5,-3.8C.5,.8 5.4,1.2 7.8,-4M10,-19C8.8,-12 8,-5 8.4,-1.4C8.6,-.2 9.4,-.2 10.8,-.8'];
const f = v => +v.toFixed(2), W = 154, arch = u => (8.4 * u * u - 12 * u) * W / 104 * .92, tilt = u => Math.atan((16.8 * u - 12) * .92 / 104) * 180 / Math.PI;
function line(word, cx, y, width) { // letters follow the arch of the cap
  const L = [...word].map(c => c === ' ' ? null : glyph[c]), full = L.reduce((a, l) => a + (l ? l[1] : 2.5), 0), k = width / full; let at = 0, out = '';
  for (const l of L) { if (!l) { at += 2.5; continue; } const X = cx + ((at + l[1] / 2) / full - .5) * width, u = (X - 224) / W, x0 = -l[1] / 2 * k; out += `<path transform="translate(${f(X)} ${f(y + arch(u))}) rotate(${f(tilt(u))}) matrix(${f(k)} 0 ${f(-k * .2)} ${f(k * 1.12)} ${f(x0)} 0)" d="${l[2]}"/>`; at += l[1]; } return out;
}
const rule = (a, b, dy) => { let d = ''; for (let i = 0; i <= 8; i++) { const u = a + (b - a) * i / 8; d += `${i ? 'L' : 'M'}${f(224 + u * W)},${f(dy + arch(u))}`; } return `<path d="${d}"/>`; };
let tower = ''; { // the lighthouse of hole 18 seen from the fairway: town.js has the same tower in metres. Six sides, three of them in view
  const cx = 32, k = 6.1, E = [-1, -.84, .20, 1], shade = (c, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join(''), red = '#cf2027', wht = '#ffffff', drk = '#14202b', cop = '#8fc4b2'; let y = 194;
  const hex = (r0, r1, h, col, sag = .10) => { const t = y - h * k; E.slice(0, 3).forEach((e, i) => { const g = E[i + 1], q = (u, r) => f(cx + u * r * k), d = (u, r) => (Math.abs(u) === 1 ? 0 : sag * r * k * (1 - Math.abs(u) * .4)); tower += `<path fill="${shade(col, [.88, 1, .74][i])}" d="M${q(e, r0)},${f(y + d(e, r0))}L${q(g, r0)},${f(y + d(g, r0))}L${q(g, r1)},${f(t + d(g, r1))}L${q(e, r1)},${f(t + d(e, r1))}Z"/>`; }); y = t; };
  for (const [h, c] of [[4.1, wht], [3.6, red], [3.8, wht], [3.6, red], [3.5, wht]]) hex(3.25, 3.25, h, c); hex(3.25, 5.1, 1.9, red); hex(5.1, 5.1, 1.25, red); const cab = y; hex(3.25, 3.25, 2.3, wht);
  for (const [a, b] of [[-.66, .04], [.36, .86]]) tower += `<path fill="${drk}" d="M${f(cx + a * 3.25 * k)},${f(cab - 9.6)}H${f(cx + b * 3.25 * k)}v6.6H${f(cx + a * 3.25 * k)}z"/>`; for (const v of [6, 13.4]) tower += `<rect x="${f(cx - 8.4)}" y="${f(194 - v * k)}" width="3.6" height="6.6" fill="${drk}"/>`;
  hex(3.5, 3.5, .3, drk); const deck = y; tower += `<rect x="${cx - 3}" y="${f(deck - 10)}" width="6" height="10" fill="#ffdf94"/>`; for (const u of [-1.95, -.75, .85, 1.95]) tower += `<rect x="${f(cx + u * k - .7)}" y="${f(deck - 13)}" width="1.5" height="13.6" fill="#fff"/>`;
  y = deck - 12.4; hex(2.55, .12, 2.4, cop, .06); tower += `<rect x="${cx - .8}" y="${f(y - 7)}" width="1.6" height="8" fill="#fff"/>`; }
const words = line('Harbour Town', 224, 76, 296) + line('Showdown', 238, 144, 236);
const nib = [[-.75, .55], [-.25, .18], [.25, -.18], [.75, -.55]].map(o => `<use href="#ink" x="${o[0]}" y="${o[1]}"/>`).join(''); // a flat brush: thick one way, thin the other
const svg = `<svg viewBox="0 0 384 198" aria-hidden="true">${tower}<g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"><defs><g id="ink" stroke-width="1.95">${words}</g></defs>${nib}<g stroke-width="1.7">${rule(-.97, .99, 14)}${rule(-.90, .97, 160)}</g></g></svg>`;
const p = path.join(root, 'index.html'); let h = fs.readFileSync(p, 'utf8'); h = h.replace(/<header>[\s\S]*?<\/header>/, () => `<header><h1 aria-label="Harbour Town Showdown">${svg}</h1></header>`); fs.writeFileSync(p, h);
