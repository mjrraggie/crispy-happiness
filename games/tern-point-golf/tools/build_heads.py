"""Builds golfer/heads.json and golfer/h_*.webp: a different head for each golfer, made from several Rocketbox people (MIT licence).
All of them share one mesh layout for the face, so bone structure, skin and beards can be mixed freely; the rest is sculpted here, by numbers.
Usage: python3 -I build_heads.py <microsoft-rocketbox/Assets> <golfer folder> [names]     needs numpy, scipy, pillow"""
import base64, glob, json, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import *
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as gauss
A, G = sys.argv[1].rstrip('/') + '/Avatars/Adults/', sys.argv[2].rstrip('/') + '/'; ONLY = sys.argv[3:]; N = 2048

# --- the game's head, and where each of its corners sits on every other person
b = base64.b64decode(json.load(open(G + 'golfer.json'))['data']); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n; p = next(q for q in h['parts'] if q['name'] == 'head'); c = p['n']
V = np.frombuffer(b, '<u2', c * 3, o + p['p']).reshape(-1, 3) / 65535 * (np.array(p['hi']) - p['lo']) + p['lo']; U = np.frombuffer(b, '<f4', c * 2, o + p['uv']).reshape(-1, 2); I = np.frombuffer(b, '<u2', p['ni'], o + p['ix']).reshape(-1, 3)
def person(k):
    t = os.path.join(os.environ.get('HEADS_TMP', ''), f'head{k}.npy')
    if os.environ.get('HEADS_TMP') and os.path.exists(t): return np.load(t)
    out = person_(k); os.environ.get('HEADS_TMP') and np.save(t, out); return out
def person_(k):
    obj, con = nodes(f'{A}Male_Adult_{k:02d}/Export/Male_Adult_{k:02d}_facial.fbx'); g = next(q for q in obj.values() if q[0] == 'Geometry' and q[1][2] == 'Mesh'); P = kid(g, 'Vertices')[1][0].reshape(-1, 3) * .01; P = P if np.ptp(P[:, 1]) > 1.5 else P @ UP.T
    ix = kid(g, 'PolygonVertexIndex')[1][0]; F = np.where(ix < 0, ~ix, ix).reshape(-1, 3); u = kid(g, 'LayerElementUV'); uv = kid(u, 'UV')[1][0].reshape(-1, 2)[kid(u, 'UVIndex')[1][0]].reshape(-1, 3, 2); M = kid(kid(g, 'LayerElementMaterial'), 'Materials')[1][0]
    mats = [obj[q[1]][1][1].split('\0')[0].lower() for q in con if q[1] in obj and obj[q[1]][0] == 'Material']; m = M == next(i for i, q in enumerate(mats) if q.endswith('head')); f, uv = F[m], uv[m]; _, cand = cKDTree(uv.mean(1)).query(U, k=24)
    A_, B_, C_ = uv[:, 0], uv[:, 1], uv[:, 2]; det = (B_[:, 0] - A_[:, 0]) * (C_[:, 1] - A_[:, 1]) - (C_[:, 0] - A_[:, 0]) * (B_[:, 1] - A_[:, 1]); best = np.full(c, 1e9); out = np.zeros((c, 3))
    for j in range(24):
        q = cand[:, j]; d = U - A_[q]; dt = np.where(abs(det[q]) < 1e-12, 1e-12, det[q]); v = (d[:, 0] * (C_[q, 1] - A_[q, 1]) - (C_[q, 0] - A_[q, 0]) * d[:, 1]) / dt; w = ((B_[q, 0] - A_[q, 0]) * d[:, 1] - d[:, 0] * (B_[q, 1] - A_[q, 1])) / dt
        bc = np.clip(np.stack([1 - v - w, v, w], 1), 0, 1); bc /= bc.sum(1, keepdims=True); pos = (P[f[q]] * bc[:, :, None]).sum(1); e = np.linalg.norm((uv[q] * bc[:, :, None]).sum(1) - U, axis=1) + np.where((np.sign(pos[:, 0]) != np.sign(V[:, 0])) & (abs(V[:, 0]) > .012) & (abs(pos[:, 0]) > .006), .05, 0); g_ = e < best - 1e-9; best[g_] = e[g_]; out[g_] = pos[g_]
    out[best > .004] = np.nan; return out * 1.02
