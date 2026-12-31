"""Turns public survey data into course/h01.json ... h15.json, and course/island.json (the land all round, shared by every hole).
Holes 16 to 18 keep the data made by build_course.py; this script only splits them into files of their own.
Needs a folder holding ras2.npz (1 m ground, tree-top and water rasters from USGS 3DEP lidar), the Overture Maps layers
land_use, water, building, segment (GeoJSON) and air.png (USGS aerial, 0.5 m).
Usage: build_holes.py <data dir> <old harbour.json> <course dir> [preview dir] [hole ...]"""
import sys, json, math, zlib, base64, os, numpy as np
import shapely.geometry as sg, shapely
from shapely.ops import unary_union, nearest_points
from scipy import ndimage as ni
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw
D, OLD, OUT = sys.argv[1:4]; PRE = sys.argv[4] if len(sys.argv) > 4 else None; ONLY = [int(a) for a in sys.argv[5:]]
kx = 111320 * math.cos(math.radians(32.1387)); ky = 110900
M = lambda g: shapely.transform(g, lambda c: np.stack([(c[:, 0] + 80.8134) * kx, (c[:, 1] - 32.1387) * ky], 1))
def L(n): d = json.load(open(f'{D}/{n}.json')); return d['features'] if isinstance(d, dict) else d
def sh(f): g = M(sg.shape(f['geometry'])); return g.buffer(0) if 'Polygon' in g.geom_type else g
R = np.load(f'{D}/ras2.npz'); RX, RY = -560, -1950; F0, T0 = R['G'].astype(float), R['T'].astype(float); NH, NW = F0.shape; BOX = sg.box(RX, RY, RX + NW, RY + NH)
GO = [(f['properties'].get('class'), sh(f)) for f in L('land_use')]; AREA = max((g for c, g in GO if c == 'golf_course' and g.contains(sg.Point(880, -810))), key=lambda g: 1 / g.area).buffer(25)
of = lambda *c: [g for k, g in GO if k in c and 'Polygon' in g.geom_type and g.intersects(AREA)]
YY, XX = np.mgrid[0:NH, 0:NW]; XX = XX + RX + .5; YY = YY + RY + .5
def inside(p):
    o = np.zeros(F0.shape, bool)
    if p.is_empty: return o
    for q in (p.geoms if hasattr(p, 'geoms') else [p]):
        a, b, c, d = q.bounds; s = np.s_[max(0, int(b - RY) - 1):max(0, int(d - RY) + 2), max(0, int(a - RX) - 1):max(0, int(c - RX) + 2)]
        if XX[s].size: o[s] |= shapely.contains_xy(q, XX[s], YY[s])
    return o
def curvy(p, n=2):
    def ring(c):
        c = np.array(c)[:-1]
        for _ in range(n): d = np.roll(c, -1, 0); c = np.stack([c * .75 + d * .25, c * .25 + d * .75], 1).reshape(-1, 2)
        return c
    return unary_union([sg.Polygon(ring(q.exterior.coords), [ring(h.coords) for h in q.interiors]).buffer(0) for q in (p.geoms if hasattr(p, 'geoms') else [p])])
