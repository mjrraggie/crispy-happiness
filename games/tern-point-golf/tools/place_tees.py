"""Finds where each set of tees stands on every hole: the spot on a mapped tee box whose distance to the green best matches the scorecard.
Prints the TEES table for course.js. Usage: place_tees.py <data dir with land_use.json> <course dir>
Yardages: Harbour Town's published scorecard."""
import json, math, sys, zlib, base64, re, numpy as np, shapely, shapely.geometry as sg
D, C = sys.argv[1:3]; kx = 111320 * math.cos(math.radians(32.1387)); ky = 110900
CARD = {'Heritage': [414, 544, 465, 194, 561, 419, 216, 467, 326, 435, 432, 426, 372, 188, 584, 420, 198, 470], 'Blue': [400, 497, 412, 182, 535, 402, 189, 425, 313, 405, 411, 398, 350, 162, 567, 383, 180, 431],
        'White': [380, 468, 354, 156, 502, 361, 160, 395, 292, 375, 378, 366, 332, 143, 526, 351, 152, 412], 'Gold': [333, 420, 311, 133, 488, 312, 133, 335, 279, 336, 321, 330, 309, 129, 479, 324, 138, 368], 'Green': [291, 383, 295, 115, 421, 271, 111, 305, 263, 289, 286, 269, 260, 91, 417, 262, 124, 307]}
M = lambda g: shapely.transform(g, lambda c: np.stack([(c[:, 0] + 80.8134) * kx, (c[:, 1] - 32.1387) * ky], 1))
fs = json.load(open(f'{D}/land_use.json')); fs = fs['features'] if isinstance(fs, dict) else fs
P = [(f['properties'].get('class'), M(sg.shape(f['geometry']))) for f in fs if f['properties'].get('class') in ('tee', 'fairway')]; P = [g.buffer(0) for c, g in P if c == 'tee' or g.area < 200]
src = open(f'{C}/../course.js').read(); BACK = [408, 494, 430, 195, 555, 418, 201, 473, 335, 449, 437, 430, 373, 190, 577, 434, 198, 470]  # measured from the origin of each hole
H = {int(m[1]): (BACK[int(m[1]) - 1], json.loads(m[2])) for m in re.finditer(r"\{ n: (\d+), .*?fairway: (\[\[.*?\]\]), aim", src)}
for n in range(1, 19):
    d = json.load(open(f'{C}/h{n:02d}.json')); tx, ty = d['tee']; c, s = math.cos(d['th']), math.sin(d['th']); w, h, X0, Y0 = d['w'], d['h'], d['x0'], d['y0']
    raw = np.frombuffer(zlib.decompress(base64.b64decode(d['r'])), 'u1'); L = d['layers']; q = lambda k, st: raw[w * h * (L.index(k) + 1):w * h * (L.index(k) + 2)].view('i1').reshape(h, w) * st
    land, bunk, path = q('land', .3), q('bunk', .1), q('path', .1); g = np.mean(d['green'], 0)
    F = [p for p in H[n][1] if p[1] >= 60]
    # what is left to play from a spot: straight at the first landing area ahead of it, then along the middle of the hole
    line = [p for p in (F[1:] if n not in (17, 18) else []) if p[1] > 150]; line = [] if d and H[n][0] < 215 else line; line = [p for p in line if math.dist(p, g) > 25] + [list(g)]
    if n == 18: line = [[2, 262], list(g)]
    if n == 16: line = [[0, 262], [-34, 316], list(g)]
    def left(x, y): return (math.dist((x, y), line[0]) + sum(math.dist(a, b) for a, b in zip(line, line[1:]))) / .9144
    k = H[n][0] / left(0, 0); tee = [shapely.transform(p, lambda a: np.stack([(a[:, 0] - tx) * c - (a[:, 1] - ty) * s, (a[:, 0] - tx) * s + (a[:, 1] - ty) * c], 1)) for p in P]; tee = [p for p in tee if abs(p.centroid.x) < 45 and -60 < p.centroid.y < 200]
    T = np.array([t[:2] for t in d['trees']]); out = []; note = []
    def ok(x, y, m=3.2):
        i, j = int(round(x - X0)), int(round(y - Y0)); return 3 < i < w - 4 and 3 < j < h - 4 and land[j, i] > 2.5 and bunk[j, i] < -3 and path[j, i] < -2.5 and np.hypot(T[:, 0] - x, T[:, 1] - y).min() > m
    for name, card in CARD.items():
        best = None
        for p in tee:
            a, b, e, f = p.bounds; room = min(2.2, shapely.maximum_inscribed_circle(p).length * .85); inn = p.buffer(-room + .05)
            for x in np.arange(a, e + 1): 
                for y in np.arange(b, f + 1):
                    if not inn.contains(sg.Point(x, y)) or not ok(x, y, 2.5): continue
                    v = abs(left(x, y) * k - card[n - 1]) + .15 * abs(x) + (14 if any(math.hypot(x - o[0], y - o[1]) < 7 for o in out) else 0)
                    if best is None or v < best[0]: best = (v, x, y)
        err = 99 if best is None else abs(left(*best[1:]) * k - card[n - 1])
        if err > 14 and name != 'Heritage': # no mapped box there: a spot on open ground, on the way to the landing area
            alt = None; bx, by = line[0]
            for u in range(0, 260):
                for off in range(-60 if n == 18 else -22, 61 if n == 18 else 23, 2):
                    y = u; x = bx * u / max(by, 1) + off
                    if not ok(x, y, 5): continue
                    v = abs(left(x, y) * k - card[n - 1]) + .25 * abs(off)
                    if alt is None or v < alt[0]: alt = (v, x, y)
            if alt and alt[0] < err: best = alt; note.append(name + '*')
        out.append((round(best[1], 1), round(best[2], 1), round(left(*best[1:]) * k)))
    for i in (4, 3):  # two sets on one short box: move the longer one back
        a, b = out[i - 1], out[i]; e = math.dist(a[:2], b[:2])
        if e < 7: y = round(b[1] - 7, 1); out[i - 1] = (a[0], y, round(left(a[0], y) * k))
    print(f"    [{', '.join(f'[{float(x):g}, {float(y):g}, {int(CARD[t][n - 1] if abs(v - CARD[t][n - 1]) < 7 else v)}]' for (x, y, v), t in zip(out, CARD))}],{' // ' + str(n)}   {[int(o[2] - CARD[t][n - 1]) for o, t in zip(out, CARD)]} {note}")
