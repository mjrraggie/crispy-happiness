"""Builds golfer.json and its textures from two people in Microsoft's Rocketbox avatar library (MIT licence):
the body and clothes of one, redressed as a golfer, and the head of another. The cap and glove are made here.
Usage: python3 -I build_golfer.py <microsoft-rocketbox/Assets/Avatars> <output folder>     needs numpy, pillow"""
import base64, json, struct, sys, zlib
import numpy as np
from PIL import Image, ImageFilter
A, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
BODY, HEAD, LEGS = ('Professions/Police_Male_05', 'm169'), ('Adults/Male_Adult_08', 'm014'), ('Professions/Sports_Male_04', None)

# --- read a binary FBX file: mesh, corner normals and uvs, materials, bone weights and bone positions
def fbx(path):
    d = open(path, 'rb').read(); assert d[:18] == b'Kaydara FBX Binary' and struct.unpack('<I', d[23:27])[0] < 7500
    def node(p):
        end, cnt, _ = struct.unpack('<III', d[p:p + 12]); nl = d[p + 12]; q = p + 13 + nl; name = d[p + 13:q].decode(); props = []; subs = []
        if end == 0: return None, p + 13
        for _ in range(cnt):
            t = chr(d[q]); q += 1
            if t in 'CB': props.append(d[q]); q += 1
            elif t in 'YIFDL': f, z = {'Y': ('<h', 2), 'I': ('<i', 4), 'F': ('<f', 4), 'D': ('<d', 8), 'L': ('<q', 8)}[t]; props.append(struct.unpack(f, d[q:q + z])[0]); q += z
            elif t in 'SR': z = struct.unpack('<I', d[q:q + 4])[0]; props.append(d[q + 4:q + 4 + z].decode('utf8', 'replace') if t == 'S' else None); q += 4 + z
            else: z, enc, cl = struct.unpack('<III', d[q:q + 12]); b = d[q + 12:q + 12 + cl]; q += 12 + cl; props.append(np.frombuffer(zlib.decompress(b) if enc else b, {'f': '<f4', 'd': '<f8', 'l': '<i8', 'i': '<i4', 'b': 'u1'}[t], z))
        while q < end:
            k, q = node(q)
            if k is None: break
            subs.append(k)
        return (name, props, subs), end
    p = 27; top = []
    while p < len(d):
        k, p = node(p)
        if k is None: break
        top.append(k)
    kid = lambda n, k: next((c for c in n[2] if c[0] == k), None); root = ('', [], top); obj = {k[1][0]: k for k in kid(root, 'Objects')[2]}; con = [c[1] for c in kid(root, 'Connections')[2]]
    up = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); g = next(o for o in obj.values() if o[0] == 'Geometry'); P = up(kid(g, 'Vertices')[1][0].reshape(-1, 3)) * .01; ix = kid(g, 'PolygonVertexIndex')[1][0]; F = np.where(ix < 0, ~ix, ix).reshape(-1, 3)
    u = kid(g, 'LayerElementUV'); UV = kid(u, 'UV')[1][0].reshape(-1, 2)[kid(u, 'UVIndex')[1][0]].reshape(-1, 3, 2); N = up(kid(kid(g, 'LayerElementNormal'), 'Normals')[1][0].reshape(-1, 3)).reshape(-1, 3, 3); M = kid(kid(g, 'LayerElementMaterial'), 'Materials')[1][0]
    nm = {i: o[1][1].split(chr(0))[0] for i, o in obj.items() if o[0] == 'Model'}; W = {}; B = {}
    for i, o in obj.items():
        if o[0] == 'Deformer' and o[1][2] == 'Cluster':
            b = next(nm[c[1]] for c in con if c[2] == i and c[1] in nm)[6:]; B[b] = kid(o, 'TransformLink')[1][0].reshape(4, 4)[3, :3] * .01; W[b] = np.zeros(len(P))
            if kid(o, 'Weights'): W[b][kid(o, 'Indexes')[1][0]] = kid(o, 'Weights')[1][0]
    return P, F, UV, N, M, W, B
SCL = 1.02  # 1.84 m tall
names = ['pelvis', 'spine04', 'spine03', 'spine02', 'neck01', 'head'] + [f'{n}.{s}' for s in 'LR' for n in ['clavicle', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'upperleg01', 'upperleg02', 'lowerleg01', 'foot', 'toe1-1'] + [f'finger{f}-{k}' for f in range(1, 6) for k in (1, 2, 3)]]
BONE = {'Pelvis': 'pelvis', 'Spine': 'spine04', 'Spine1': 'spine03', 'Spine2': 'spine02', 'Neck': 'neck01'}; LIMB = {'Clavicle': 'clavicle', 'UpperArm': 'upperarm01', 'Forearm': 'lowerarm01', 'Hand': 'wrist', 'Thigh': 'upperleg01', 'Calf': 'lowerleg01', 'Foot': 'foot', 'Toe0': 'toe1-1'}
def mh(b):
    if b in BONE: return BONE[b]
    if b[:2] in ('L ', 'R '): s, n = b[0], b[2:]; return (LIMB[n] if n in LIMB else f'finger{int(n[6]) + 1}-{int(n[7:] or 0) + 1}') + '.' + s
    return 'head'
class Mesh: pass
def take(path, mats):  # part of a person, each edge halved once and rounded so outlines stay smooth
    P, F, UV, N, M, W, B = fbx(path); m = Mesh(); k = np.isin(M, mats); F, UV, N, M = F[k], UV[k], N[k], M[k]; JP = {mh(b) + '____head': v for b, v in B.items() if mh(b) != 'head' or b == 'Head'}
    w = np.zeros((len(P), len(names)))
    for b, v in W.items(): w[:, names.index(mh(b))] += v
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    for s in 'LR':  # share long bones between a near and a far half, so twist spreads along the limb
        for a, b, e in (('upperarm01', 'upperarm02', 'lowerarm01'), ('lowerarm01', 'lowerarm02', 'wrist'), ('upperleg01', 'upperleg02', 'lowerleg01')):
            p, q = JP[f'{a}.{s}____head'], JP[f'{e}.{s}____head']; t = np.clip((((P - p) @ (q - p)) / ((q - p) @ (q - p)) - .15) / .6, 0, 1); t = t * t * (3 - 2 * t); i, j = names.index(f'{a}.{s}'), names.index(f'{b}.{s}'); w[:, j] = w[:, i] * t; w[:, i] *= 1 - t
    an = np.zeros_like(P); [np.add.at(an, F[:, i], N[:, i]) for i in range(3)]; ln = np.linalg.norm(an, axis=1, keepdims=True); an /= np.maximum(ln, 1e-9); cnt = np.bincount(F.ravel(), minlength=len(P)); soft = ln[:, 0] / np.maximum(cnt, 1) > .86
    mid = {}; NP = [*P]; NW = [*w]
    def half(a, b):
        k = (min(a, b), max(a, b))
        if k not in mid:
            q = (P[a] + P[b]) / 2
            if soft[a] and soft[b]: q = q - .72 * (((q - P[a]) @ an[a]) * an[a] + ((q - P[b]) @ an[b]) * an[b]) / 2
            mid[k] = len(NP); NP.append(q); NW.append((w[a] + w[b]) / 2)
        return mid[k]
    nf, nu, nn, nm_ = [], [], [], []
    for f, u, n, mt in zip(F, UV, N, M):
        e = [half(f[i], f[(i + 1) % 3]) for i in range(3)]; ue = [(u[i] + u[(i + 1) % 3]) / 2 for i in range(3)]; ne = [n[i] + n[(i + 1) % 3] for i in range(3)]; ne = [x / max(np.linalg.norm(x), 1e-9) for x in ne]
        for t in ((0, 3, 5), (3, 1, 4), (5, 4, 2), (3, 4, 5)): nf.append([[*f, *e][i] for i in t]); nu.append([[*u, *ue][i] for i in t]); nn.append([[*n, *ne][i] for i in t]); nm_.append(mt)
    m.P, m.F, m.UV, m.N, m.M, m.W, m.J = np.array(NP) * SCL, np.array(nf), np.array(nu), np.array(nn), np.array(nm_), np.array(NW), {k: v * SCL for k, v in JP.items()}
    return m
