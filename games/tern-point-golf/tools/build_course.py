"""Turns public survey data into course/harbour.json.
Needs a folder holding ras.npz (1 m ground, tree-top and water rasters made from USGS 3DEP lidar) and the
OpenStreetMap features for the area as downloaded from Overture Maps. Usage: build_course.py <data dir> <out.json> [preview dir]"""
import sys, json, math, zlib, base64, numpy as np
import shapely.geometry as sg, shapely
from shapely.ops import unary_union
from shapely import affinity
from scipy import ndimage as ni
from scipy.spatial import cKDTree
D, OUT = sys.argv[1:3]; PRE = sys.argv[3] if len(sys.argv) > 3 else None
kx = 111320 * math.cos(math.radians(32.1387)); ky = 110900
M = lambda g: shapely.transform(g, lambda c: np.stack([(c[:, 0] + 80.8134) * kx, (c[:, 1] - 32.1387) * ky], 1))
L = lambda n: json.load(open(f'{D}/{n}.json'))['features']
GO, WA, BU, SE, IN = [L(n) for n in ('base_type=land_use', 'base_type=water', 'buildings_type=building', 'transportation_type=segment', 'base_type=infrastructure')]
sh = lambda f: M(sg.shape(f['geometry'])).buffer(0) if f['geometry']['type'].endswith('Polygon') else M(sg.shape(f['geometry']))
g = lambda *i: unary_union([sh(GO[k]) for k in i])
R = np.load(f'{D}/ras.npz'); RX, RY = -260, -1150; F0, T0, W0 = R['G'], R['T'], R['W']; NH, NW = F0.shape
SHIFT = -.9  # the tide is in: the sound sits 0.75 m above survey zero
YY, XX = np.mgrid[0:NH, 0:NW]; XX = XX + RX + .5; YY = YY + RY + .5
inside = lambda p: shapely.contains_xy(p, XX, YY) if not p.is_empty else np.zeros(F0.shape, bool)

def smooth(poly, r=2.5): return poly.buffer(r).buffer(-2 * r).buffer(r)
def curvy(p, n=2):  # round off the straight segments of traced outlines
    def ring(c):
        c = np.array(c)[:-1]
        for _ in range(n): d = np.roll(c, -1, 0); c = np.stack([c * .75 + d * .25, c * .25 + d * .75], 1).reshape(-1, 2)
        return c
    P = [sg.Polygon(ring(q.exterior.coords), [ring(h.coords) for h in q.interiors]) for q in (p.geoms if hasattr(p, 'geoms') else [p])]
    return unary_union([q.buffer(0) for q in P])
fair = unary_union([curvy(g(i)) for i in (309, 291, 313, 157)])
G16, G17, G18 = curvy(g(307)), curvy(g(311)), curvy(g(289))
G17 = G17.union(affinity.translate(G17, -2.2, -1.2).intersection(G17.buffer(2.4)))  # back edge enlarged in 2025
greens = unary_union([G16, G17, G18, curvy(g(152))])
tees = [curvy(g(i), 1) for i in (156, 147, 302, 301, 297, 296, 304, 316, 299)]
play = {16: curvy(g(310, 308, 295, 294)), 17: curvy(g(305, 312, 314)), 18: curvy(g(292, 288))}
play[16] = play[16].difference(greens); waste = curvy(g(300, 303, 306))
bunk = unary_union([*play.values(), curvy(g(153, 154, 155))]).difference(greens.buffer(.6))
marina = sh(WA[53]); lagoon = unary_union([sh(WA[51])]); ponds = unary_union([sh(WA[i]) for i in (14, 48, 49, 16, 17, 18)])
blds = [(i, sh(f), f) for i, f in enumerate(BU)]; box = sg.box(RX, RY, RX + NW, RY + NH); blds = [b for b in blds if b[1].intersects(box)]
allb = unary_union([b[1] for b in blds])
turf = unary_union([fair, greens, *tees, bunk]).buffer(2.5)
seg = lambda c: [sh(f) for f in SE if f['properties'].get('class') in c and sh(f).intersects(box)]
paths = unary_union([p.buffer(1.3) for p in seg(('path', 'footway', 'cycleway', 'service', 'unknown'))]); roads = unary_union([p.buffer(3) for p in seg(('residential', 'tertiary'))])