green = [curvy(g) for g in of('green') if g.area > 150]; greens = unary_union(green)
fw = [g for g in of('fairway')]; tees = unary_union([curvy(g, 1) for g in of('tee')] + [curvy(g, 1) for g in fw if g.area < 200]); fair = unary_union([curvy(g) for g in fw if g.area > 200])
bunk = unary_union([curvy(g) for g in of('bunker')]).difference(greens.buffer(.6))
SE = [(f['properties'].get('class'), f['properties'].get('subtype'), sh(f)) for f in L('segment')]
paths = unary_union([g.buffer(1.3) for c, s, g in SE if c in ('path', 'footway', 'cycleway', 'service', 'unknown') and g.intersects(BOX)]); roads = unary_union([g.buffer(3) for c, s, g in SE if c in ('residential', 'tertiary') and g.intersects(BOX)])
WF = [(f['properties'].get('class'), sh(f)) for f in L('water')]; PW = [g for c, g in WF if 'Polygon' in g.geom_type and c in ('water', 'pond', 'lagoon') and g.intersects(BOX)]; river = [g for c, g in WF if c in ('river', 'ocean', 'bay', 'strait', 'sea', 'fjord') and 'Polygon' in g.geom_type]
PW += [g for c, g in GO if c in ('water_hazard', 'lateral_water_hazard') and 'Polygon' in g.geom_type and g.intersects(BOX) and g.area < 12000]
turf = unary_union([fair, greens, tees]).buffer(1.2); ponds = [curvy(g) for g in PW if g.area > 120 and g.area < 60000 and g.centroid.y < -300]
blds = [(i, sh(f)) for i, f in enumerate(L('building'))]; blds = [(i, g) for i, g in blds if 'Polygon' in g.geom_type and g.intersects(BOX)]; allb = unary_union([g for _, g in blds])
def sd(mask, s=.6): return ni.gaussian_filter(np.where(mask, ni.distance_transform_edt(mask) - .5, .5 - ni.distance_transform_edt(~mask)), s)
def sdp(poly, X, Y, r=20):
    if poly.is_empty: return np.full(X.shape, -99.)
    poly = poly.intersection(sg.box(X.min() - r, Y.min() - r, X.max() + r, Y.max() + r))
    if poly.is_empty: return np.full(X.shape, -99.)
    p = shapely.points(X, Y); d = shapely.distance(poly.boundary, p); return np.where(shapely.contains_xy(poly, X, Y), d, -d)