body, face = take(f'{A}{BODY[0]}/Export/{BODY[0].split("/")[1]}.fbx', [0]), take(f'{A}{HEAD[0]}/Export/{HEAD[0].split("/")[1]}.fbx', [1, 2])
legs = take(f'{A}{LEGS[0]}/Export/{LEGS[0].split("/")[1]}.fbx', [0])
def clip(m, y0, sign):  # keep the part of a mesh above (1) or below (-1) a level, cutting faces cleanly
    P, W = [*m.P], [*m.W]; F, U, N, cutv = [], [], [], {}
    for f, u, n in zip(m.F, m.UV, m.N):
        d = [(P[i][1] - y0) * sign for i in f]
        if min(d) >= 0: F.append(f); U.append(u); N.append(n); continue
        if max(d) <= 0: continue
        poly = []
        for i in range(3):
            j = (i + 1) % 3
            if d[i] >= 0: poly.append((f[i], u[i], n[i]))
            if d[i] * d[j] < 0:
                t = d[i] / (d[i] - d[j]); k = (min(f[i], f[j]), max(f[i], f[j]))
                if k not in cutv: cutv[k] = len(P); P.append(P[f[i]] * (1 - t) + P[f[j]] * t); W.append(W[f[i]] * (1 - t) + W[f[j]] * t)
                poly.append((cutv[k], u[i] * (1 - t) + u[j] * t, n[i] * (1 - t) + n[j] * t))
        for i in range(1, len(poly) - 1): a, b, c = poly[0], poly[i], poly[i + 1]; F.append([a[0], b[0], c[0]]); U.append([a[1], b[1], c[1]]); N.append([a[2], b[2], c[2]])
    m.P, m.W, m.F, m.UV, m.N = np.array(P), np.array(W), np.array(F), np.array(U), np.array(N)
HEM = .60; clip(body, HEM, 1)
d_ = np.zeros_like(legs.P)
for i, n in enumerate(names):
    if n + '____head' in body.J and n.startswith(('upperleg', 'lowerleg', 'foot', 'toe')) and n + '____head' in legs.J: d_ += legs.W[:, i:i + 1] * (body.J[n + '____head'] - legs.J[n + '____head'])
uv = legs.UV.mean(1); sx_, sy_ = np.minimum(uv[:, 0], 1 - uv[:, 0]) * 2048, (1 - uv[:, 1]) * 2048; keep = (legs.P[legs.F][:, :, 1].max(1) < .80) & ((legs.P[legs.F][:, :, 1].max(1) < .30) | ((sx_ < 625) & (sy_ > 398) & (sy_ < 1010))); legs.F, legs.UV, legs.N = legs.F[keep], legs.UV[keep], legs.N[keep]; legs.P = legs.P + d_
print('legs top', legs.P[legs.F][:, :, 1].max().round(3), 'sole', legs.P[legs.F][:, :, 1].min().round(3), 'shift', np.abs(d_).max(0).round(3)); clip(legs, HEM + .10, -1)
V, W0 = body.P, body.W; JB = dict(body.J); J = lambda n: JB[n]; SC = 1.; cm = .01
for s in 'LR':  # finger tips
    for f in range(1, 6):
        i = names.index(f'finger{f}-3.{s}'); a = J(f'finger{f}-3.{s}____head'); d = a - J(f'finger{f}-2.{s}____head'); d /= np.linalg.norm(d); q = V[W0[:, i] > .5]; t = (q - a) @ d; JB[f'finger{f}-3.{s}____tail'] = q[t > t.max() - .004].mean(0)