_, WELD = np.unique(V.round(5), axis=0, return_inverse=True); WELD = WELD.ravel(); nW = WELD.max() + 1; cntW = np.bincount(WELD, minlength=nW)
def norms(X):
    fn = np.cross(X[I[:, 1]] - X[I[:, 0]], X[I[:, 2]] - X[I[:, 0]]); w = np.zeros((nW, 3)); [np.add.at(w, WELD[I[:, i]], fn) for i in range(3)]; w /= np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-12); return w[WELD]
E_ = np.concatenate([WELD[I[:, [0, 1]]], WELD[I[:, [1, 2]]], WELD[I[:, [2, 0]]]])
def relax(D, k):  # even out a field of movements over the skin
    w = np.stack([np.bincount(WELD, D[:, i], nW) / cntW for i in range(3)], 1); deg = np.maximum(np.bincount(E_[:, 0], minlength=nW) + np.bincount(E_[:, 1], minlength=nW), 1)[:, None]
    for _ in range(k): q = np.zeros_like(w); np.add.at(q, E_[:, 0], w[E_[:, 1]]); np.add.at(q, E_[:, 1], w[E_[:, 0]]); w = .5 * w + .5 * q / deg
    return w[WELD]
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); x_, y_, z_ = V.T; ax, sg = np.abs(x_), np.sign(x_); SK = U[:, 1] > .42; EYE = ~SK & (U[:, 0] < .4) & (U[:, 0] > .15)
KEEP = st(1.744, 1.727, y_) * st(1.545, 1.590, y_)  # the skull under the cap and the neck inside the collar stay as they are
BACK = 1 - st(.00, -.035, z_) * st(1.60, 1.63, y_) * .75
ears = SK & (ax > .0735) & (y_ > 1.655) & (y_ < 1.752) & (z_ > -.012) & (z_ < .046)
_cache = {}
def delta(k):
    if k not in _cache:
        D = np.zeros_like(V)
        if k != 8: D = person(k) - person8; bad = np.isnan(D).any(1); D[bad] = 0; D -= D[EYE & (x_ > 0)].mean(0) * [0, 1, 1]; D[EYE] = 0
        _cache[k] = D
    return _cache[k]
person8 = person(8); B = lambda cx, cy, cz, rx, ry, rz: np.exp(-((ax - cx) / rx) ** 2 - ((y_ - cy) / ry) ** 2 - ((z_ - cz) / rz) ** 2) * SK
def sculpt(s):  # millimetres, both sides alike. Each name is a place on the face: out (away from the middle), up, forward
    D = np.zeros_like(V); add = lambda w, a, b_, c_: D.__iadd__(np.stack([sg * np.minimum(1, ax / .012) * w * a, w * b_, w * c_], 1) * .001)
    W = dict(jaw=(.062, 1.640, .070, .024, .024, .034), jowl=(.046, 1.622, .090, .022, .018, .028), cheek=(.045, 1.676, .114, .020, .020, .026), bone=(.058, 1.702, .096, .020, .016, .030), chin=(0, 1.615, .130, .026, .020, .034), chinw=(.022, 1.615, .120, .014, .018, .024), nose=(0, 1.690, .156, .014, .013, .024), ridge=(0, 1.710, .142, .010, .012, .016), wing=(.0175, 1.679, .134, .009, .009, .016), root=(0, 1.677, .140, .014, .008, .016), brow=(.026, 1.734, .124, .024, .009, .020), lid=(.024, 1.7265, .112, .020, .006, .018), lidl=(.024, 1.7125, .110, .018, .005, .018), lipu=(0, 1.6585, .138, .022, .0055, .020), lipl=(0, 1.6475, .136, .020, .0060, .020), corner=(.026, 1.652, .124, .010, .009, .016), under=(0, 1.598, .095, .050, .016, .034), neck=(.050, 1.585, .03, .040, .040, .06), temple=(.068, 1.726, .070, .016, .018, .030), fold=(.034, 1.668, .126, .008, .016, .016), occ=(0, 1.702, -.080, .055, .020, .050), nape=(0, 1.674, -.066, .050, .019, .045), backs=(.058, 1.690, -.045, .030, .030, .036))
    for k, v in s.items():
        if k in W: add(B(*W[k]), *v)
    e = st(.072, .083, ax) * B(.080, 1.708, .018, .03, .036, .034); add(e, s.get('ears', 0), 0, 0); q = s.get('face', 0); low = st(1.690, 1.610, y_) * st(1.560, 1.600, y_) * st(-.01, .05, z_); add(low, 0, -q, 0); return D

