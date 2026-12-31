// The app icon: the lighthouse from the title, over the sound at sunset. node tools/build_icon.js (needs Playwright) writes site/icons/
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), D = path.join(__dirname, '..');
(async () => {
  const s = fs.readFileSync(D + '/index.html', 'utf8'), t = s.slice(s.indexOf('<svg viewBox="0 0 384 198"')), tower = t.slice(t.indexOf('>') + 1, t.indexOf('<g fill="none"'));
  const k = 2.12, svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%" style="display:block"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14305a"/><stop offset=".42" stop-color="#5f6f9c"/><stop offset=".66" stop-color="#f0a070"/><stop offset=".78" stop-color="#ffd59a"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f9a45"/><stop offset="1" stop-color="#17602c"/></linearGradient></defs>
    <rect width="512" height="512" fill="url(#a)"/><rect y="392" width="512" height="26" fill="#2f5f86"/><path d="M0,414C120,396 220,402 300,408S450,404 512,398V512H0Z" fill="url(#b)"/>
    <g transform="translate(${256 - 32 * k} ${442 - 194 * k}) scale(${k})">${tower}</g></svg>`;
  const b = await chromium.launch(); for (const [n, w] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) { const p = await b.newPage({ viewport: { width: w, height: w } }); await p.setContent(`<body style="margin:0">${svg}`); await p.screenshot({ path: `${D}/site/icons/${n}.png` }); } await b.close();
})();