pondM = inside(unary_union(ponds).difference(turf.buffer(.8))); lab, n = ni.label(pondM); level = np.array([0] + [np.percentile(F0[lab == k], 12) for k in range(1, n + 1)])
CH = np.where(T0 > -50, T0 - F0, 0); CH[inside(allb.buffer(1.2))] = 0; CH = np.clip(CH, 0, 34); CH[ni.binary_erosion(pondM, iterations=3)] = 0
floor0 = np.clip(ni.gaussian_filter((CH > 3.5).astype(float), 3.0), 0, 1); floor0[inside(unary_union([fair, greens, tees]).buffer(3))] *= .25
# --- every tree top, with height and crown width
cs = ni.gaussian_filter(CH, 1.1); mx = cs == ni.maximum_filter(cs, footprint=np.hypot(*np.mgrid[-2:3, -2:3]) < 2.6); py, px = np.nonzero(mx & (cs > 3)); o = np.argsort(-cs[py, px]); P = []; cell = {}
for k in o:
    x, y, h = px[k], py[k], cs[py[k], px[k]]; rad = 1.5 + .13 * h; c = (x // 6, y // 6)
    if any(math.hypot(q[0] - x, q[1] - y) < max(rad, q[3] * .8) for a in (-1, 0, 1) for b in (-1, 0, 1) for q in cell.get((c[0] + a, c[1] + b), [])): continue
    q = (x, y, h, rad); P.append(q); cell.setdefault(c, []).append(q)
P = np.array(P); yy, xx = np.nonzero(CH > 2.5); d, i = cKDTree(P[:, :2]).query(np.c_[xx, yy], k=1, distance_upper_bound=9); ok = np.isfinite(d); area = np.bincount(i[ok], minlength=len(P)); top = np.zeros(len(P)); np.maximum.at(top, i[ok], CH[yy[ok], xx[ok]])
trees = np.c_[P[:, 0] + RX + .5, P[:, 1] + RY + .5, np.maximum(top, P[:, 2]), np.clip(np.sqrt(area / math.pi), 1.2, 7.5)]; TR = cKDTree(trees[:, :2]); print('trees', len(trees), 'ponds', n, level.round(2))
old = json.load(open(OLD)); o18 = old['holes'][2]; c18, s18 = math.cos(o18['th']), math.sin(o18['th']); LAMP = (o18['lamp'][0] * c18 + o18['lamp'][1] * s18 + o18['tee'][0], -o18['lamp'][0] * s18 + o18['lamp'][1] * c18 + o18['tee'][1]); print('lamp', LAMP)
pine = lambda t: 1 if t[2] > 15.5 and t[3] < t[2] * .27 else 0
b64 = lambda a: base64.b64encode(zlib.compress(a.tobytes(), 9)).decode()
def roof(q):
    x0, y0, x1, y1 = q.bounds; a, b, c, d = [int(v) for v in (x0 - RX, y0 - RY, x1 - RX + 2, y1 - RY + 2)]; a, b, c, d = max(a, 0), max(b, 0), min(c, NW), min(d, NH)
    if c - a < 2 or d - b < 2: return None
    m = shapely.contains_xy(q, XX[b:d, a:c], YY[b:d, a:c])
    if m.sum() < 12: return None
    t = T0[b:d, a:c][m]; t = t[t > -50]; base = float(np.percentile(F0[b:d, a:c][m], 30))
    if len(t) < 8 or float(np.percentile(t, 60)) - base < 2.4: return None
    return base, min(max(float(np.percentile(t, 35)), base + 4), base + (10.4 if q.area > 420 else 7.6))
# hole: back tee, the middle of the hole, which bend the opening flight aims at; the green is the one nearest the last point
ROUTE = {1: [(385, -284), (540, -400), (612, -450), (690, -500)], 2: [(730, -537), (830, -700), (886, -830), (914, -946)], 3: [(914, -993), (800, -1108), (704, -1232), (664, -1295)], 4: [(671, -1326), (650, -1503)],
         5: [(585, -1616), (745, -1606), (862, -1560), (955, -1462), (1011, -1396)], 6: [(1056, -1391), (962, -1262), (912, -1150), (908, -1050)], 7: [(836, -982), (681, -1080)], 8: [(614, -1113), (630, -878), (592, -770), (541, -705)],
         9: [(563, -622), (478, -512), (418, -405), (382, -378)], 10: [(341, -402), (290, -560), (266, -655), (286, -800)], 11: [(350, -823), (386, -1045), (420, -1130), (454, -1206)], 12: [(508, -1247), (385, -1398), (310, -1460), (215, -1495)],
         13: [(161, -1456), (0, -1510), (-85, -1548), (-144, -1600)], 14: [(-184, -1612), (-102, -1459)], 15: [(-159, -1377), (62, -1206), (165, -1115), (208, -1013)]}
META = {}
RNG = np.random.default_rng(5); NR = 56; _u = (np.arange(NR) + .5) / NR; _a = np.arange(NR) * 2.399963; DIRS = np.stack([np.sqrt(_u) * np.cos(_a), np.sqrt(_u) * np.sin(_a), np.sqrt(1 - _u)], 1)  # spread like the light a flat surface gathers
def skylight(wx, wy, Zg):
    """Traces rays from every square metre of ground through the scanned tree crowns to the sky, then adds the light the ground and leaves pass on"""
    V = np.zeros(wx.shape, 'f4'); jit = RNG.random(wx.shape, 'f4'); st = 1.2 * 1.17 ** np.arange(24); G_ = F0.astype('f4'); C_ = CH.astype('f4')
    for dx, dy, dz in DIRS:
        T = np.ones(wx.shape, 'f4'); t = 0.
        for k, l in enumerate(st):
            p = t + l * jit; t += l; ix = np.clip((wx + dx * p - RX).astype(np.int32), 0, NW - 1); iy = np.clip((wy + dy * p - RY).astype(np.int32), 0, NH - 1); g = G_[iy, ix]; h = C_[iy, ix]; z = Zg + .3 + dz * p - g
            T *= np.where(z < -.4, 0, np.where((h > 2.5) & (z < h) & (z > h * .42), math.exp(-.30 * min(l, 3.5)), 1))
        V += T
    V /= NR; B = ni.gaussian_filter(V, 4); return np.clip(V + (1 - V) * (.10 + .32 * B), 0, 1)
def hole(n):
    rt = ROUTE[n]; gr = min(green, key=lambda g: g.distance(sg.Point(rt[-1])))
    if n == 9: gr = unary_union([g for g in green if g.distance(sg.Point(rt[-1])) < 14]); 
    gc = gr.centroid.coords[0]; tx, ty = rt[0]; aim = rt[1] if len(rt) > 2 else gc; th = math.atan2(aim[0] - tx, aim[1] - ty); c, s = math.cos(th), math.sin(th)
    to = lambda x, y: ((x - tx) * c - (y - ty) * s, (x - tx) * s + (y - ty) * c); fro = lambda X, Y: (X * c + Y * s + tx, -X * s + Y * c + ty); tp = lambda q: shapely.transform(q, lambda a: np.stack(to(a[:, 0], a[:, 1]), 1))
    line = sg.LineString(rt[:-1] + [gc]); lp = tp(line); a = np.array(lp.coords); g_ = tp(gr); X0 = int(min(a[:, 0].min() - 66, g_.bounds[0] - 60)); X1 = int(max(a[:, 0].max() + 66, g_.bounds[2] + 60)); Y0 = -46; Y1 = int(max(a[:, 1].max(), g_.bounds[3]) + 62)
    w, h = X1 - X0 + 1, Y1 - Y0 + 1; Y, X = np.mgrid[Y0:Y1 + 1, X0:X1 + 1].astype(float); wx, wy = fro(X, Y)
    rs = lambda A, o=1: ni.map_coordinates(A.astype(float), [wy - RY - .5, wx - RX - .5], order=o, mode='nearest')
    # water level: the pond that covers most of this hole sits just under zero, the others are cut down to it
    pl = lab[np.clip((wy - RY).astype(int), 0, NH - 1), np.clip((wx - RX).astype(int), 0, NW - 1)]; dist = shapely.distance(lp, shapely.points(X, Y)); cnt = np.bincount(pl.ravel(), weights=(1 / (12 + dist)).ravel(), minlength=len(level)); cnt[0] = 0
    lv = level[cnt.argmax()] if cnt.max() > 0 else max(.4, float(np.percentile(rs(F0)[dist < 40], 1)) - .75); lv = min(lv, float(np.percentile(rs(F0)[dist < 30], 3)) - .3); SH = -(lv + .12)
    b0, b1 = int(max(0, wx.min() - RX - 30)), int(min(NW, wx.max() - RX + 30)); a0, a1 = int(max(0, wy.min() - RY - 30)), int(min(NH, wy.max() - RY + 30)); sl = np.s_[a0:a1, b0:b1]; rl = lambda A, o=1: ni.map_coordinates(A.astype(float), [wy - RY - .5 - a0, wx - RX - .5 - b0], order=o, mode='nearest')
    F = F0[sl]; W = pondM[sl]; land = -sd(W, 1.0) if W.any() else np.full(F.shape, 38.); gsd = sdp(greens, XX[sl], YY[sl]); f1 = ni.gaussian_filter(F, .8); f2 = ni.gaussian_filter(F, 2.6); z = np.where(gsd > -30, f1 + (f2 - f1) * np.clip((gsd + 2.5) / 3, 0, 1), f1) + SH
    z = np.maximum(z, .42 + .1 * np.clip(land, 0, 3)); z = np.where(land > 0, z, np.maximum(-1.6, -.35 + land * .3))
    q8 = lambda A, st: np.clip(np.rint(A / st), -127, 127).astype('i1'); H = np.rint(rl(z) * 100).astype('<i2'); dH = np.diff(H, axis=1, prepend=H[:, :1]).astype('<i2'); dH[:, 0] = H[:, 0]; d2 = dH.copy(); d2[1:] -= dH[:-1]; hi = np.frombuffer(d2.tobytes(), 'u1').reshape(-1, 2); ld = rl(land)
    ALLF = unary_union([fair, tees]); layers = dict(h=np.concatenate([hi[:, 0], hi[:, 1]]), fair=q8(sdp(ALLF, wx, wy), .15), green=q8(sdp(greens, wx, wy), .1), bunk=q8(sdp(bunk, wx, wy), .1), land=q8(ld, .3), marsh=q8(np.full(X.shape, -9.), .2), path=q8(sdp(unary_union([paths, roads]), wx, wy), .1), floor=q8(np.where(ld > 0, rs(floor0), 0), 1 / 100), sky=q8(ni.gaussian_filter(skylight(wx, wy, rs(F0)), .8), 1 / 100))
    near = []; TP = tp(tees); mid = fro((X0 + X1) / 2, (Y0 + Y1) / 2); rad = math.hypot(w, h) / 2; wood = []; bx = sg.box(X0, Y0, X1, Y1)
    for k in TR.query_ball_point(mid, rad + 330):
        t = trees[k]; X_, Y_ = to(t[0], t[1])
        if X0 + 3 < X_ < X1 - 3 and Y0 + 3 < Y_ < Y1 - 3:
            H_, r = t[2], t[3]; q = sg.Point(X_, Y_); kd = pine(t); alone = len(TR.query_ball_point(t[:2], 9)) < 3
            if H_ < 9.5 and r < 2.7: kd = 2 if alone or H_ > 5 and int(t[0]) % 3 == 0 else 3
            dl = lp.distance(q)
            if dl < 6.5 or TP.distance(q) < 2.5 or math.hypot(X_, Y_) < 7: continue
            near.append([round(X_, 1), round(Y_, 1), round(H_, 1), round(min(r, max(1.5, dl - 4.2)), 1), kd])
        else:
            dd = bx.distance(sg.Point(X_, Y_))
            if dd < 40 or (dd < 330 and (k * 7919 % 100) < (100 if t[2] > 14 and dd < 120 else 45 if t[2] > 10 else 12)): wood.append([round(float(t[0])), round(float(t[1])), round(float(t[2])), round(float(t[3])), pine(t)])
    bd = []; far_ = sg.box(X0 - 60, Y0 - 20, X1 + 60, Y1 + 90)
    for i, q in blds:
        p = tp(q)
        if not p.intersects(far_): continue
        m = roof(q)
        if m is None: continue
        for a_ in (p.geoms if hasattr(p, 'geoms') else [p]):
            a_ = a_.simplify(.5)
            if a_.area > 25: bd.append(dict(i=i, p=[[round(u, 1), round(v, 1)] for u, v in a_.exterior.coords[:-1]], b=round(m[0] + SH, 1), t=round(m[1] + SH, 1)))
    gp = [q for q in (g_.geoms if hasattr(g_, 'geoms') else [g_])]; gp = max(gp, key=lambda q: q.area); la = to(*LAMP); yd = line.length * 1.09361
    print(n, 'th', round(math.degrees(th)), 'grid', w, h, 'level', round(lv, 2), 'trees', len(near), [sum(t[4] == k for t in near) for k in range(4)], 'wood', len(wood), 'bld', len(bd), 'yards', round(yd), 'z', np.percentile(H / 100, [1, 50, 99]))
    META[n] = dict(route=[[round(u), round(v)] for u, v in list(lp.coords)[1:]], yards=round(yd))
    out = dict(n=n, x0=X0, y0=Y0, w=w, h=h, tee=[tx, ty], th=round(th, 5), r=b64(np.concatenate([l.ravel().view('u1') for l in layers.values()])), layers=list(layers), trees=near, bld=bd, pier=[], wall=[], lamp=[round(v, 1) for v in la], green=[[round(u, 1), round(v, 1)] for u, v in gp.exterior.coords[::2]], wood=wood)
    json.dump(out, open(f'{OUT}/h{n:02d}.json', 'w'), separators=(',', ':'))
    if PRE:
        S = 3; im = np.zeros((h, w, 3)); hz = H / 100; gy, gx = np.gradient(ni.gaussian_filter(hz, .5)); hs = np.clip(.78 + (-gx + gy) * 1.6, .3, 1.35)[..., None]; im[:] = [80, 118, 62]; im = im * (1 - .5 * np.clip(rs(floor0), 0, 1))[..., None]
        for mk, col in ((layers['path'] > 0, (190, 180, 165)), (layers['fair'] > 0, (120, 175, 85)), (layers['green'] > 0, (175, 225, 130)), (layers['bunk'] > 0, (235, 222, 190)), (ld <= 0, (60, 110, 150))): im[mk] = col
        I = Image.fromarray(np.clip(im * hs, 0, 255).astype('u1')[::-1]).resize((w * S, h * S), 0); dr = ImageDraw.Draw(I); pp = lambda x, y: ((x - X0) * S, (Y1 - y) * S)
        for e in bd: dr.polygon([pp(*v) for v in e['p']], outline='#fff')
        for t in near: x, y = pp(t[0], t[1]); r = t[3] * S; dr.ellipse((x - r, y - r, x + r, y + r), outline=['#0a4012', '#053030', '#e0ff40', '#80a050'][t[4]])
        dr.line([pp(*v) for v in lp.coords], fill='#f22', width=2); I.save(f'{PRE}/h{n:02d}.png')
for n in ONLY or sorted(ROUTE): hole(n) if n in ROUTE else None
print(json.dumps(META))
if not ONLY or 0 in ONLY:
    # the land all round: tree tops, ground or sea every 10 m inside the scan, land or water every 60 m far outside it
    sea = ni.binary_opening(F0 < .42, iterations=2) | inside(unary_union([g for g in river]).intersection(BOX)); k = 10; can = np.where(sea, np.where((F0 > .02), .05, -3.), np.maximum(F0 - .9, .3) + CH); can[pondM] = .2; B = can[:NH // k * k, :NW // k * k].reshape(NH // k, k, NW // k, k); far = np.where((B > -2.5).mean((1, 3)) > .5, np.percentile(B, 62, axis=(1, 3)), -3)
    RV = unary_union(river); shapely.prepare(RV); W0, K = -3000, 60; n_ = 110; gx = W0 + (np.arange(n_) + .5) * K; gy = -4200 + (np.arange(n_) + .5) * K; U, V = np.meshgrid(gx, gy); wide = (~shapely.contains_xy(RV, U, V)).astype(int); MA = unary_union([g for c, g in WF if c in ('lagoon', 'swamp') and g.area > 5e5]); wide[shapely.contains_xy(MA, U, V)] = 2
    json.dump(dict(credit=old['credit'], far=dict(x0=RX, y0=RY, k=k, w=far.shape[1], h=far.shape[0], z=np.rint(np.clip(far, -3, 34) * 4).astype(int).ravel().tolist()), wide=dict(x0=W0, y0=-4200, k=K, w=n_, h=n_, z=''.join(map(str, wide.ravel())))), open(f'{OUT}/island.json', 'w'), separators=(',', ':'))
    for h in old['holes']:  # their own surroundings, a little wider than the hole
        th = h['th']; c, s = math.cos(th), math.sin(th); tx, ty = h['tee']; w = []
        for t in old['wood']:
            X, Y = (t[0] - tx) * c - (t[1] - ty) * s, (t[0] - tx) * s + (t[1] - ty) * c
            if h['x0'] + 3 < X < h['x0'] + h['w'] - 4 and h['y0'] + 3 < Y < h['y0'] + h['h'] - 4: continue
            w.append(t)
        Y, X = np.mgrid[h['y0']:h['y0'] + h['h'], h['x0']:h['x0'] + h['w']].astype(float); wx, wy = X * c + Y * s + tx, -X * s + Y * c + ty
        sk = np.clip(np.rint(ni.gaussian_filter(skylight(wx, wy, ni.map_coordinates(F0, [wy - RY - .5, wx - RX - .5], order=1, mode='nearest')), .8) * 100), 0, 100).astype('i1'); h = dict(h, layers=h['layers'] + ['sky'], r=base64.b64encode(zlib.compress(zlib.decompress(base64.b64decode(h['r'])) + sk.tobytes(), 9)).decode())
        json.dump(dict(h, wood=w), open(f"{OUT}/h{h['n']}.json", 'w'), separators=(',', ':'))
    if PRE: Image.fromarray(np.clip((far + 3) * 8, 0, 255).astype('u1')[::-1]).resize((760, 840), 0).save(f'{PRE}/far.png'); Image.fromarray((wide * 120).astype('u1')[::-1]).resize((660, 660), 0).save(f'{PRE}/wide.png')