# --- pictures
pic = {}
def tex(k, kind='color'):
    if (k, kind) not in pic: pic[k, kind] = np.asarray(Image.open(glob.glob(f'{A}Male_Adult_{k:02d}/Textures/*_head_{kind}.tga')[0]).convert('RGB')).astype(np.float32) / 255
    return pic[k, kind]
lin = lambda v: np.power(np.clip(v, 0, 1), 2.2); un = lambda v: np.power(np.clip(v, 0, 1), 1 / 2.2); rgb = lambda s: lin(np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255).astype(np.float32); Lm = lambda a: a @ np.array([.3, .59, .11], np.float32)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); sd = np.abs(xx - 1028); face_ = ~(((xx < 440) & (yy > 1225)) | ((xx < 760) & (yy > 1680)))
def poly(pts, r, mirror=True):
    im = Image.new('L', (N, N)); d = ImageDraw.Draw(im); d.polygon(pts, fill=255); mirror and d.polygon([(2056 - a, e) for a, e in pts], fill=255); return gauss(np.asarray(im).astype(np.float32) / 255, r)
blob = lambda cx, cy, rx, ry: np.exp(-((sd - cx) / rx) ** 2 - ((yy - cy) / ry) ** 2)
def noise(seed, r): a = gauss(np.random.default_rng(seed).normal(0, 1, (N, N)).astype(np.float32), r); return a / a.std()
def strands(k):  # the light and dark of single hairs in a photographed beard or head of hair, 0 to 1
    l = Lm(lin(tex(k))); m = gauss(l, 14); s = np.sqrt(gauss((l - m) ** 2, 26)) + 1e-4; return np.clip((l - m) / s * .22 + .5, 0, 1)