# --- close the hands round a grip: every finger bone is bent until its skin meets the rubber
def rot(ax, a): ax = ax / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def about(R, h): L = np.eye(4); L[:3, :3] = R; L[:3, 3] = h - R @ h; return L
unit = lambda v: v / np.linalg.norm(v)
GC = {}; Vn = V.copy(); NR = np.tile(np.eye(3), (len(V), 1, 1))
for s, sx in (('L', 1), ('R', -1)):
    H = lambda f, k: J(f'finger{f}-{k}.{s}____head'); wrj = J(f'wrist.{s}____head')
    fd = unit(H(3, 1) - wrj); rad = H(2, 1) - H(5, 1); rad = unit(rad - fd * rad.dot(fd)); pn = np.cross(fd, rad); pn = pn if pn.dot([-sx, -1, 0]) > 0 else -pn
    bend = np.cross(fd, pn)  # turning about this axis folds fingers toward the palm
    lead = s == 'L'; r = (1.25 if lead else 1.15) * cm; th, dp = np.radians((27, 17) if lead else (24, 14)); ca = unit((rad * np.cos(th) + fd * np.sin(th)) * np.cos(dp) + pn * np.sin(dp)); pe = unit(pn - ca * pn.dot(ca)); across = np.cross(ca, pe); across *= np.sign(across.dot(fd))
    base = H(5, 1) + fd * (.3 if lead else .55) * cm
    palm = (W0[:, [i for i, n in enumerate(names) if n.endswith('.' + s) and (n.startswith('metacarpal') or n.startswith('wrist') or n[:9] in ('finger2-1', 'finger3-1', 'finger4-1', 'finger5-1'))]].sum(1) > .6) & True
    q = V[palm] - base; u = q @ across; ax_ = q @ ca; m = (abs(u) < r) & (ax_ > -2 * cm) & (ax_ < 7 * cm); h = q[m] @ pe + np.sqrt(r * r - u[m] ** 2)  # rest the rod on the palm's skin
    c = base + pe * (np.percentile(h, 90) + (0 if lead else .05 * cm)); GC[s] = (c, ca, pn, fd); print('rod', s, 'depth cm', round((c - base) @ pn / cm, 2), 'n', m.sum(), 'palm', round(np.linalg.norm(H(3, 1) - wrj) / cm, 1), 'width', round((H(2, 1) - H(5, 1)) @ rad / cm, 1), 'hand', round(np.linalg.norm(J(f'finger3-3.{s}____tail') - wrj) / cm, 1))
    def gap(P, R=r): d = P - c; d = d - np.outer(d @ ca, ca); return np.linalg.norm(d, axis=1) - R
    TF = {}; rg = np.random.default_rng(3)
    vf = {(f, k): V[(W0[:, names.index(f'finger{f}-{k}.{s}')] > .55) & True] for f in range(1, 6) for k in (1, 2, 3)}
    for f in (2, 3, 4, 5):
        if f == 5 and not lead:  # the little finger overlaps the lead hand, a touch more open than its neighbour
            q = pr - np.array([.1, .15, .1, 0]); T = about(rot(bend, q[0]), H(5, 1)); O = [T]
            for k in (2, 3): T = T @ about(rot(bend, q[k - 1]), H(5, k)); O.append(T)
            TF[5] = O; continue
        R_ = r + (1.5 * cm if f == 5 and not lead else 0)  # the trail little finger rides on the lead index
        pref = {2: (.7, 1.0, .5), 3: (.9, 1.2, .7), 4: (1.0, 1.25, .75), 5: (1.0, 1.2, .75)}[f] if lead else {2: (.75, 1.1, .6), 3: (1.0, 1.35, .8), 4: (1.05, 1.35, .8), 5: (.8, 1.2, .75)}[f]
        def chain(p):
            T = about(rot(pn, p[3]) @ rot(bend, p[0]), H(f, 1)); O = [T]
            for k in (2, 3): T = T @ about(rot(bend, p[k - 1]), H(f, k)); O.append(T)
            return O
        def cost(p):
            C = 0
            for k, T in enumerate(chain(p)): g = np.sort(gap(vf[f, k + 1] @ T[:3, :3].T + T[:3, 3], R_)); g0 = g[:max(3, len(g) // 14)].mean() / cm; C += (g0 ** 2 * (3 if g0 < 0 else 1)) * (.35 if k == 0 else 1)
            return C + .22 * sum((p[k] - pref[k]) ** 2 for k in range(3)) + .3 * (p[2] - .62 * p[1]) ** 2 + .6 * p[3] ** 2
        p = np.array([*pref, 0.]); b = cost(p); sg = .3
        for it in range(3500):
            q = np.clip(p + rg.normal(0, sg, 4) * [1, 1, 1, .4], [.05, .3, .15, -.2], [1.6, 1.85, 1.3, .2]); z = cost(q); sg = max(.01, sg * .9985)
            if z < b: p, b = q, z
        pr = p; TF[f] = chain(p); print('finger', s, f, np.degrees(p).round(), 'miss', round(b, 3))
    # thumb: pad resting on the rod, running down it, on the side the fingers leave open
    pad = unit(-pe * .75 - across * .65) if lead else unit(pe * .25 - across * .95); tip = J(f'finger1-3.{s}____tail'); tgt = c + ca * ((c * 0 + H(1, 1) - c) @ ca + (6.6 if lead else 5.2) * cm) + pad * (r + .75 * cm)
    def tch(p):
        T = about(rot(rad, p[0]) @ rot(pn, p[1]) @ rot(fd, p[2]), H(1, 1)); O = [T]; hx = np.cross(unit(H(1, 3) - H(1, 2)), pn); hx = unit(hx)
        for k in (2, 3): T = T @ about(rot(hx, p[k + 1]), H(1, k)); O.append(T)
        return O
    def tcost(p):
        O = tch(p); t = O[2][:3, :3] @ tip + O[2][:3, 3]; m = O[2][:3, :3] @ H(1, 3) + O[2][:3, 3]; C = (np.linalg.norm(t - tgt) / cm) ** 2 * (.25 if lead else .6) + (np.linalg.norm(unit(t - m) - ca)) ** 2 * (1.5 if lead else .3)
        for k, T in enumerate(O): g = np.sort(gap(vf[1, k + 1] @ T[:3, :3].T + T[:3, 3])); g0 = g[:max(3, len(g) // 14)].mean() / cm; C += g0 ** 2 * (4 if g0 < 0 else (0, .4, 1.5)[k])
        return C + (1.5 if lead else .8) * (np.asarray(p[:3]) ** 2).sum() + .3 * (np.asarray(p[3:]) ** 2).sum()
    p = np.zeros(5); b = tcost(p); sg = .5
    for it in range(6000):
        q = np.clip(p + rg.normal(0, sg, 5), [-.8, -.8, -.8, -.3, -.3], [.8, .8, .8, .8, .9]); z = tcost(q); sg = max(.01, sg * .999)
        if z < b: p, b = q, z
    TF[1] = tch(p); print('thumb', s, np.degrees(p).round(), 'miss', round(b, 3))
    D = np.zeros_like(V)
    for f in range(1, 6):
        for k in (1, 2, 3): T = TF[f][k - 1]; w_ = W0[:, names.index(f'finger{f}-{k}.{s}')]; D += w_[:, None] * (V @ T[:3, :3].T + T[:3, 3] - V); NR += w_[:, None, None] * (T[:3, :3] - np.eye(3))
    Vn += D
body.N = np.einsum('fcij,fcj->fci', NR[body.F], body.N); V = Vn
SEG = ['pelvis', 'spineL', 'spineM', 'chest', 'neck', 'head'] + [s + x for s in ('clav', 'ua1', 'ua2', 'fa1', 'fa2', 'hand', 'th1', 'th2', 'shin', 'foot', 'toe') for x in 'LR']
def seg(n):
    b, _, s = n.partition('.'); return {'pelvis': 'pelvis', 'spine04': 'spineL', 'spine03': 'spineM', 'spine02': 'chest', 'neck01': 'neck', 'head': 'head'}.get(b) or {'clavicle': 'clav', 'upperarm01': 'ua1', 'upperarm02': 'ua2', 'lowerarm01': 'fa1', 'lowerarm02': 'fa2', 'wrist': 'hand', 'upperleg01': 'th1', 'upperleg02': 'th2', 'lowerleg01': 'shin', 'foot': 'foot', 'toe1-1': 'toe'}.get(b, 'hand') + s
def dense(w0):
    w = np.zeros((len(w0), len(SEG)))
    for i, n in enumerate(names): w[:, SEG.index(seg(n))] += w0[:, i]
    return w
W, WH = dense(W0), dense(face.W)
# --- tailoring: trousers taper to the shoe, the shirt sits closer at the waist
uvc = np.stack([np.minimum(body.UV[..., 0], 1 - body.UV[..., 0]), 1 - body.UV[..., 1]], -1) * 2048; tr_ = np.zeros(len(V), bool); tr_[body.F[(uvc[..., 0] < 625) & (uvc[..., 1] < 945)]] = 1; sh_ = np.zeros(len(V), bool); sh_[body.F[(uvc[..., 0] > 640) & (uvc[..., 1] > 130) & (uvc[..., 1] < 1530)]] = 1; T3 = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
for s in 'LR':
    hp, kn = (J(f'{q}.{s}____head') for q in ('upperleg01', 'lowerleg01')); m = tr_ & (V[:, 0] * hp[0] > 0) & (V[:, 1] < .82); y = V[m, 1]; ax_ = kn + (hp - kn) * ((y - kn[1]) / (hp[1] - kn[1]))[:, None]; k = 1 + .10 * (1 - T3(HEM, .76, y)); V[m, 0] = ax_[:, 0] + (V[m, 0] - ax_[:, 0]) * k; V[m, 2] = ax_[:, 2] + (V[m, 2] - ax_[:, 2]) * k
k = 1 - .095 * (1 - T3(1.10, 1.34, V[:, 1])) * T3(1.02, 1.075, V[:, 1]); V[sh_, 0] *= k[sh_]; V[sh_, 2] = (V[sh_, 2] + .01) * k[sh_] - .01
slv = np.zeros(len(V), bool); slv[body.F[(uvc[..., 0] < 615) & (uvc[..., 1] > 890) & (uvc[..., 1] < 1262)]] = 1
for s in 'LR':  # sleeves closer to the arm
    a, b = J(f'upperarm01.{s}____head'), J(f'lowerarm01.{s}____head'); d = (b - a) / np.linalg.norm(b - a); m = slv & (V[:, 0] * a[0] > 0); q = V[m] - a; t = q @ d; c = a + np.outer(t, d); e = V[m] - c; rr = np.linalg.norm(e, axis=1); f = T3(.06, .17, t); print('sleeve', s, t.max().round(3), rr[t > .15].min().round(3), rr[t > .15].max().round(3)); V[m] = c + e * (1 - f * .25 * T3(.05, .068, rr))[:, None]
# soften the skinning where two bones meet, so cloth bends in curves
def relax(w, F, n):
    a = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); c = np.zeros(len(w)); np.add.at(c, a[:, 0], 1); np.add.at(c, a[:, 1], 1)
    for _ in range(n): q = np.zeros_like(w); np.add.at(q, a[:, 0], w[a[:, 1]]); np.add.at(q, a[:, 1], w[a[:, 0]]); w = .5 * w + .5 * q / np.maximum(c, 1)[:, None]
    return w
W = relax(W, body.F, 2)
parts = []
def emit(name, P, w, F, N, UV):  # corners with the same position, uv and normal become one vertex
    if not len(F): return
    P, N, UV, w = P[F].reshape(-1, 3), N.reshape(-1, 3), UV.reshape(-1, 2), w[F].reshape(-1, len(SEG)); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    k = np.concatenate([np.round(P * 2e4), np.round(UV * 4096), np.round(N * 40)], 1).astype(np.int64); _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); parts.append((name, P[i], N[i], w[i], UV[i], inv.reshape(-1, 3))); print(name, len(i), 'verts', len(F), 'tris')
def smooth(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P); [np.add.at(N, F[:, i], n) for i in range(3)]; return (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12))[F]
quads = lambda q: np.concatenate([np.array(q)[:, [0, 1, 2]], np.array(q)[:, [0, 2, 3]]])

# --- an athlete's build: soft swells along the skin where the muscles sit
def swell(m, bumps):
    n0 = smooth(m.P, m.F); an = np.zeros_like(m.P); [np.add.at(an, m.F[:, i], n0[:, i]) for i in range(3)]; an /= np.maximum(np.linalg.norm(an, axis=1, keepdims=True), 1e-9); d = np.zeros(len(m.P))
    for c, r, a in bumps: d = np.maximum(d, a * np.exp(-(((m.P - np.array(c)) / np.array(r)) ** 2).sum(1)))
    m.P[:] = m.P + an * d[:, None]; N = m.N + (smooth(m.P, m.F) - n0); m.N = N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
lb, ub = [], []
for s in 'LR':
    kn, an_, hp = J(f'lowerleg01.{s}____head'), J(f'foot.{s}____head'), J(f'upperleg01.{s}____head'); o = np.sign(kn[0]); at = lambda y, dx, dz: [*(lambda p: (p[0] + o * dx, y, p[2] + dz))(kn + (hp - kn) * (y - kn[1]) / (hp[1] - kn[1]) if y > kn[1] else an_ + (kn - an_) * (y - an_[1]) / (kn[1] - an_[1]))]
    lb += [(at(.375, -.022, -.045), (.034, .075, .045), .011), (at(.395, .030, -.040), (.032, .065, .045), .009), (at(.36, .03, .02), (.03, .09, .03), .003), (at(.560, -.042, .040), (.026, .036, .034), .008), (at(.625, .048, .030), (.036, .075, .045), .009), (at(.655, 0, .060), (.036, .07, .03), .006), (at(.63, .01, -.060), (.05, .08, .04), .006)]
    a, b, w_ = J(f'upperarm01.{s}____head'), J(f'lowerarm01.{s}____head'), J(f'wrist.{s}____head'); o = np.sign(a[0]); p1 = a + (b - a) * .22; p2 = a + (b - a) * .62; p3 = b + (w_ - b) * .24
    ub += [(p1 + [o * .02, .02, 0], (.06, .06, .06), .007), (p2, (.05, .055, .06), .005), (p3, (.055, .055, .06), .005), ((o * .075, 1.365, .10), (.065, .05, .07), .007), ((o * .15, 1.29, -.05), (.05, .10, .08), .008), ((o * .075, 1.47, -.08), (.05, .05, .05), .005), ((o * .085, .895, -.12), (.065, .07, .07), .009)]
for s in 'LR':  # thighs slim a little where cloth covers them
    kn, hp = J(f'lowerleg01.{s}____head'), J(f'upperleg01.{s}____head'); m = (legs.P[:, 0] * kn[0] > 0) & (legs.P[:, 1] > .60); y = legs.P[m, 1]; c = kn + (hp - kn) * ((y - kn[1]) / (hp[1] - kn[1]))[:, None]; k = 1 - .10 * T3(.60, .70, y); legs.P[m, 0] = c[:, 0] + (legs.P[m, 0] - c[:, 0]) * k; legs.P[m, 2] = c[:, 2] + (legs.P[m, 2] - c[:, 2]) * k
swell(legs, lb); keepP, body.P = body.P, V; swell(body, ub); V = body.P; body.P = keepP + 0
# --- cap: a tall, boxy crown with a low, level band and a curved bill
hP = face.P.copy(); brow, topY = 1.7013 * SCL, hP[face.F[face.M == 1]].reshape(-1, 3)[:, 1].max(); hz = hP[(hP[:, 1] > brow)]; zf, zb = hz[:, 2].max(), hz[:, 2].min(); zc = (zf + zb) / 2; Lz = (zf - zb) / 2
band = lambda z: brow + .007 + .021 * (z - zc) / Lz  # height of the band above the brows, a little lower at the back
nA, nR = 96, 34; az = np.linspace(-np.pi, np.pi, nA, endpoint=False); ha = np.arctan2(hP[:, 0], hP[:, 2] - zc); hr = np.hypot(hP[:, 0], hP[:, 2] - zc); near = (hP[:, 1] > band(hP[:, 2]) - .004) & (hP[:, 1] < band(hP[:, 2]) + .045)
raw = np.array([np.percentile(hr[near & (np.abs(np.angle(np.exp(1j * (ha - a)))) < .22)], 97) for a in az]); B_ = np.stack([np.ones(nA), np.cos(az), np.cos(2 * az), np.cos(3 * az)], 1); co = np.linalg.lstsq(B_, raw, rcond=None)[0]; rb = B_ @ co; rb += max(0, np.percentile(raw - rb, 80)) + .002 - .003 * (.5 - .5 * np.cos(az))
Hd = topY + .011 - band(zc); fr = .5 + .5 * np.cos(az); print('cap band', rb.min().round(3), rb.max().round(3), 'crown', Hd.round(3))
def crown(t, a, r):  # t 0 at the band, 1 at the button
    f = .5 + .5 * np.cos(a); h = np.sin(t * np.pi / 2) ** .96; p, q = 3.3 + 1.0 * f, 2.35 + .45 * f; rr = r * (1 - (.050 - .020 * f) * h) * (1 - h ** p) ** (1 / q); x, z = np.sin(a) * rr, zc + np.cos(a) * rr; pk = .0045 * max(0, 1 - rr / .055) ** 1.5  # sides rise nearly straight, the front panel stands tallest, a small peak under the button
    fold = .0011 * np.sin(h * 46 + 2.2 * np.sin(a * 3)) * np.exp(-((h - .16) / .13) ** 2) * (.25 + .75 * np.sin(a) ** 2); x += np.sin(a) * fold; z += np.cos(a) * fold; return [x, band(zc + np.cos(a) * r) * (1 - h) + (band(zc) + Hd) * h + pk - .004 * (1 - f) * np.sin(np.pi * h ** 1.5), z]
ts = np.linspace(0, 1, nR) ** 1.05; cP = [crown(t, a, r) for t in ts for a, r in zip(az, rb)]; inn = [[p[0] * .955, p[1] + .012, zc + (p[2] - zc) * .955] for p in cP[:nA]]; cP = np.array(inn + cP); g = lambda j, i: j * nA + i % nA
cF = quads([[g(j, i), g(j, i + 1), g(j + 1, i + 1), g(j + 1, i)] for j in range(nR) for i in range(nA)]); cU = np.array([[a / 6.28319 + .5, .5 + .5 * v] for v in np.concatenate([[-.9], np.linspace(0, 1, nR)]) for a in az])[cF]; wrap = cU[:, :, 0].max(1) - cU[:, :, 0].min(1) > .5; cU[wrap] = np.where((cU[wrap][:, :, :1] < .5), cU[wrap] + [1, 0], cU[wrap])
def capW(n): w = np.zeros((n, len(SEG))); w[:, SEG.index('head')] = 1; return w
emit('cap', cP, capW(len(cP)), cF, smooth(cP, cF), cU)
nu, nv = 41, 9; aa = np.linspace(-1.12, 1.12, nu); R = []; bu = []
for lay in (0, 1):
    for j in range(nv):
        t = j / (nv - 1)
        for a in aa:
            r = np.interp(a, az, rb) - .003; q = a / 1.12; L = .070 * (1 - abs(q) ** 2.6) ** .62 if abs(q) < 1 else 0; x = np.sin(a) * (r + .012 * t * (1 - q * q)); z = zc + np.cos(a) * r + L * t
            y = band(zc + np.cos(a) * r) + .004 - (.17 * L * t + .17 * (x * x) / .09 * (L * t / .070) + .10 * t * t * L) - .0028 * lay * (1 if j else .4); R.append([x, y, z]); bu.append([q * .5 + .5, .02 + .46 * t])
R = np.array(R); bu = np.array(bu); k = nu * nv; q = [[j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i] for j in range(nv - 1) for i in range(nu - 1)]; top = quads([[a, d, c, b] for a, b, c, d in q]); bot = quads([[a + k, b + k, c + k, d + k] for a, b, c, d in q]); e0 = (nv - 1) * nu; rim = quads([[e0 + i, e0 + i + k, e0 + i + 1 + k, e0 + i + 1] for i in range(nu - 1)])
if smooth(R, top)[..., 1].mean() < 0: top = top[:, ::-1]
if smooth(R, bot)[..., 1].mean() > 0: bot = bot[:, ::-1]
if (smooth(R, rim)[..., 2]).mean() < 0: rim = rim[:, ::-1]
emit('bill', R, capW(len(R)), top, smooth(R, top), bu[top]); emit('under', R, capW(len(R)), np.concatenate([bot, rim]), np.concatenate([smooth(R, bot), smooth(R, rim)]), bu[np.concatenate([bot, rim])])
# --- the other three wear a taller cap that comes to a point, with the bill curved down at both ends
dip = lambda a: -.0065 * np.exp(-((np.abs(a) - 1.02) / .42) ** 2)
def crown2(t, a, r):
    f = .5 + .5 * np.cos(a); h = np.sin(t * np.pi / 2) ** .96; p, q = 2.85 + .80 * f, 2.05 + .40 * f; rr = r * (1 - (.040 - .012 * f) * h) * (1 - h ** p) ** (1 / q); x, z = np.sin(a) * rr, zc + np.cos(a) * rr
    pk = .0108 * max(0, 1 - rr / .082) ** 1.15; rg = .0010 * np.exp(-(np.sin(a / 1) / .10) ** 2) * (np.cos(a) > 0) * np.sin(np.pi * min(1, h * 1.02)); x += np.sin(a) * rg; z += np.cos(a) * rg
    return [x, (band(zc + np.cos(a) * r) + dip(a)) * (1 - h) + (band(zc) + Hd) * h + pk - .003 * (1 - f) * np.sin(np.pi * h ** 1.5), z]
cP = [crown2(t, a, r) for t in ts for a, r in zip(az, rb)]; cP = np.array([[p[0] * .955, p[1] + .012, zc + (p[2] - zc) * .955] for p in cP[:nA]] + cP); emit('cap2', cP, capW(len(cP)), cF, smooth(cP, cF), cU); R2 = []
for lay in (0, 1):
    for j in range(nv):
        t = j / (nv - 1)
        for a in aa:
            r = np.interp(a, az, rb) - .003; q = a / 1.12; L = .072 * (1 - abs(q) ** 2.9) ** .56 if abs(q) < 1 else 0; x = np.sin(a) * (r + .008 * t * (1 - q * q)); z = zc + np.cos(a) * r + L * t
            R2.append([x, band(zc + np.cos(a) * r) + dip(a) + .004 - (.12 * L * t + 4.6 * x * x * (L * t / .072) ** .8 + .10 * t * t * L) - .0028 * lay * (1 if j else .4), z])
R2 = np.array(R2); emit('bill2', R2, capW(len(R2)), top, smooth(R2, top), bu[top]); emit('under2', R2, capW(len(R2)), np.concatenate([bot, rim]), np.concatenate([smooth(R2, bot), smooth(R2, rim)]), bu[np.concatenate([bot, rim])])
# hair that has grown out: loose curls from under the band, round behind the ears
lk, lf, lu, ln_, lg = [], [], [], [], np.random.default_rng(11)  # thin curved sheets; the game cuts them into strands
for lay in range(3):
    for sd in (-1, 1):
        for i_ in range(24):
            a = sd * (2.04 + (i_ + lg.random()) / 24 * 1.13); r0 = np.interp(a, az, rb); y0 = band(zc + np.cos(a) * r0) - .001; ln = (.047 + .014 * lg.random() - .007 * lay) * (1.10 - .22 * abs(abs(a) - 2.3)); w0 = .0105 + .004 * lg.random(); sw_ = (lg.random() - .5) * .22; cu = .005 + .016 * lg.random(); wv = lg.random(2) * 6.28; b_ = len(lk); n_s = 8
            for k_ in range(n_s):
                t = k_ / (n_s - 1); aj = a + sw_ * t * t + .05 * np.sin(wv[0] + t * 4.4) * t; yy_ = y0 - ln * (t - .20 * t ** 4); o_ = np.array([np.sin(aj), 0, np.cos(aj)]); tn = np.array([np.cos(aj), 0, -np.sin(aj)])
                for u_ in (-1, 0, 1):
                    au = aj + u_ * w0 / .09; m_ = (np.abs(hP[:, 1] - yy_) < .010) & (np.abs(np.angle(np.exp(1j * (ha - au)))) < .14); base_ = np.percentile(hr[m_], 55 if abs(au) < 1.98 else 88) if m_.sum() > 2 else r0 - .010
                    rr = min(max(base_, r0 - .010 - .010 * t), r0 - .0065 + .022 * t) + .0010 + .0014 * lay * (.3 + t) + cu * t ** 2.4 + .0028 * np.sin(wv[1] + t * 5.5) * t; ou = np.array([np.sin(au), 0, np.cos(au)]); lk.append(np.array([0, yy_, zc]) + ou * rr); lu.append([(i_ * 7 + lay * 3) % 16 + u_ * .5 + .5, t]); nn = ou + [0, .25 - .5 * t, 0]; ln_.append(nn / np.linalg.norm(nn))
            for k_ in range(n_s - 1):
                for m in range(2): A0 = b_ + k_ * 3 + m; lf += [[A0, A0 + 3, A0 + 4], [A0, A0 + 4, A0 + 1]]
lk, lf, lu, ln_ = map(np.array, (lk, lf, lu, ln_))
if (np.einsum('ij,ij->i', smooth(lk, lf).mean(1), ln_[lf].mean(1)) > 0).mean() < .5: lf = lf[:, ::-1]
emit('locks', lk, capW(len(lk)), lf, ln_[lf], lu[lf])
bt = []; bF = []; n = 14
for j in range(5): th = j / 4 * np.pi / 2; bt += [[np.cos(i / n * 6.28319) * .0085 * np.cos(th), band(zc) + Hd - .001 + .0055 * np.sin(th), zc + np.sin(i / n * 6.28319) * .0085 * np.cos(th)] for i in range(n)]
bF = quads([[j * n + (i + 1) % n, j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n] for j in range(4) for i in range(n)]); bt = np.array(bt); emit('button', bt, capW(len(bt)), bF, smooth(bt, bF), np.zeros((len(bF), 3, 2))); b2_ = bt * [.8, 1, .8] + [0, .0060, .2 * zc]; emit('button2', b2_, capW(len(bt)), bF, smooth(b2_, bF), np.zeros((len(bF), 3, 2)))
# hair and scalp above the band are tucked under the crown
over = hP[:, 1] - band(hP[:, 2]); lim = np.interp(ha, np.append(az, np.pi), np.append(rb, rb[0])) - .0045; k = np.clip((over + .012) / .012, 0, 1) * (over < .06); s_ = np.where(hr > lim, 1 - k * (1 - lim / np.maximum(hr, 1e-6)), 1); hP[:, 0] *= s_; hP[:, 2] = zc + (hP[:, 2] - zc) * s_
# through the opening at the back the hair shows, just inside the crown
bk_ = (np.abs(ha) > 2.15) & (over > 0); lo_ = band(zc + np.cos(ha) * np.interp(ha, np.append(az, np.pi), np.append(rb, rb[0]))); sn = np.clip((hP[:, 1] - lo_) / (band(zc) + Hd - lo_), 0, .995); th = np.arcsin(sn ** (1 / .96)); f = .5 + .5 * np.cos(ha); hh = sn; p_, q_ = 3.3 + 1.0 * f, 2.35 + .45 * f; rc_ = np.interp(ha, np.append(az, np.pi), np.append(rb, rb[0])) * (1 - (.050 - .020 * f) * hh) * (1 - hh ** p_) ** (1 / q_) - .006 - .012 * np.clip((over - .035) / .02, 0, 1); hr2 = np.hypot(hP[:, 0], hP[:, 2] - zc); s_ = np.where(bk_ & (hr2 > rc_), rc_ / np.maximum(hr2, 1e-6), 1); hP[:, 0] *= s_; hP[:, 2] = zc + (hP[:, 2] - zc) * s_
hid = (over[face.F].min(1) > .016) & ~((np.abs(ha[face.F]).min(1) > 2.15) & (over[face.F].max(1) < .078))
for nme, m in (('head', 1),): q = (face.M == m) & ~hid; emit(nme, hP, WH, face.F[q], face.N[q], face.UV[q])

# --- glove on the lead hand, over the skin
we, ww_ = J('lowerarm01.L____head'), J('wrist.L____head'); ga_ = (ww_ - we) / np.linalg.norm(ww_ - we); arm = W0[:, [i for i, n in enumerate(names) if n.endswith('.L') and n.startswith(('lowerarm', 'wrist', 'finger'))]].sum(1) > .5; gt = np.where(arm, (body.P - ww_) @ ga_, -9); cut = -.018
gf = gt[body.F].max(1) > cut; under = gt[body.F].min(1) > cut + .012; an = np.zeros_like(V); [np.add.at(an, body.F[:, i], body.N[:, i]) for i in range(3)]; an /= np.maximum(np.linalg.norm(an, axis=1, keepdims=True), 1e-9)
gP = V + an * .0013 * np.where(gt < .03, 1.9, 1)[:, None]; gP = np.where((gt < cut)[:, None] & arm[:, None], gP + (cut - gt)[:, None] * ga_, gP)
uv_ = body.UV.mean(1); s_ = np.minimum(uv_[:, 0], 1 - uv_[:, 0]) * 2048; t_ = (1 - uv_[:, 1]) * 2048; badge = (s_ > 566) & (s_ < 762) & (t_ > 955) & (t_ < 1205) & ((s_ < 735) | (t_ < 1130)); under |= badge
# sew up the slits the badges leave behind
key = {}; ids = np.array([key.setdefault(tuple(np.round(p * 2e4).astype(int)), i) for i, p in enumerate(body.P)]); e_ = {}
for f in body.F[~badge]:
    for i in range(3): a, b = ids[f[i]], ids[f[(i + 1) % 3]]; e_[a, b] = f[i], f[(i + 1) % 3]
nb = {ids[i] for i in np.unique(body.F[badge])}; op = {a: b for a, b in e_ if (b, a) not in e_ and a in nb and b in nb}; pF, pU, pN = [], [], []; plain = body.UV[0, 0] * 0 + [.5, 1 - 700 / 2048]
while op:
    a = next(iter(op)); lp = [a]; b = op.pop(a)
    while b in op and b != lp[0]: lp.append(b); b = op.pop(b)
    if len(lp) > 2:
        for i in range(1, len(lp) - 1): f = [lp[0], lp[i + 1], lp[i]]; pF.append(f); pU.append([plain] * 3); pN.append(an[f])
print('badge faces', badge.sum(), 'sewn', len(pF))
hm_ = V[body.F][:, :, 1].max(1) < HEM + .15
BF, BN_, BU = np.concatenate([body.F[~under], pF]), np.concatenate([body.N[~under], pN]), np.concatenate([body.UV[~under], pU]); near_ = np.zeros(len(V), bool); near_[list(nb)] = 1; ed = np.concatenate([BF[:, [0, 1]], BF[:, [1, 2]], BF[:, [2, 0]]])
near_[ed[near_[ed[:, 0]], 1]] = 1
for _ in range(14): q = np.zeros_like(V); c = np.zeros(len(V)); np.add.at(q, ed[:, 0], V[ed[:, 1]]); np.add.at(q, ed[:, 1], V[ed[:, 0]]); np.add.at(c, ed[:, 0], 1); np.add.at(c, ed[:, 1], 1); V[near_] = .4 * V[near_] + .6 * (q[near_] / np.maximum(c[near_], 1)[:, None])
sn = smooth(V, BF); on = near_[BF]; BN_ = np.where(on[..., None], sn, BN_); 
# a polo, not a work shirt: the chest pockets and the buttoned strip are pressed flat into a smooth front (thin plate through the cloth around them)
fr = (V[:, 2] > .06) & (np.bincount(BF.ravel(), minlength=len(V)) > 0) & (np.abs(V[:, 0]) < .20); ax_ = np.abs(V[:, 0]); poc = fr & (ax_ > .036) & (ax_ < .176) & (V[:, 1] > 1.322) & (V[:, 1] < 1.408); stp = fr & (ax_ < .026) & (V[:, 1] > 1.02) & (V[:, 1] < 1.452)
def press(sel, ring):
    c = V[ring][:, :2]; _, u = np.unique(c.round(3), axis=0, return_index=True); c = c[u]; val = np.concatenate([V[ring][u][:, 2:], W[ring][u]], 1); k = len(c)
    ph = lambda a: (lambda r2: np.where(r2 > 1e-12, r2 * np.log(np.maximum(r2, 1e-12)), 0))(((a[:, None] - c[None]) ** 2).sum(2)); A_ = np.zeros((k + 3, k + 3)); A_[:k, :k] = ph(c) + np.eye(k) * 2e-4; A_[:k, k:] = np.c_[np.ones(k), c]; A_[k:, :k] = A_[:k, k:].T
    co = np.linalg.solve(A_, np.concatenate([val, np.zeros((3, val.shape[1]))])); f = lambda a: np.c_[ph(a), np.ones(len(a)), a] @ co; p = V[sel][:, :2]; o = f(p); e = 1e-3; g = np.stack([-(f(p + [e, 0])[:, 0] - o[:, 0]) / e, -(f(p + [0, e])[:, 0] - o[:, 0]) / e, np.ones(len(p))], 1)
    print('pressed', sel.sum(), 'from', k, 'moved up to', np.abs(V[sel][:, 2] - o[:, 0]).max().round(4)); V[sel, 2] = o[:, 0]; w_ = np.maximum(o[:, 1:], 0); W[sel] = w_ / w_.sum(1, keepdims=True); FN[sel] = g / np.linalg.norm(g, axis=1, keepdims=True); hit[sel] = 1
FN, hit = np.zeros_like(V), np.zeros(len(V), bool)
for sg in (-1, 1): sd = V[:, 0] * sg > 0; press(poc & sd, fr & sd & ~poc & ~stp & (ax_ < .195) & (V[:, 1] > 1.26) & (V[:, 1] < 1.46))
press(stp, fr & ~stp & (ax_ < .13) & (V[:, 1] > .99) & (V[:, 1] < 1.462) & ~((ax_ < .05) & (V[:, 1] > 1.445)))
BN_ = np.where(hit[BF][..., None], FN[BF], BN_); emit('body', V, W, BF, BN_, BU)
Lp = V - an * .004; emit('lining', Lp, W, body.F[hm_][:, ::-1], -body.N[hm_][:, ::-1], body.UV[hm_][:, ::-1])
emit('legs', legs.P, relax(dense(legs.W), legs.F, 2), legs.F, legs.N, legs.UV)
# --- a watch above the glove, and sunglasses
def ringfit(P0, ax, r1, r2, off, n):
    q = body.P - P0; t = q @ ax; m = arm & (np.abs(t) < .012); a = q[m] - np.outer(t[m], ax); return np.array([max([np.linalg.norm(v) for v in a if v @ d > .93 * np.linalg.norm(v)] or [0]) for d in [np.cos(k / n * 6.28319) * r1 + np.sin(k / n * 6.28319) * r2 for k in range(n)]]) + off
wc = ww_ - ga_ * .040; bk = V[arm & (gt > .02) & (gt < .06)]; pnL = -GC['L'][2]; e1 = pnL - ga_ * (pnL @ ga_); e1 /= np.linalg.norm(e1); e2 = np.cross(ga_, e1); q = V[arm & (np.abs((V - wc) @ ga_) < .012)]; wc = wc + (lambda c: c - ga_ * (c @ ga_))(q.mean(0) - wc)
nn_ = 28; rr = ringfit(wc, ga_, e1, e2, .0015, nn_); rr = (np.roll(rr, 1) + rr * 2 + np.roll(rr, -1)) / 4; bp = []; prof = [(-.010, 0), (-.010, .0025), (.010, .0025), (.010, 0)]
for k in range(nn_): d = np.cos(k / nn_ * 6.28319) * e1 + np.sin(k / nn_ * 6.28319) * e2; bp += [wc + d * (rr[k] + o) + ga_ * h for h, o in prof]
bf = quads([[k * 4 + i, k * 4 + i + 1, (k + 1) % nn_ * 4 + i + 1, (k + 1) % nn_ * 4 + i] for k in range(nn_) for i in range(3)]); bp = np.array(bp); n_ = len(bp); fc = wc + e1 * (rr[0] + .0062); bx = [fc + e2 * a * .0165 * (1 - .12 * (c > 0)) + ga_ * b * .0195 * (1 - .12 * (c > 0)) + e1 * c * .0045 for c in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; bxf = np.concatenate([quads([[4, 5, 6, 7]]), quads([[i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4] for i in range(4)])]) + n_
wp = np.concatenate([bp, bx]); wf = np.concatenate([bf, bxf]); ctr = wc; nrm = smooth(wp, wf); fl = np.einsum('ij,ij->i', nrm.mean(1), wp[wf].mean(1) - ctr - np.outer((wp[wf].mean(1) - ctr) @ ga_, ga_)) < 0; wf[fl] = wf[fl][:, ::-1]
nrm = np.cross(wp[wf[:, 1]] - wp[wf[:, 0]], wp[wf[:, 2]] - wp[wf[:, 0]]); ww3 = np.zeros((len(wp), len(SEG))); ww3[:, SEG.index('fa2L')] = 1; emit('watch', wp, ww3, wf, np.repeat(nrm[:, None], 3, 1), np.zeros((len(wf), 3, 2)))
fu = face.UV[face.M == 1].reshape(-1, 2) * [2048, -2048] + [0, 2048]; fp = face.P[face.F[face.M == 1]].reshape(-1, 3); near2 = lambda u, v: fp[np.argsort(np.hypot(fu[:, 0] - u, fu[:, 1] - v))[:6]].mean(0)
eL, eR = near2(940, 575), near2(1112, 575); eye = (near2(880, 545) + near2(1176, 545)) / 2; ear = near2(548, 640); print('eye', eye.round(3), 'ear', ear.round(3))
ey = eye[1] - .004; zf_ = near2(1028, 560)[2] + .004; hw = abs(ear[0]) - .004; sp = []; sf = []; ns = 33
def gl(x, y): a = abs(x) / hw; return np.array([x, ey - .003 + y, zf_ + .001 - .030 * a ** 2.1 + y * .10])  # the lenses follow the face and lean in a little at the bottom
rr_ = lambda t, a, b, n=5: (np.sign(np.cos(t)) * abs(np.cos(t)) ** (2 / n) * a, np.sign(np.sin(t)) * abs(np.sin(t)) ** (2 / n) * b); nL = 28; lP, lF, tP, tF = [], [], [], []
def wire(P0, r, loop):  # a round wire through the points
    P0 = np.array(P0); m, b_ = len(P0), len(tP); T0 = np.roll(P0, -1, 0) - np.roll(P0, 1, 0)
    if not loop: T0[0], T0[-1] = P0[1] - P0[0], P0[-1] - P0[-2]
    for q, t in zip(P0, T0):
        t = t / np.linalg.norm(t); u = np.cross(t, [.13, .21, .97] if abs(t[2]) < .8 else [0, 1, 0]); u /= np.linalg.norm(u); v = np.cross(t, u); tP.extend([q + (u * np.cos(k * 1.0472) + v * np.sin(k * 1.0472)) * r for k in range(6)])
    for i in range(m if loop else m - 1):
        for k in range(6): a, b, c, d = b_ + i * 6 + k, b_ + i * 6 + (k + 1) % 6, b_ + (i + 1) % m * 6 + (k + 1) % 6, b_ + (i + 1) % m * 6 + k; tF.extend([[a, b, c], [a, c, d]])
for s in (-1, 1):
    cx = s * .0335; ring = []; b_ = len(lP); lP.append(gl(cx, 0))
    for i in range(nL): u, v = rr_(i / nL * 6.28319 + .11, .0255, .0178); v += .0012 * (u * s > 0); ring.append(gl(cx + u, v)); lP.append(ring[-1])
    lF += [[b_, b_ + 1 + i, b_ + 1 + (i + 1) % nL] for i in range(nL)]; wire(ring, .00095, True)
    h0 = gl(s * .0590, .0105); wire([h0, [s * (hw + .0015), ey + .0070, zf_ - .030], [s * (hw + .0062), ey + .0066, zf_ - .058], [s * (hw + .0062), ear[1] + .012, ear[2] + .006], [s * (hw + .001), ear[1] + .004, ear[2] - .012]], .0011, False)
wire([gl(-.0085, .008) + [0, 0, .001], gl(-.003, .0105) + [0, 0, .003], gl(.003, .0105) + [0, 0, .003], gl(.0085, .008) + [0, 0, .001]], .0011, False)
lP, lF, tP, tF = map(np.array, (lP, lF, tP, tF)); s = 1
if smooth(lP, lF)[..., 2].mean() < 0: lF = lF[:, ::-1]
emit('lens', lP, capW(len(lP)), lF, smooth(lP, lF), np.zeros((len(lF), 3, 2))); emit('shades', tP, capW(len(tP)), tF, smooth(tP, tF), np.zeros((len(tF), 3, 2)))
emit('glove', gP, W, body.F[gf], body.N[gf], body.UV[gf])

JJ = {k: v for k, v in JB.items()}
joints = {k: v.round(5).tolist() for k, v in JJ.items() if any(k.startswith(s) for s in ('spine', 'neck', 'head', 'clav', 'upper', 'lower', 'wrist', 'pelvis', 'foot', 'toe1-1', 'finger2-1', 'finger3-1', 'finger5-1'))}
grip = {s: {'c': c.round(5).tolist(), 'ax': ca.round(5).tolist(), 'pn': pn.round(5).tolist(), 'fd': fd.round(5).tolist()} for s, (c, ca, pn, fd) in GC.items()}
# half-way joints: skin shared by two bones follows a bone turned half as far, so joints keep their volume
HALF = [(h + x, a + x, b_ + x) for x in 'LR' for h, a, b_ in (('hsh', 'clav', 'ua1'), ('hel', 'ua2', 'fa1'), ('hwr', 'fa2', 'hand'), ('hhp', 'pelvis', 'th1'), ('hkn', 'th2', 'shin'))]; HALF = [(h, 'pelvis' if a.startswith('pelvis') else a, b_) for h, a, b_ in HALF]; SEG2 = SEG + [h for h, _, _ in HALF]
def halve(w):
    w = np.concatenate([w, np.zeros((len(w), len(HALF)))], 1)
    for k, (h, a, b_) in enumerate(HALF):
        A = [SEG.index(a)] + ([SEG.index('chest')] if h[:3] == 'hsh' else []); B_ = SEG.index(b_); wa = w[:, A].sum(1); m = np.minimum(wa, w[:, B_]); w[:, A] *= np.where(wa > 1e-6, 1 - m / np.maximum(wa, 1e-6), 1)[:, None]; w[:, B_] -= m; w[:, len(SEG) + k] = 2 * m
    return w
head = {'segments': SEG, 'half': HALF, 'joints': joints, 'grip': grip, 'parts': []}; blob = b''
def put(a):
    global blob
    while len(blob) % 4: blob += b'\0'
    o = len(blob); blob += a.tobytes(); return o
for name, P, N, w, uv, t in parts:
    w = halve(w)
    lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype('<u2'); idx = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, idx, 1); ww /= ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype('u1')
    wq[:, 0] = 255 - wq[:, 1:].sum(1)
    head['parts'].append({'name': name, 'n': len(P), 'lo': lo.round(5).tolist(), 'hi': hi.round(5).tolist(), 'p': put(q), 'nr': put(np.round(N * 127).astype('i1')), 'uv': put(uv.astype('<f4')), 'si': put(idx.astype('u1')), 'sw': put(wq), 'ix': put(t.astype('<u2')), 'ni': int(t.size)})
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); json.dump({'data': base64.b64encode(struct.pack('<I', len(h)) + h + bytes(blob)).decode()}, open(OUT + 'golfer.json', 'w')); print('golfer.json', len(h) + len(blob))