# --- which ground is dry
Fs = ni.gaussian_filter(F0, 1.2)
wet = Fs < 1.32
wet &= ~inside(turf) & ~inside(allb.buffer(3))
lab, n = ni.label(wet); size = ni.sum(wet, lab, range(n + 1)); keep = np.zeros(n + 1, bool); keep[[lab[int(y - RY), int(x - RX)] for x, y in [(-150, -480), (-60, -250), (-100, -250), (-150, -100), (-40, -720), (0, -660)]]] = True; keep[0] = False
sound = keep[lab] & ~((XX > 30) & (YY > -560)); sound |= inside(marina) | inside(lagoon.difference(turf)) & (Fs < 1.45); basin = inside(marina)
sound |= W0 & (XX < 40) & (YY > -200)
north = (YY > -8) & (XX < 40); sound |= north; pond = inside(ponds); sound |= pond
PD = 12; q_ = np.pad(sound, PD, mode='edge'); sound = ni.binary_opening(ni.binary_closing(q_, iterations=3), iterations=2)[PD:-PD, PD:-PD]; sound[:3] = sound[3]; sound[-3:] = sound[-4]; sound[:, :3] = sound[:, 3:4]; sound |= basin
def sd(mask, s=.6):  # signed distance of a mask, positive inside, softened to hide the pixels
    return ni.gaussian_filter(np.where(mask, ni.distance_transform_edt(mask) - .5, .5 - ni.distance_transform_edt(~mask)), s)
def sdp(poly, X, Y):  # signed distance of a polygon
    if poly.is_empty: return np.full(X.shape, -99.)
    p = shapely.points(X, Y); d = shapely.distance(poly.boundary, p); return np.where(shapely.contains_xy(poly, X, Y), d, -d)
land = -sd(sound, 1.0)

rn = np.random.default_rng(4); nz = ni.gaussian_filter(rn.normal(size=F0.shape), 5); nz /= nz.std()
openw = inside(lagoon) & (Fs < 1.45) & (XX > -92 + 9 * ni.gaussian_filter(np.random.default_rng(4).normal(size=F0.shape), 6) * 20)
fr = 3.4 + 2.2 * nz  # ragged fringe of grass round the lagoon
creek = (F0 < ni.gaussian_filter(F0, 9) - .22) & (land < -7 - 2 * nz)
marsh = sound & ~basin & ~pond & ~W0 & (F0 > .12) & ~creek & ~north & ~(openw & (-land > fr)); marsh &= ~((YY > -200) & (XX > -60) & (land < -7))
marsh = ni.binary_opening(ni.binary_closing(np.pad(marsh, 6, mode='edge'), iterations=1), iterations=1)[6:-6, 6:-6]; marsh[:, :3] = marsh[:, 3:4]
from PIL import Image
air = np.asarray(Image.open(f'{D}/air.png').convert('RGB').resize((750, 1250), 3)).astype(float)[::-1]  # 1 m, origin -260,-1210
A = air[60:60 + NH, :NW]; bright = A.mean(2)
beach = np.clip((ni.gaussian_filter(bright, .8) - 158) / 40, 0, 1) * (sound & (F0 > .1) & (F0 < 1.6) & (YY > -400) & ~basin)
marsh |= beach > .35

# --- heights
gsd = sdp(greens, XX, YY); f1 = ni.gaussian_filter(F0, .8); f2 = ni.gaussian_filter(F0, 2.6); fz = np.where(gsd > -30, f1 + (f2 - f1) * np.clip((gsd + 2.5) / 3, 0, 1), f1)
z = fz + SHIFT; z = np.maximum(z, .42 + .1 * np.clip(land, 0, 3)); z = np.where(land > 0, z, np.where(marsh, -.06, np.where(basin | pond, -1.6, np.maximum(-2.2, -.35 + land * .09))))
CH = np.where(T0 > -50, T0 - F0, 0); CH[inside(allb.buffer(1.2))] = 0; CH[sound & (land < -2)] = 0; CH = np.clip(CH, 0, 32)
floor = np.clip(ni.gaussian_filter((CH > 3.5).astype(float), 3.0), 0, 1); floor[inside(unary_union([fair, greens, *tees]).buffer(3))] *= .25

