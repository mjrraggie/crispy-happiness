#!/usr/bin/env python3
"""Build the two installable web apps into docs/ at the top of the repository, which GitHub Pages serves:
  docs/          the phone game   (games/tern-point-golf)
  docs/console/  the console game (games/harbour-town-console), a separate game with its own code, offline copy and saved scores
Each is its game folder plus its site/ folder. The console game takes its pictures, course data, fonts, icons and three.js from the
phone game's folders. Run it after any change to either game, then commit docs/.
  python3 tools/build_site.py"""
import hashlib, json, pathlib, re, shutil
PHONE = pathlib.Path(__file__).resolve().parent.parent; CONSOLE = PHONE.parent / 'harbour-town-console'; DOCS = PHONE.parents[1] / 'docs'
ART = ['course', 'golfer', 'ground', 'sky', 'trees']
if DOCS.exists():
    assert (DOCS / 'manifest.webmanifest').exists(), f'{DOCS} was not made by this script'
    shutil.rmtree(DOCS)
DOCS.mkdir()

def build(game, out, title, about, nested=()):
    out.mkdir(exist_ok=True); skip = lambda p: p.name in ('tools', 'site', 'README.md') or p.name.startswith('.')
    for p in [PHONE / a for a in ART] + [p for p in sorted(game.iterdir()) if not skip(p)]:
        if p.is_dir(): shutil.copytree(p, out / p.name, dirs_exist_ok=True)
        else: shutil.copy(p, out / p.name)
    shutil.copytree(PHONE / 'site', out, dirs_exist_ok=True); shutil.copytree(game / 'site', out, dirs_exist_ok=True)
    h = (out / 'index.html').read_text()
    def swap(pat, new):
        nonlocal h
        h, n = re.subn(pat, lambda m: new, h, flags=re.S); assert n == 1, (pat, n)
    swap(r'<meta name="claude:search"[^>]*>\n', f'<meta name="description" content="{about}">\n')
    swap(r'<link rel="preconnect"[^>]*>\n', '')
    swap(r'<link rel="stylesheet" href="https://fonts[^>]*>', f'''<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" type="image/png" href="icons/icon-192.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="{title}">
<link rel="stylesheet" href="fonts.css">''')
    swap(r'<script src="https://cdn[^>]*></script>\n<script>window\.THREE.*?</script>\n(?=<script src="physics)', '<script src="three.min.js"></script>\n')
    swap(r'</body>', "<script>if('serviceWorker'in navigator)addEventListener('load',()=>setTimeout(()=>navigator.serviceWorker.register('sw.js').catch(()=>{}),4000))</script>\n</body>")
    swap(r'<claude-share hidden>.*?</claude-share>', '')
    (out / 'index.html').write_text(h)
    files = sorted(str(p.relative_to(out)) for p in out.rglob('*') if p.is_file() and p.name not in ('.nojekyll', 'sw.js', 'index.html') and not p.name.startswith('LICENSE'))
    v = hashlib.sha256()
    for f in files + ['index.html', 'sw.js']: v.update(f.encode()); v.update((out / f).read_bytes())
    sw = out / 'sw.js'; sw.write_text(sw.read_text().replace('__VERSION__', v.hexdigest()[:12]).replace('__FILES__', json.dumps(['./'] + files)))
    print(out.relative_to(DOCS.parent), len(files) + 1, 'files,', sum(p.stat().st_size for p in out.rglob('*') if p.is_file()) // 1024, 'KB, version', v.hexdigest()[:12])

build(PHONE, DOCS, 'Harbour Town', 'An 18-hole 3D golf game for phones, played one-handed.') # first, so its file list holds nothing of the console game
build(CONSOLE, DOCS / 'console', 'HT Console', '18 holes of 3D golf for the TV, played with a PS5 controller, alone or with up to four players.')
(DOCS / '.nojekyll').write_text('')