# --- textures: the photographed cloth keeps its folds and takes golf colours; badges, pockets and lower buttons go
tga = lambda p, m, k: np.asarray(Image.open(f'{A}{p}/Textures/{m}_{k}.tga').convert('RGB')).astype(np.float32) / 255
def fill(a, y0, y1, x0, x1, it=700):  # carry the surroundings smoothly across a hole
    q = a[y0:y1, x0:x1].copy(); h = np.zeros(q.shape[:2], bool); h[2:-2, 2:-2] = 1; hh, ww = h.shape; ty, tx = np.linspace(0, 1, hh)[:, None, None], np.linspace(0, 1, ww)[None, :, None]; e = (q[:1] * (1 - ty) + q[-1:] * ty + q[:, :1] * (1 - tx) + q[:, -1:] * tx) / 2; q[h] = e[h]
    for _ in range(it): b = (np.roll(q, 1, 0) + np.roll(q, -1, 0) + np.roll(q, 1, 1) + np.roll(q, -1, 1)) / 4; q[h] = b[h]
    a[y0:y1, x0:x1] = q
def blur(a, r):  # two passes of a box average
    for _ in range(2):
        for ax in (0, 1): q = np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)], mode='edge').cumsum(ax, dtype=np.float64); k = a.shape[ax]; a = (np.take(q, np.arange(2 * r + 1, 2 * r + 1 + k), ax) - np.take(q, np.arange(k), ax)) / (2 * r + 1)
    return a.astype(np.float32)