REG = {'chin': poly([(1028, 905), (965, 915), (905, 935), (850, 985), (860, 1060), (950, 1095), (1028, 1100)], 20), 'jaw': poly([(600, 800), (655, 800), (720, 890), (820, 950), (905, 950), (900, 1085), (790, 1050), (690, 975), (615, 880)], 20), 'cheek': poly([(640, 760), (700, 800), (790, 860), (860, 890), (900, 870), (905, 960), (800, 960), (700, 900), (640, 830)], 24), 'side': poly([(590, 600), (652, 610), (664, 790), (655, 850), (600, 810)], 11), 'stache': poly([(1028, 758), (975, 752), (925, 772), (896, 806), (884, 850), (900, 905), (922, 880), (925, 832), (960, 806), (1028, 800)], 8), 'soul': poly([(1028, 872), (1004, 874), (1000, 908), (1028, 920)], 8), 'neck': poly([(1028, 1085), (900, 1075), (780, 1040), (720, 1010), (800, 1100), (920, 1150), (1028, 1160)], 26)}
BROW = np.clip(poly([(985, 512), (930, 484), (868, 482), (790, 528), (806, 552), (880, 526), (985, 552)], 5) * 1.15, 0, 1); NECK = st(1150, 1235, yy) * face_; LIPS = np.maximum(poly([(1028, 808), (985, 805), (908, 832), (985, 862), (1028, 866)], 4), 0); s19, s4, s8h, s5 = strands(19), strands(4), strands(8), strands(5)
t8 = lin(tex(8)); hl = tex(8).mean(2); side_ = np.minimum(xx, N - 1 - xx); HAIR8 = gauss(((hl < .40) & (yy < 760) & ((side_ < 660) | (yy < 330)) & ~((side_ > 400) & (side_ < 560) & (yy > 605))).astype(np.float32), 7) * (yy < 900); HAIR8 = np.clip(HAIR8 * 1.7, 0, 1) * np.clip((.60 - hl) * 5, 0, 1)
ZONE = np.clip(gauss(((side_ < 705) & (yy < 600) | (side_ < 470) | (yy < 330)).astype(np.float32), 16), 0, 1)  # scalp and nape come from one person, so every hairline can be cut alike
def skinmean(a): q = a[640:740, 860:940].reshape(-1, 3); r = a[640:740, 1116:1196].reshape(-1, 3); return np.median(np.concatenate([q, r]), 0)
def paint(s):
    a = lin(tex(s['skin'])); tgt = rgb(s['tone']); a = a * (tgt / skinmean(a)); e = t8 * (tgt / skinmean(t8)); body = face_[..., None]; H = ZONE * 1.
    a = np.maximum(a + (a - gauss(a, (5, 5, 0))) * s.get('pore', .35), 0)  # crisper pores
    a = a * (1 - NECK[..., None]) + e * .86 * NECK[..., None]; sc = a * (1 - H[..., None]) + e * H[..., None]; raw = lin(tex(s['skin']))
    # one even skin under the hair, a little stubble in it, then the cut on top
    hm = HAIR8 * np.maximum(H, (yy > 560) * (side_ > 560)) if s.get('side8', 1) else HAIR8 * H; under = (gauss(sc * (1 - np.clip(hm * 1.6, 0, 1))[..., None], (30, 30, 0)) / np.maximum(gauss(1 - np.clip(hm * 1.6, 0, 1), 30), .04)[..., None]); under = np.minimum(under, tgt * .95) * (1 + .05 * noise(3, 1.3)[..., None]); hc = rgb(s['hair'])
    if s.get('short'):  # clipped hair: real scalp under it, and no long strands left on the nape
        sk = tgt * (1 + .05 * noise(81, 1.2) + .05 * noise(82, 14))[..., None]; under = sk * np.array([.66, .68, .72], np.float32); nap = (st(650, 730, sd) * st(690, 760, yy) * (1 - st(1000, 1080, yy)))[..., None]; sc = sc * (1 - nap) + sk * (.90 + .10 * st(780, 980, yy))[..., None] * nap
    fz = np.clip(st(s['cut'][0], s['cut'][1], yy) * st(300, 420, side_) + st(s['cut'][0] + 60, s['cut'][1] + 120, yy), 0, 1); dens = hm * (1 - fz * s['fade']); sh = s.get('short', 0); hl = s8h * (1 - sh) + np.clip(.46 + .17 * noise(77, .8) + .05 * noise(78, 6), 0, 1) * sh; dens = dens * (1 - .15 * sh * st(260, 520, yy)); stub = np.clip(noise(5, 1.) * .5 + .45, 0, 1); cov = np.clip(dens * (.35 + 1.1 * (1 - hl) + .0) * 1.35 + (dens > .05) * dens * .2, 0, 1) * (1 - .35 * fz * stub)
    if sh: cov = cov * (1 - sh) + sh * np.clip(dens, 0, 1) * np.clip(.98 + .24 * noise(79, .9) + .06 * noise(80, 5), .30, 1)  # a buzz: dots of hair with scalp between them
    hcol = hc * (.38 + 1.25 * hl[..., None]) * (1 + .10 * noise(9, 40)[..., None]); base = np.where(hm[..., None] > .01, sc * (1 - np.clip(hm * 1.4, 0, 1)[..., None]) + under * np.clip(hm * 1.4, 0, 1)[..., None], sc); out = base * (1 - cov[..., None]) + hcol * cov[..., None]
    # brows keep their own hairs and take a new colour
    bl = Lm(raw); bx = BROW; bz = bx * np.clip((gauss(bl, 60) * s.get('browcut', .62) - bl) / (gauss(bl, 60) * .30 + 1e-4), 0, 1); bz = gauss(bz, 1.2) * st(470, 486, yy) * st(575, 555, yy)
    if s.get('brow8'): q8 = np.clip((gauss(Lm(t8), 60) * .62 - Lm(t8)) / (gauss(Lm(t8), 60) * .30 + 1e-4), 0, 1) * bx; q8 = gauss(q8, 1.2) * st(470, 486, yy) * st(560, 545, yy); bz = np.maximum(bz * .5, q8)
    bz = np.clip(bz * s.get('thickbrow', 1), 0, 1)[..., None]; out = out * (1 - bz) + rgb(s['brow']) * (.45 + 1.1 * np.clip(bl / .10, 0, 1.3))[..., None] * bz
    # colour that sits in living skin: redder nose, cheeks and ears, cooler beard line, sun spots
    red = s.get('rosy', .5) * (1.0 * blob(165, 690, 75, 60) + .9 * blob(0, 705, 55, 42) + .7 * np.clip(gauss(((side_ > 480) & (side_ < 620) & (yy > 590) & (yy < 880)).astype(np.float32), 14), 0, 1) + .35 * blob(0, 980, 90, 50)) * (1 + .35 * noise(12, 9)) * (1 - ZONE); out = out * np.exp(-np.clip(red, 0, 1.4)[..., None] * np.array([.02, .17, .17], np.float32) * 1.6)
    if s.get('spots'): q = np.clip(noise(21, 2.6) - (2.35 - s['spots']), 0, 1) * (1 - H) * (yy < 1000) * st(360, 300, sd); out = out * np.exp(-q[..., None] * np.array([.18, .30, .34], np.float32))
    if s.get('weather'): q = np.clip(noise(25, 16) * .5 + .3, 0, 1) * (1 - H) * s['weather']; out = out * np.exp(-q[..., None] * np.array([.02, .09, .10], np.float32))
    # the beard, hair by hair from photographed ones
    bd = s.get('beard', {}); D = np.zeros((N, N), np.float32)
    for k, v in bd.items(): D = D + REG[k] * v
    D = np.clip(D, 0, 1.15) * (1 - LIPS); hs = np.clip(.62 * s19 + .38 * s4, 0, 1) if s.get('strand') != 5 else s5; pat = .5 + .5 * np.clip(noise(31, 5) * .35 + noise(33, 22) * .35, -1, 1); cv = np.clip(D ** .8 * (.58 + .75 * np.clip((hs - .30) * 1.7, 0, 1)) * (.78 + .44 * pat), 0, .97); cv = np.where(D > .02, cv, 0) * s.get('thick', 1)
    bc = rgb(s['bcol']) * (1 - REG['stache'][..., None] * .25 * s.get('sdark', 1)); b2 = rgb(s.get('bcol2', s['bcol'])); mixn = np.clip(.5 + .38 * gauss(noise(41, 1.0), (4, .6)) / .42 + .22 * noise(43, 30), 0, 1)[..., None]; bcol = (bc * (1 - mixn) + b2 * mixn) * (.30 + 1.15 * hs[..., None]); shade = 1 - .26 * np.clip(D, 0, 1)[..., None]  # skin is darker between the hairs
    out = out * shade; out = out * (1 - cv[..., None]) + bcol * cv[..., None]
    if s.get('grey5'):  # his own photographed beard, trimmed close and let silver through
        m5 = np.clip(sum(REG[k] for k in ('chin', 'jaw', 'cheek', 'side', 'stache')), 0, 1)[..., None]; l5 = np.clip(Lm(raw) / .36, .05, 1.9)[..., None]; m5 = m5 * (.62 - .28 * REG['stache'] - .10 * REG['cheek'])[..., None]; out = out * (1 - m5) + (rgb('#aca398') * l5 ** .95) * m5
    lip = LIPS[..., None] * (yy < 880)[..., None]; out = out * (1 - lip * .55) + (rgb(s.get('lips', '#b9776c')) * (Lm(a) / max(1e-4, float(np.median(Lm(a)[815:850, 980:1076]))))[..., None] ** .8) * lip * .55
    out = np.where(body, out, raw); eye = np.hypot(xx - 540.7, yy - 1911); ir = (st(38, 33, eye) * st(12, 15, eye))[..., None]; out = out * (1 - ir) + np.clip(raw * rgb(s['eye']) / .18, 0, 1) * ir; white = ((xx < 720) & (yy > 1700) & (xx > 400))[..., None] * (1 - ir) * (eye > 15)[..., None]; out = out * (1 - white) + out * np.array([.66, .62, .58], np.float32) * white
    hairall = np.clip(cov + bz[..., 0] * .8, 0, 1) * face_; gl = {'beard': np.clip(cv * 1.1, 0, 1) * face_, 'hair': hairall, 'hs': hs, 'D': D}
    return np.clip(out, 0, 1), gl