# --- every tree: tops of the canopy, with height and crown width
cs = ni.gaussian_filter(CH, 1.1); mx = cs == ni.maximum_filter(cs, footprint=np.hypot(*np.mgrid[-2:3, -2:3]) < 2.6); py, px = np.nonzero(mx & (cs > 3)); o = np.argsort(-cs[py, px]); P = []; tr = None; cell = {}
for k in o:
    x, y, h = px[k], py[k], cs[py[k], px[k]]; rad = 1.5 + .13 * h; c = (x // 6, y // 6)
    if any(math.hypot(q[0] - x, q[1] - y) < max(rad, q[3] * .8) for a in (-1, 0, 1) for b in (-1, 0, 1) for q in cell.get((c[0] + a, c[1] + b), [])): continue
    q = (x, y, h, rad); P.append(q); cell.setdefault(c, []).append(q)
P = np.array(P); yy, xx = np.nonzero(CH > 2.5); d, i = cKDTree(P[:, :2]).query(np.c_[xx, yy], k=1, distance_upper_bound=9); ok = np.isfinite(d); area = np.bincount(i[ok], minlength=len(P)); top = np.zeros(len(P)); np.maximum.at(top, i[ok], CH[yy[ok], xx[ok]])
rad = np.clip(np.sqrt(area / math.pi), 1.2, 7.5); trees = np.c_[P[:, 0] + RX + .5, P[:, 1] + RY + .5, np.maximum(top, P[:, 2]), rad]
print('trees', len(trees), 'height pct', np.percentile(trees[:, 2], [5, 25, 50, 75, 95]).round(1), 'radius', np.percentile(rad, [5, 50, 95]).round(1))

LAMP = sh(BU[702]).centroid if len(BU) > 702 else sg.Point(68, -7); trees = trees[np.hypot(trees[:, 0] - LAMP.x, trees[:, 1] - LAMP.y) > 13]
b64 = lambda a: base64.b64encode(zlib.compress(a.tobytes(), 9)).decode()
ALLF = unary_union([fair, *tees]); TEES = unary_union(tees)
print('lamp', LAMP.coords[0])
def hole(n, tee, aim, b, green, bk, extra):
    tx, ty = tee; th = math.atan2(aim[0] - tx, aim[1] - ty); c, s = math.cos(th), math.sin(th)
    to = lambda x, y: ((x - tx) * c - (y - ty) * s, (x - tx) * s + (y - ty) * c); fro = lambda X, Y: (X * c + Y * s + tx, -X * s + Y * c + ty)
    tp = lambda q: shapely.transform(q, lambda a: np.stack(to(a[:, 0], a[:, 1]), 1))
    X0, X1, Y0, Y1 = b; w, h = X1 - X0 + 1, Y1 - Y0 + 1; Y, X = np.mgrid[Y0:Y1 + 1, X0:X1 + 1].astype(float); wx, wy = fro(X, Y)
    rs = lambda a, o=1, m='nearest', cv=0.: ni.map_coordinates(a.astype(float), [wy - RY - .5, wx - RX - .5], order=o, mode=m, cval=cv)
    q8 = lambda a, st: np.clip(np.rint(a / st), -127, 127).astype('i1')
    H = np.rint(rs(z, 1) * 100).astype('<i2'); dH = np.diff(H, axis=1, prepend=H[:, :1]).astype('<i2'); dH[:, 0] = H[:, 0]
    d2 = dH.copy(); d2[1:] -= dH[:-1]; hi = np.frombuffer(d2.tobytes(), 'u1').reshape(-1, 2)
    layers = dict(h=np.concatenate([hi[:, 0], hi[:, 1]]), fair=q8(sdp(ALLF, wx, wy), .15), green=q8(sdp(unary_union([green, extra]) if extra else green, wx, wy), .1), bunk=q8(np.maximum(sdp(bk, wx, wy), sdp(waste, wx, wy)), .1), land=q8(rs(land), .3), marsh=q8(rs(sd(marsh, .7)), .2),
                  path=q8(sdp(unary_union([paths, roads]), wx, wy), .1), floor=q8(np.where(rs(land) > 0, rs(floor), rs(beach)), 1 / 100))
    line = tp(sg.LineString([tee, aim, green.centroid])); near = []
    TP = tp(TEES)
    for t in trees:
        X_, Y_ = to(t[0], t[1])
        if X0 + 3 < X_ < X1 - 3 and Y0 + 3 < Y_ < Y1 - 3:
            H_ = t[2]; r = t[3]; k = 1 if H_ > 15.5 and r < H_ * .27 else 0; alone = (np.hypot(trees[:, 0] - t[0], trees[:, 1] - t[1]) < 9).sum() < 3
            if H_ < 9.5 and r < 2.7: k = 2 if alone or H_ > 5 and hash((round(t[0]), 3)) % 3 == 0 else 3
            dl = 1e9 if n == 18 and Y_ > 60 else abs(X_) if -14 < Y_ < (215 if n == 16 else 160) else 1e9
            if dl < 6.5 or TP.distance(sg.Point(X_, Y_)) < 2.5: continue
            r = min(r, max(1.5, dl - 4.2))
            near.append([round(X_, 1), round(Y_, 1), round(H_, 1), round(r, 1), k])
    bd = []
    for i, q, f in blds:
        p = tp(q)
        if not p.intersects(sg.box(X0 - 60, Y0 - 20, X1 + 60, Y1 + 160)): continue
        m = inside_small(q); 
        if m is None: continue
        base, top = m
        for a in (p.geoms if hasattr(p, 'geoms') else [p]):
            a = a.simplify(.5)
            if a.area > 25: bd.append(dict(i=i, p=[[round(u, 1), round(v, 1)] for u, v in a.exterior.coords[:-1]], b=round(base + SHIFT, 1), t=round(top + SHIFT, 1)))
    pr = []
    for f in IN:
        if f['properties'].get('class') == 'pier':
            q = tp(sh(f))
            if q.intersects(sg.box(X0 - 200, Y0, X1 + 260, Y1 + 260)): pr.append([[round(u, 1), round(v, 1)] for u, v in (q.exterior if q.geom_type == 'Polygon' else q).coords] + ([1] if q.geom_type == 'Polygon' else []))
    wl = [[round(u, 1), round(v, 1)] for u, v in tp(sh(IN[161])).coords]
    gp = tp(green); lp = to(*LAMP.coords[0]); print(n, 'heading', round(math.degrees(th), 1), 'grid', w, h, 'trees', len(near), [sum(t[4] == k for t in near) for k in range(4)], 'buildings', len(bd), 'green', [round(v, 1) for v in gp.centroid.coords[0]], [round(v, 1) for v in gp.bounds], 'aim', [round(v, 1) for v in to(*aim)], 'yards', round((math.dist(tee, aim) + math.dist(aim, green.centroid.coords[0])) * 1.09361))
    out = dict(n=n, x0=X0, y0=Y0, w=w, h=h, tee=[tx, ty], th=round(th, 5), r=b64(np.concatenate([l.ravel().view('u1') for l in layers.values()])), layers=list(layers), trees=near, bld=bd, pier=pr, wall=wl, lamp=[round(v, 1) for v in lp], green=[[round(a, 1), round(b_, 1)] for a, b_ in gp.exterior.coords[::2]])
    if PRE:
        g_ = lambda a, st: a.astype(float) * st; im = np.zeros((h, w, 3)); hz = H / 100; gy, gx = np.gradient(ni.gaussian_filter(hz, .5)); S = np.clip(.75 + (-gx + gy) * 1.6, .3, 1.3)[..., None]
        im[:] = [80, 118, 62]; im = im * (1 - .5 * np.clip(rs(floor), 0, 1))[..., None]; ld = rs(land); ms = rs(sd(marsh, .7))
        for mk, col in ((layers['path'] > 0, (190, 180, 165)), (layers['fair'] > 0, (120, 175, 85)), (layers['green'] > 0, (165, 215, 120)), (layers['bunk'] > 0, (235, 222, 190)), (ld <= 0, (60, 110, 150)), ((ld <= 0) & (ms > 0), (150, 140, 80))): im[mk] = col
        im = np.clip(im * S, 0, 255).astype('u1'); I = Image.fromarray(im[::-1]).resize((w * 3, h * 3), 0); from PIL import ImageDraw; dr = ImageDraw.Draw(I)
        pp = lambda x, y: ((x - X0) * 3, (Y1 - y) * 3)
        for e in bd: dr.polygon([pp(*v) for v in e['p']], outline='#fff')
        for t in near: x, y = pp(t[0], t[1]); r = t[3] * 3; dr.ellipse((x - r, y - r, x + r, y + r), outline=['#0a4012', '#053030', '#e0ff40', '#80a050'][t[4]])
        dr.line([pp(0, 0), pp(*to(*aim)), pp(*gp.centroid.coords[0])], fill='#f22'); x, y = pp(*lp); dr.ellipse((x - 9, y - 9, x + 9, y + 9), fill='#f00'); I.save(f'{PRE}/h{n}.png')
    return out
def inside_small(q):  # floor and roof heights of one building from the scan
    x0, y0, x1, y1 = q.bounds; a, b_, c, d_ = [int(v) for v in (x0 - RX, y0 - RY, x1 - RX + 2, y1 - RY + 2)]
    a, b_, c, d_ = max(a, 0), max(b_, 0), min(c, NW), min(d_, NH)
    if c - a < 2 or d_ - b_ < 2: return None
    m = shapely.contains_xy(q, XX[b_:d_, a:c], YY[b_:d_, a:c])
    if m.sum() < 12: return None
    t = T0[b_:d_, a:c][m]; t = t[t > -50]; base = float(np.percentile(F0[b_:d_, a:c][m], 30)); 
    if len(t) < 8: return None
    top = float(np.percentile(t, 35)); big = q.area > 420  # branches overhang the roofs, so read low and cap at three storeys
    return (base, min(max(top, base + 4), base + (10.4 if big else 7.6))) if float(np.percentile(t, 60)) - base > 2.4 else None

HOLES = [hole(16, (240, -920), (212, -655), (-205, 95, -45, 425), G16, play[16].union(curvy(g(153, 154, 155))), None),
         hole(17, (76.6, -628.0), (-83, -657), (-150, 150, -60, 300), G17, unary_union([play[17], play[16]]), G16),
         hole(18, (-140.5, -595), (-50, -345), (-165, 150, -50, 660), G18, unary_union([play[18], play[17]]), None)]
# coarse surroundings: tops of the trees, or the ground, or the sea, every 10 m
k = 10; can = np.where(sound, np.where(marsh, .05, -3.), np.maximum(F0 + SHIFT, .3)); can = can[:NH // k * k, :NW // k * k].reshape(NH // k, k, NW // k, k); far = np.where((can > -2.5).mean((1, 3)) > .5, np.percentile(can, 62, axis=(1, 3)), -3); far = np.where((can > -2.5).mean((1, 3)) > .5, far, -3)
json.dump(dict(credit='Course shape: OpenStreetMap contributors (ODbL) via Overture Maps. Ground and trees: USGS 3DEP lidar, 2019 (public domain).', holes=HOLES, wood=[[round(float(t[0])), round(float(t[1])), round(float(t[2])), round(float(t[3])), 1 if t[2] > 15.5 and t[3] < t[2] * .27 else 0] for t in trees], far=dict(x0=RX, y0=RY, k=k, w=far.shape[1], h=far.shape[0], z=np.rint(np.clip(far, -3, 30) * 4).astype(int).ravel().tolist())), open(OUT, 'w'), separators=(',', ':'))
import os; print('bytes', os.path.getsize(OUT))