C, NM, SP = tga(*BODY, 'body_color').copy(), tga(*BODY, 'body_normal').copy(), tga(*BODY, 'body_specular'); n = 2048; yy, xx = np.mgrid[0:n, 0:n]; side = np.minimum(xx, n - 1 - xx)
for y0, y1, x0, x1 in ((1095, 1262, 795, 945), (1095, 1262, 1104, 1258), (1108, 1146, 1056, 1088), (1198, 1234, 1056, 1088), (1288, 1324, 1056, 1088), (1374, 1410, 1056, 1088)): fill(C, y0, y1, x0, x1); fill(NM, y0, y1, x0, x1)
for x0, x1 in ((700, 905), (n - 905, n - 700)): C[868:938, x0:x1] = .93; NM[868:938, x0:x1] = [.5, .5, 1]
L = C.mean(2); skin = (C[..., 0] - C[..., 2] > .10) & (yy > 1225) & (side < 620); shoe = (yy > 1390) & (side > 400) & (side < 870) & ~skin & (L < .5); belt = (yy < 49) & (side < 575); trou = (yy >= 49) & (yy < 950) & (side < 625) & (L < .42); trou &= ~((yy > 890) & (side < 625) & (L < .02)); shirt = ~(skin | shoe | belt | trou); spk = (side < 620) & (yy > 965) & (yy < 1222) & ~shirt; skin &= ~spk; shoe &= ~spk; trou &= ~spk; shirt |= spk; L[spk] = .8
rng = np.random.default_rng(4); weave = blur(rng.normal(0, 1, (n, n)), 1)[..., None] * .03; out = np.zeros_like(C); D_ = np.clip(L / .93, .45, 1.06)[..., None]
# cloth is stored as plain light grey detail; the game tints and patterns it for each golfer
out[shirt] = (.93 * D_ ** 1.35 * (1 + weave * .7) * np.ones(3))[shirt]; r = np.clip(L / np.maximum(blur(L, 24), .02), .5, 1.7)[..., None]; g_ = np.clip(L / L[trou].mean(), .55, 1.6)[..., None]; out[trou] = (.80 * (r ** .55 * g_ ** .45) * (1 + weave * .8) * np.ones(3))[trou]
buck = belt & (L > .3) & (side > 480); loop = np.zeros_like(belt)
for x0 in (118, 330, 452): loop |= belt & (np.abs(side - x0) < 9)
buck &= ~loop; out[belt] = (.62 * np.clip(L / L[belt & ~buck].mean(), .55, 1.35)[..., None] ** .6 * np.ones(3))[belt]; out[buck] = (np.array([.78, .79, .80]) * np.clip(L[..., None] * 1.2, .4, 1.1))[buck]
out[loop] = .84; edge = np.zeros_like(belt)
for x0 in (118, 330, 452): edge |= belt & (np.abs(np.abs(side - x0) - 11) < 2)
out[edge] *= .45; trou = trou | loop
tint = tga(*HEAD, 'head_color')[1330:1480, 820:1230].reshape(-1, 3).mean(0); arm_ = C[skin & (yy > 1300) & (yy < 1700)].mean(0); out[skin] = (C * (tint / arm_) ** .8)[skin]
save = lambda a, f, z, q: Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).resize((z, z), Image.LANCZOS).save(OUT + f, quality=q, optimize=True)
def save(a, f, z, q, sub=2): Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).resize((z, z), Image.LANCZOS).save(OUT + f, quality=q, optimize=True, subsampling=sub)
save(out, 'body.jpg', 2048, 82); save(NM, 'body_n.jpg', 1024, 88); belt = belt & ~loop; rough = np.where(skin, .60, np.where(belt, .45, np.where(trou, .86, .88))); rough[buck] = .3
save(np.stack([shirt * 1., rough, trou * 1. + (belt & ~buck) * .5], 2), 'body_m.jpg', 1024, 92, 0)
import glob
lt = {k: np.asarray(Image.open(glob.glob(f'{A}{LEGS[0]}/Textures/*body_{k}.tga')[0]).convert('RGB')).astype(np.float32) / 255 for k in ('color', 'normal')}; c = lt['color'].copy(); sk = (side < 640) & (yy < 884); foot_ = (side > 440) & (side < 880) & (yy > 1420) & ~((side < 512) & (yy < 1700)); sock = (side < 640) & (yy >= 880) & (yy < 1020)
hi = c[470:860, 60:540].reshape(-1, 3).mean(0); c[sk] = (c * (tint / hi) ** .85)[sk]; top_ = sk & (yy < 475); c[384:476] = np.where(sk[384:476, :, None], c[568:476:-1], c[384:476]); lt['normal'][870:930][sock[870:930] | sk[870:930]] = [.5, .5, 1]; g = c.mean(2, keepdims=True); c[foot_] = np.clip(.66 + g * .32, 0, .97)[foot_] * np.array([1, .995, .98]); sole = foot_ & (yy < 1780) & (side < 670) & (yy < 1770); c[sole] = np.clip(.62 + g * .5, 0, .9)[sole]; c[sock] = np.clip(.45 + g * .7, 0, .95)[sock]; rest_ = ~(sk | foot_ | sock); c[rest_] = .8; lt['normal'][rest_] = [.5, .5, 1]
save(c, 'legs.jpg', 1024, 86); save(lt['normal'], 'legs_n.jpg', 1024, 84)
# --- head: photograph, plus where hair and beard grow (r beard, g hair, b strand brightness)
hc = tga(*HEAD, 'head_color'); save(hc, 'head.jpg', 1024, 88); save(tga(*HEAD, 'head_normal'), 'head_n.jpg', 1024, 88)
from PIL import ImageDraw
half_ = [(582, 640), (660, 650), (672, 770), (706, 856), (770, 905), (850, 880), (893, 800), (925, 762), (975, 742), (1028, 752)]; low = [(1028, 1100), (900, 1085), (780, 1045), (680, 965), (612, 875), (578, 790)]; mir = lambda p: [(2056 - x, y) for x, y in p]
im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); d.polygon(half_ + low, fill=255); d.polygon(mir(half_ + low), fill=255); d.ellipse((905, 792, 1151, 868), fill=0); d.polygon([(950, 868), (985, 868), (975, 900), (930, 890)], fill=70); d.polygon(mir([(950, 868), (985, 868), (975, 900), (930, 890)]), fill=70); reg = blur(np.asarray(im).astype(np.float32) / 255, 24)
im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); st = Image.new('L', (n, n), 128); ds = ImageDraw.Draw(st); ys, xs = np.where(reg > .12)
for k in rng.integers(0, len(ys), 26000):
    x, y = int(xs[k]), int(ys[k]); a = (x - 1028) / 460 * .8 + rng.normal(0, .28) + (np.sign(x - 1028) * .9 if y < 800 and abs(x - 1028) < 150 else 0); l = rng.uniform(9, 24)
    if rng.random() < reg[y, x] ** .8: q = (x, y, x + np.sin(a) * l, y + np.cos(a) * l); d.line(q, fill=int(rng.uniform(150, 255)), width=2); ds.line(q, fill=int(rng.uniform(40, 235)), width=2)
bd = np.clip(np.asarray(im).astype(np.float32) / 255 * reg * .95 + reg ** 1.5 * .26, 0, 1); hl = hc.mean(2); sat = hc[..., 0] - hc[..., 2]; hair = blur(((hl < .40) & (yy < 760) & ((side < 660) | (yy < 330)) & ~((side > 400) & (side < 560) & (yy > 605))).astype(np.float32), 9) * (yy < 900); hair = np.clip(hair * 1.7, 0, 1) * np.clip((.60 - hl) * 5, 0, 1); brow_ = blur(((hl < .36) & (yy > 485) & (yy < 552) & (side > 760)).astype(np.float32), 2); hair = np.maximum(hair, np.clip(brow_ * 1.2, 0, 1) * .8)
save(np.stack([bd, hair, np.asarray(st).astype(np.float32) / 255], 2), 'head_m.jpg', 1024, 88, 0)