def normal(s, gl):
    a, e = tex(s['skin'], 'normal') * 2 - 1, tex(8, 'normal') * 2 - 1; H = ZONE[..., None]; q = a * (1 - H) + e * H; hgt = gl['hs'] * gl['beard'] * 1.6 + s8h * gl['hair'] * 1.2; gx, gy = np.gradient(gauss(hgt, .8), axis=1), np.gradient(gauss(hgt, .8), axis=0); q[..., 0] -= gx * .9; q[..., 1] += gy * .9; q[..., :2] *= s.get('crease', 1); q /= np.linalg.norm(q, axis=2, keepdims=True); return q * .5 + .5

# --- the people. mix: whose bones; skin: whose skin; then millimetres of sculpting, judged from photographs
CAST = {
 'morgan': dict(mix={20: .62, 8: .38}, shape=dict(jaw=(1.2, 0, 1), jowl=(-.6, 0, .6), chin=(0, -1.5, 1.6), chinw=(1.2, 0, 0), brow=(0, -1.6, 2.6), lid=(0, -.9, .6), nose=(0, .6, 2.6), ridge=(0, 0, 2.2), wing=(-.6, 0, 0), bone=(.8, 0, 1.2), cheek=(-1.2, 0, -1.2), ears=1.6, face=1.0, under=(0, 1.5, -1), occ=(0, 0, 5.0), nape=(0, 0, 6.0), backs=(-4.0, 0, 1.0)), skin=20, tone='#bd8c72', hair='#4f3a2b', cut=(430, 860), fade=.95, short=1, brow='#3f2d22', brow8=1, thickbrow=1.25, rosy=.45, pore=.45, beard=dict(chin=1.05, jaw=1.0, cheek=.52, side=.66, stache=.92, soul=.8, neck=.24), bcol='#4a3222', bcol2='#744f35', eye='#8a98a0', lips='#b97c70', weather=.35),
 'colin': dict(mix={6: .42, 16: .30, 8: .28}, shape=dict(jaw=(-1.8, 0, 0), jowl=(-1.6, 0, 0), cheek=(.3, 0, .6), nose=(1.0, .8, -.6), ridge=(0, 0, -1.0), wing=(1.0, 0, 0), brow=(0, .6, -.6), lid=(0, -1.5, .6), lidl=(0, .8, 0), chin=(.8, 0, .6), lipu=(0, 0, -.6), ears=.8), skin=6, tone='#c68f78', hair='#4c3626', cut=(700, 840), fade=.25, brow='#5f4530', browcut=.66, rosy=1.15, pore=.3, beard=dict(chin=.72, jaw=.40, cheek=.12, side=.10, stache=.42, soul=.5, neck=.10), bcol='#74502f', bcol2='#a67a50', eye='#8d9488', lips='#c27f74'),
 'grayson': dict(mix={7: .55, 16: .45}, shape=dict(jaw=(-.8, 0, 0), jowl=(-1.4, 0, 0), chin=(-.6, -2.2, 1.4), bone=(1.4, 0, 1.0), cheek=(-1.0, 0, -.6), brow=(0, -1.2, 2.2), lid=(0, -1.7, .8), lidl=(0, .7, 0), nose=(.8, -1.0, 1.4), ridge=(0, 0, 1.6), wing=(1.2, 0, 0), corner=(1.0, 0, 0), ears=4.2, face=2.0), skin=7, tone='#c18e73', hair='#694a31', cut=(430, 640), fade=.90, brow='#5b3f2b', thickbrow=1.15, rosy=.75, pore=.45, spots=.75, beard=dict(chin=1.05, jaw=1.0, cheek=.42, side=.50, stache=.50, soul=.65, neck=.28), bcol='#4f2f1b', bcol2='#80502e', eye='#9aa08a', lips='#b87266', weather=.3),
 'mike': dict(mix={5: .72, 13: .28}, shape=dict(jaw=(-2.8, 0, 0), jowl=(-5.0, .8, 0), cheek=(-1.4, 0, 0), under=(0, 2.0, -2), nose=(1.4, -1.0, 2.0), ridge=(0, 0, 2.2), wing=(.8, 0, 0), brow=(0, -.8, 2.2), lid=(0, -1.0, .4), ears=2.8, chin=(-.6, 0, 1.2), fold=(0, 0, .8)), skin=5, side8=0, tone='#b87d66', hair='#8f8a84', cut=(500, 690), fade=.80, brow='#8a7a6c', browcut=.70, rosy=.95, pore=.5, spots=.55, weather=.8, crease=1.25, beard=dict(chin=.55, jaw=.45, cheek=.30, side=.25, stache=.55, soul=.5), strand=5, grey5=1, bcol='#8d8176', bcol2='#e2ddd6', sdark=1.6, eye='#8fa0a8', lips='#ab7265'),
 'matty': dict(mix={3: .85, 16: .15}, shape=dict(jaw=(2.2, 0, 0), jowl=(2.4, -1, 0), cheek=(2.6, -.8, 2.2), under=(0, -4, 5), nose=(1.2, 0, .6), wing=(1.0, 0, 0), lid=(0, -1.2, .8), ears=2.0, fold=(0, 0, 1.0), chin=(1, 0, 0)), skin=3, tone='#cb917e', hair='#cfc3ac', cut=(700, 840), fade=.1, brow='#b9a48c', browcut=.72, rosy=1.3, pore=.45, weather=.7, spots=.5, crease=1.3, beard=dict(chin=.10, jaw=.08, stache=.06), bcol='#c9b9a2', bcol2='#e6ddd0', eye='#9db2c0', lips='#b9786e'),
 'zach': dict(mix={2: .58, 20: .30, 8: .12}, shape=dict(jaw=(.6, 0, 0), chin=(.6, -1.0, 1.4), nose=(0, 0, 1.4), ridge=(0, 0, 1.6), brow=(0, -1.0, 1.6), bone=(.8, 0, .8), ears=1.2, face=.8), skin=2, tone='#b6866b', hair='#33251b', cut=(480, 690), fade=.84, brow='#2e211a', brow8=1, thickbrow=1.3, rosy=.35, pore=.4, beard=dict(chin=1.15, jaw=1.12, cheek=.70, side=.85, stache=.95, soul=.9, neck=.35), bcol='#33231a', bcol2='#4e3626', eye='#6a543e', lips='#ad7366', weather=.3)}
