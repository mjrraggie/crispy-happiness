#!/usr/bin/env python3
"""Build the installable web app: the game plus site/ (icon, manifest, offline copy, bundled three.js and fonts) into docs/ at the
top of the repository, which GitHub Pages serves. Run it after any change to the game, then commit docs/.
  python3 tools/build_site.py"""
import hashlib, json, pathlib, re, shutil
GAME = pathlib.Path(__file__).resolve().parent.parent; OUT = GAME.parents[1] / 'docs'
if OUT.exists():
    assert (OUT / 'manifest.webmanifest').exists(), f'{OUT} was not made by this script'
    shutil.rmtree(OUT)
OUT.mkdir()
for p in sorted(GAME.iterdir()):
    if p.name in ('tools', 'site', 'README.md') or p.name.startswith('.'): continue
    (shutil.copytree if p.is_dir() else shutil.copy)(p, OUT / p.name)
shutil.copytree(GAME / 'site', OUT, dirs_exist_ok=True)

h = (OUT / 'index.html').read_text()
def swap(pat, new):
    global h
    h, n = re.subn(pat, lambda m: new, h, flags=re.S); assert n == 1, (pat, n)
swap(r'<meta name="claude:search"[^>]*>\n', '<meta name="description" content="An 18-hole 3D golf game for phones, played one-handed.">\n')
swap(r'<link rel="preconnect"[^>]*>\n', '')
swap(r'<link rel="stylesheet" href="https://fonts[^>]*>', '''<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" type="image/png" href="icons/icon-192.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Harbour Town">
<link rel="stylesheet" href="fonts.css">''')
swap(r'<script src="https://cdn[^>]*></script>\n<script>window\.THREE.*?</script>\n(?=<script src="physics)', '<script src="three.min.js"></script>\n')
swap(r'</body>', "<script>if('serviceWorker'in navigator)addEventListener('load',()=>setTimeout(()=>navigator.serviceWorker.register('sw.js').catch(()=>{}),4000))</script>\n</body>")
swap(r'<claude-share hidden>.*?</claude-share>', '')
(OUT / 'index.html').write_text(h); (OUT / '.nojekyll').write_text('')

files = sorted(str(p.relative_to(OUT)) for p in OUT.rglob('*') if p.is_file() and p.name not in ('.nojekyll', 'sw.js', 'index.html') and not p.name.startswith('LICENSE'))
v = hashlib.sha256()
for f in files + ['index.html', 'sw.js']: v.update(f.encode()); v.update((OUT / f).read_bytes())
sw = OUT / 'sw.js'; sw.write_text(sw.read_text().replace('__VERSION__', v.hexdigest()[:12]).replace('__FILES__', json.dumps(['./'] + files)))
print(len(files) + 1, 'files,', sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file()) // 1024, 'KB, version', v.hexdigest()[:12])