save = lambda a, f, z, q: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).resize((z, z), Image.LANCZOS).save(G + f, quality=q, method=6)
base = norms(V)
def shape(s):
    D = sum(delta(k) * w for k, w in s['mix'].items()); D = D * (KEEP * BACK)[:, None] * SK[:, None]; lid = np.clip(B(.024, 1.7195, .110, .022, .012, .020) * 1.5 + .55, 0, 1)[:, None]; D = D * lid + relax(D, 5) * (1 - lid) + sculpt(s['shape']) * KEEP[:, None] * SK[:, None]; D[np.abs(D).max(1) < 2e-5] = 0
    D[~SK & ~EYE] += D[SK & (ax < .02) & (np.abs(y_ - 1.652) < .02) & (z_ > .12)].mean(0) * [0, 1, 1]; return D  # teeth and tongue go with the lips
def picture(name):
    s = CAST[name]; col, gl = paint(s); save(un(col), f'h_{name}.webp', 2048, 84); save(normal(s, gl), f'h_{name}_n.webp', 1024, 88); save(np.stack([gl['beard'], gl['hair'], gl['hs']], 2), f'h_{name}_m.webp', 512, 84); return f'{name} ' + ' '.join(str(os.path.getsize(f'{G}h_{name}{q}.webp') // 1024) for q in ('', '_n', '_m')) + ' KB'
if __name__ == '__main__':
    out, data = {}, b''; wid = lambda X: (X[SK & (y_ > 1.60) & (y_ < 1.66) & (z_ > .03)][:, 0].max() * 2000).round(1)
    for name, s in CAST.items():
        D = shape(s); dn = norms(V + D) - base; out[name] = {'n': c, 'd': len(data)}; data += np.round(D * 1e6).clip(-32767, 32767).astype('<i2').tobytes(); out[name]['m'] = len(data); data += np.round(dn * 100).clip(-127, 127).astype('i1').tobytes(); data += b'\0' * (len(data) % 2); print(name, 'largest mm', (np.linalg.norm(D, axis=1).max() * 1000).round(1), 'jaw width', wid(V + D), 'of', wid(V))
    json.dump({'heads': out, 'data': base64.b64encode(data).decode()}, open(G + 'heads.json', 'w'), separators=(',', ':')); print('heads.json', os.path.getsize(G + 'heads.json') // 1024, 'KB')
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as ex: [print(r) for r in ex.map(picture, [k for k in CAST if not ONLY or k in ONLY])]
