"""Builds golfer.json and its textures from the CC0 MakeHuman data in the npm package ara3d-data.
Usage: python3 -I build_golfer.py <ara3d-data/package/assets> <output folder>"""
import base64, gzip, json, struct, sys
import numpy as np
from PIL import Image, ImageFilter
A, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
DT = {'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Uint8Array': 'u1', 'Float32Array': '<f4'}
def rd(f):
    d = gzip.decompress(open(A + f, 'rb').read()); n = struct.unpack('<I', d[4:8])[0]; h = json.loads(d[8:8 + n]); b = d[8 + n:]
    return h['meta'], {a['name']: np.frombuffer(b, DT[a['type']], a['length'], a['offset']) for a in h['arrays']}
bm, B = rd('base.pack'); tm, TG = rd('targets.pack')
V = B['positions'].reshape(-1, 3).astype(float).copy()
def target(name, w):
    o, n, s = tm['targets'][name]; i = TG['idx'][o:o + n].astype(int)
    if (np.diff(i) < 0).any(): i = np.cumsum(i) & 0xffff
    c = [((TG[a + 'lo'][o:o + n].astype(np.uint16) | TG[a + 'hi'][o:o + n].astype(np.uint16) << 8).astype(np.int16)) for a in 'xyz']
    V[i] += np.stack(c, 1) * s * w
M = 'macrodetails/'
target(M + 'caucasian-male-young', .72); target(M + 'caucasian-male-old', .28)
for k, w in (('averagemuscle', .75), ('maxmuscle', .25)):
    target(M + f'universal-male-young-{k}-averageweight', w); target(M + f'proportions/male-young-{k}-averageweight-idealproportions', w * .8)
    target(M + f'height/male-young-{k}-averageweight-maxheight', w * .25)
for k, w in (('chin/chin-width-incr', .45), ('chin/chin-bones-incr', .45), ('chin/chin-prominent-incr', .25), ('head/head-age-incr', .35), ('head/head-square', .25)): target(k, w)
_n = [[] for _ in range(len(V))]
for f in B['faceVerts'].reshape(-1, 4).astype(int):
    for a in range(4): _n[f[a]] += [f[a - 1], f[(a + 1) % 4]]
for i in range(13380):  # one vertex in the source data is out of place
    if _n[i]:
        c = np.median(V[_n[i]], axis=0)
        if np.linalg.norm(V[i] - c) > .9: print('moved stray vertex', i); V[i] = c
def J(n): return V[bm['joints'][n]].mean(0)
bones = {b['name']: b for b in bm['bones']}; names = [b['name'] for b in bm['bones']]

# --- dense weights on the bones the game drives
SEG = ['pelvis', 'spineL', 'spineM', 'chest', 'neck', 'head'] + [s + x for s in ('clav', 'ua1', 'ua2', 'fa1', 'fa2', 'hand', 'th1', 'th2', 'shin', 'foot', 'toe') for x in 'LR']
def seg(n):
    while n:
        b, s = (n[:-2], n[-1]) if n[-2:] in ('.L', '.R') else (n, '')
        m = {'root': 'pelvis', 'pelvis': 'pelvis', 'spine05': 'spineL', 'spine04': 'spineL', 'spine03': 'spineM', 'spine02': 'chest', 'spine01': 'chest', 'neck01': 'neck', 'neck02': 'neck', 'neck03': 'head', 'head': 'head'}.get(b)
        if m: return m
        m = {'clavicle': 'clav', 'shoulder01': 'clav', 'upperarm01': 'ua1', 'upperarm02': 'ua2', 'lowerarm01': 'fa1', 'lowerarm02': 'fa2', 'wrist': 'hand', 'upperleg01': 'th1', 'upperleg02': 'th2', 'lowerleg01': 'shin', 'lowerleg02': 'shin', 'foot': 'foot', 'toe1-1': 'toe'}.get(b)
        if m: return m + s
        n = bones[n]['parent']
W0 = np.zeros((len(V), len(names))); off = B['wOff'].astype(int)
for i in range(len(V)): W0[i, B['wBone'][off[i]:off[i + 1]]] = B['wVal'][off[i]:off[i + 1]]
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-9)

# --- arms in human proportion to his height
for s_ in 'LR':
    sh, el, wr = (J(f'{q}.{s_}____head') for q in ('upperarm01', 'lowerarm01', 'wrist')); a1 = el - sh; L1 = np.linalg.norm(a1); a1 /= L1; a2 = wr - el; L2 = np.linalg.norm(a2); a2 /= L2
    arm = W0[:, [i for i, n in enumerate(names) if n.endswith('.' + s_) and n.startswith(('upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger'))]].sum(1); sd = V[:, 0] * (1 if s_ == 'L' else -1) > 1.2
    jc = np.zeros(len(V)); jc[[v for n, v_ in bm['joints'].items() if n.split('____')[0].endswith('.' + s_) and any(n.startswith(q) for q in ('upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger')) and n != f'upperarm01.{s_}____head' for v in v_]] = 1; arm = np.maximum(arm * sd, jc)
    V += arm[:, None] * (.28 * np.clip((V - sh) @ a1, 0, L1)[:, None] * a1 + .10 * np.clip((V - el) @ a2, 0, L2)[:, None] * a2)
    print('arm', s_, L1, L2, '->', np.linalg.norm(J(f'lowerarm01.{s_}____head') - sh), np.linalg.norm(J(f'wrist.{s_}____head') - J(f'lowerarm01.{s_}____head')))
# --- close the hands round a grip: every finger bone is bent until its skin meets the rubber
SC = 1.84 / (V[:13380, 1].max() - V[:13380, 1].min()); cm = .01 / SC
def rot(ax, a): ax = ax / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def about(R, h): L = np.eye(4); L[:3, :3] = R; L[:3, 3] = h - R @ h; return L
unit = lambda v: v / np.linalg.norm(v)
GC = {}; Vn = V.copy(); AN = vnormals = None
for s, sx in (('L', 1), ('R', -1)):
    H = lambda f, k: J(f'finger{f}-{k}.{s}____head'); wrj = J(f'wrist.{s}____head')
    fd = unit(H(3, 1) - wrj); rad = H(2, 1) - H(5, 1); rad = unit(rad - fd * rad.dot(fd)); pn = np.cross(fd, rad); pn = pn if pn.dot([-sx, -1, 0]) > 0 else -pn
    bend = np.cross(fd, pn)  # turning about this axis folds fingers toward the palm
    lead = s == 'L'; r = (1.25 if lead else 1.15) * cm; th, dp = np.radians((27, 17) if lead else (24, 14)); ca = unit((rad * np.cos(th) + fd * np.sin(th)) * np.cos(dp) + pn * np.sin(dp)); pe = unit(pn - ca * pn.dot(ca)); across = np.cross(ca, pe); across *= np.sign(across.dot(fd))
    base = H(5, 1) + fd * (.3 if lead else .55) * cm
    palm = (W0[:, [i for i, n in enumerate(names) if n.endswith('.' + s) and (n.startswith('metacarpal') or n.startswith('wrist') or n[:9] in ('finger2-1', 'finger3-1', 'finger4-1', 'finger5-1'))]].sum(1) > .6) & (np.arange(len(V)) < 13380)
    q = V[palm] - base; u = q @ across; ax_ = q @ ca; m = (abs(u) < r) & (ax_ > -2 * cm) & (ax_ < 7 * cm); h = q[m] @ pe + np.sqrt(r * r - u[m] ** 2)  # rest the rod on the palm's skin
    c = base + pe * (np.percentile(h, 90) + (0 if lead else .05 * cm)); GC[s] = (c, ca, pn, fd); print('rod', s, 'depth cm', round((c - base) @ pn / cm, 2), 'n', m.sum(), 'palm', round(np.linalg.norm(H(3, 1) - wrj) / cm, 1), 'width', round((H(2, 1) - H(5, 1)) @ rad / cm, 1), 'hand', round(np.linalg.norm(J(f'finger3-3.{s}____tail') - wrj) / cm, 1))
    def gap(P, R=r): d = P - c; d = d - np.outer(d @ ca, ca); return np.linalg.norm(d, axis=1) - R
    TF = {}; rg = np.random.default_rng(3)
    vf = {(f, k): V[(W0[:, names.index(f'finger{f}-{k}.{s}')] > .55) & (np.arange(len(V)) < 13380)] for f in range(1, 6) for k in (1, 2, 3)}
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
        for k in (1, 2, 3): T = TF[f][k - 1]; D += W0[:, names.index(f'finger{f}-{k}.{s}')][:, None] * (V @ T[:3, :3].T + T[:3, 3] - V)
    Vn += D
JJ = {n: J(n) for n in bm['joints']}; V = Vn
W = np.zeros((len(V), len(SEG)))
for i, n in enumerate(names): W[:, SEG.index(seg(n))] += W0[:, i]

ys = V[:13380, 1]; S = 1.84 / (ys.max() - ys.min()); y0 = ys.min(); mid = np.array([0, y0, 0])
tris = lambda q: np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
def normals(P, F):
    N = np.zeros_like(P); t = tris(F); n = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    for k in range(3): np.add.at(N, t[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
parts = []
def emit(name, P, N, W_, FV, FU, UV):
    key = {}; vi = []; ui = []; out = np.zeros_like(FV)
    for a in range(FV.shape[0]):
        for b in range(4):
            k = (int(FV[a, b]), int(FU[a, b])); j = key.get(k)
            if j is None: j = key[k] = len(vi); vi.append(k[0]); ui.append(k[1])
            out[a, b] = j
    t = tris(out); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; parts.append((name, P[vi], N[vi], W_[vi], UV[ui], t)); print(name, len(vi), 'verts', len(t), 'tris')
def proxy(f):
    m, p = rd('proxies/' + f); r = p['refs'].reshape(-1, 3).astype(int); w = p['weights'].reshape(-1, 3); o = p['offsets'].reshape(-1, 3).astype(float).copy()
    for k, (a, b, d) in enumerate(m['scale']): o[:, k] *= abs(V[a, k] - V[b, k]) / d
    P = (V[r] * w[:, :, None]).sum(1) + o; q = (W[r] * w[:, :, None]).sum(1); q = np.maximum(q, 0); q /= q.sum(1, keepdims=True)
    return P, q, p['faceVerts'].reshape(-1, 4).astype(int), p['faceUVs'].reshape(-1, 4).astype(int), p['uvs'].reshape(-1, 2), p['deleteVerts'].astype(int)

oP, oW, oF, oU, oUV, dO = proxy('outfit_male_casualsuit06.pack'); sP, sW, sF, sU, sUV, dS = proxy('shoes_shoes02.pack')
_on = [set() for _ in range(len(oP))]
for f in oF:
    for a in range(4): _on[f[a]].update((f[a - 1], f[(a + 1) % 4]))
for i in range(len(oP)): _on[i].discard(i)
for it in range(3):  # calm the cloth and its skinning a little
    q = np.array([oP[list(n)].mean(0) if n else oP[i] for i, n in enumerate(_on)]); up_ = oP[:, 1:2] > 1.6; oP = np.where(up_, oP * .55 + q * .45, oP)
for it in range(4): oW = oW * .5 + np.array([oW[list(n)].mean(0) if n else oW[i] for i, n in enumerate(_on)]) * .5
oP = oP + normals(oP, oF) * .035
hP, hW, hF, hU, hUV, _ = proxy('hair_short02.pack'); eP, eW, eF, eU, eUV, _ = proxy('eyes_high-poly.pack'); bP, bW, bF, bU, bUV, _ = proxy('eyebrows_eyebrow001.pack')
FV = B['faceVerts'].reshape(-1, 4).astype(int); FU = B['faceUVs'].reshape(-1, 4).astype(int); UV = B['uvs'].reshape(-1, 2)
BN = normals(V, FV); gone = np.zeros(len(V), bool); gone[dO] = True; gone[dS] = True

def loops0(F):
    E = {}
    for f in F:
        for a in range(4):
            e = tuple(sorted((f[a], f[(a + 1) % 4])))
            if e[0] != e[1]: E[e] = E.get(e, 0) + 1
    adj = {}
    for (a, b), c in E.items():
        if c == 1: adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    seen = set(); L = []
    for s0 in adj:
        if s0 in seen: continue
        lp = [s0]; seen.add(s0); cur = s0
        while True:
            nx = [v for v in adj[cur] if v not in seen]
            if not nx: break
            cur = nx[0]; seen.add(cur); lp.append(cur)
        L.append(lp)
    return L

# the scalp sits just under the hair and takes its colour; ears are left alone
_hd = np.where((W[:, SEG.index('head')] > .5) & (np.arange(len(V)) < 13380))[0]; _ey = JJ['eye.L____head']; _w = np.abs(V[_hd][(V[_hd][:, 1] > _ey[1] + .55) & (V[_hd][:, 1] < _ey[1] + .75), 0]).max(); scalp = np.zeros(len(V), bool)
for i in _hd:
    ear = abs(V[i][0]) > _w * (.97 if V[i][1] > _ey[1] + .12 else .86) and V[i][1] < _ey[1] + .3
    d_ = hP - V[i]; q_ = np.sqrt((d_ ** 2).sum(1)); k_ = q_.argmin()
    if not ear and V[i][2] < _ey[2] - .35 and V[i][1] > _ey[1] - .35 and (q_[k_] < (.5 if V[i][1] > _ey[1] + .15 else .25) or V[i][1] > _ey[1] + .45): scalp[i] = True
V = np.where(scalp[:, None], V - BN * .05, V)
# --- cap: the scalp above a tilted band, pushed out and smoothed, plus a curved bill
hj = JJ['head____head']; top = V[:13380][:, 1].max(); headV = W[:, SEG.index('head')] > .5; headV[13380:] = False
eye = (JJ['eye.L____head'] + JJ['eye.R____head']) / 2; H = top - eye[1]; zf = V[headV][:, 2].max(); zb = V[headV][:, 2].min(); L = zf - zb
line = lambda P: eye[1] + .76 + (P[:, 2] - eye[2]) / L * .62
cc = np.array([0, eye[1] + .58, (zf + zb) / 2]); src = np.concatenate([V[headV], hP]); d = src - cc; dr = np.linalg.norm(d, axis=1); d /= dr[:, None]
hairOnly = np.concatenate([np.zeros(headV.sum(), bool), np.ones(len(hP), bool)]); ears = np.concatenate([V[headV][:, 1] < line(V[headV]) - H * .05, hP[:, 1] < line(hP) - H * .05]); nA, nR = 48, 12
def radius(v): c = d @ v; m = (c > .975) & ~ears & ~hairOnly; return np.percentile(dr[m] * c[m], 92) if m.sum() > 3 else np.nan
Rg = np.full((nR, nA), np.nan); az = np.linspace(-np.pi, np.pi, nA, endpoint=False)
def low(a):  # elevation of the band seen from the cap's centre
    e = -.3
    for _ in range(30):
        q = cc + np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]) * 1.02; e += (line(q[None])[0] - q[1]) * .4
    return e
els = np.array([[low(a) + (np.pi / 2 - low(a)) * j / (nR - 1) for a in az] for j in range(nR)])
dirs = np.stack([np.sin(az) * np.cos(els), np.sin(els), np.cos(az) * np.cos(els)], -1)
for j in range(nR):
    for i in range(nA): Rg[j, i] = radius(dirs[j, i])
Rg = np.where(np.isnan(Rg), np.nanmedian(Rg), Rg)
for _ in range(5): Rg = (np.roll(Rg, 1, 1) + np.roll(Rg, -1, 1) + Rg * 2 + np.concatenate([Rg[:1], Rg[:-1]]) + np.concatenate([Rg[1:], Rg[-1:]])) / 6
Rg[-1] = Rg[-1].mean(); crown = .045 + .075 * np.exp(-((np.linspace(0, 1, nR)[:, None] - .45) / .35) ** 2) * (1 + .5 * np.cos(az)); cP = (cc + dirs * (Rg + crown)[..., None]).reshape(-1, 3); print('cap radius', Rg.min().round(2), Rg.max().round(2), 'H', round(H, 2))
capF = np.array([[j * nA + i, j * nA + (i + 1) % nA, (j + 1) * nA + (i + 1) % nA, (j + 1) * nA + i] for j in range(nR - 1) for i in range(nA)]); rim = np.arange(nA)
capUV = np.stack([np.tile(az / 6.2832 + .5, nR), np.repeat(np.linspace(0, 1, nR), nA)], 1)
nu, nv = 25, 7; R = []; 
ang = np.radians(np.linspace(-62, 62, nu)); rr = cP[rim]; ra = np.arctan2(rr[:, 0], rr[:, 2] - cc[2])
for j in range(nv):
    for a in ang:
        k = np.argmin(abs(ra - a)); base = np.array([np.sin(a) * np.hypot(rr[k, 0], rr[k, 2] - cc[2]) * .99, np.interp(a, np.sort(ra), rr[np.argsort(ra), 1]) + .03, cc[2] + np.cos(a) * np.hypot(rr[k, 0], rr[k, 2] - cc[2]) * .99])
        t = j / (nv - 1); ext = .74 * np.cos(a * 1.32) ** .55 if abs(a * 1.32) < 1.57 else 0; p = base + np.array([np.sin(a) * .12 * t, -.16 * t * t - .30 * (a / 1.08) ** 2 * t, ext * t]); R.append(p)
rimR = np.hypot(cP[rim][:, 0], cP[rim][:, 2] - cc[2]); rimA = az; ha = np.arctan2(hP[:, 0], hP[:, 2] - cc[2]); hr = np.hypot(hP[:, 0], hP[:, 2] - cc[2]); lim = np.interp(ha, np.append(rimA, np.pi), np.append(rimR, rimR[0])) - .05; tt_ = np.clip((hP[:, 1] - (line(hP) - .42)) / .35, 0, 1); k_ = np.where(hr > lim, 1 - tt_ * (1 - lim / hr), 1); hP[:, 0] *= k_; hP[:, 2] = cc[2] + (hP[:, 2] - cc[2]) * k_
R = np.array(R); g = np.array([[j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i] for j in range(nv - 1) for i in range(nu - 1)])
R = np.concatenate([R, R - [0, .035, 0]]); n0 = nu * nv; edge = [(nv - 1) * nu + i for i in range(nu)]
bf = np.concatenate([g, g[:, ::-1] + n0, np.array([[edge[i], edge[i + 1], edge[i + 1] + n0, edge[i] + n0] for i in range(nu - 1)])])
CP = np.concatenate([cP, R]); CF = np.concatenate([capF, bf + len(cP)]); CUV = np.concatenate([capUV, np.tile([[.5, .02]], (len(R), 1))]); CW = np.zeros((len(CP), len(SEG))); CW[:, SEG.index('head')] = 1

# --- sleeves: a clean round hem that clears the arm
for s_, sx in (('L', 1), ('R', -1)):
    a0, a1 = JJ[f'upperarm01.{s_}____head'], JJ[f'lowerarm01.{s_}____head']; ax = (a1 - a0) / np.linalg.norm(a1 - a0); lp = min((l for l in loops0(oF)), key=lambda l: np.linalg.norm(oP[l].mean(0) - (a0 + (a1 - a0) * .75))); hemT = np.median((oP[lp] - a0) @ ax) + .10
    u1 = np.cross(ax, [0, 0, 1.]); u1 /= np.linalg.norm(u1); u2 = np.cross(ax, u1)
    def cyl(P): d = P - a0; return d @ ax, np.arctan2(d @ u2, d @ u1), np.hypot(d @ u1, d @ u2)
    bt, bth, br = cyl(V[:13380]); near = (V[:13380, 0] * sx > 1.3); t, th, r_ = cyl(oP); m = (oP[:, 0] * sx > 1.9) & (t > hemT - 1.5) & (oP[:, 1] > 3.3) & (r_ < 1.3); want = r_.copy()
    for i in np.where(m)[0]:
        k = near & (abs(bt - min(t[i], hemT)) < .22) & (abs(np.angle(np.exp(1j * (bth - th[i])))) < .5) & (br < 1.3)
        if k.any(): f_ = np.clip((t[i] - (hemT - 1.1)) / 1.1, 0, 1); lo = br[k].max() + .05 + .09 * f_; want[i] = min(max(r_[i], lo), lo + .06 + .10 * (1 - f_)) if f_ < .6 else lo + .02
    c = np.cos(th) * want; q = np.sin(th) * want; tn = np.minimum(t, hemT); tn[lp] = hemT; NP = a0 + tn[:, None] * ax + c[:, None] * u1 + q[:, None] * u2; oP[m] = NP[m]
# --- soften the shoulder seams so the shirt drapes
for it in range(10):
    q = np.array([oP[list(n)].mean(0) if n else oP[i] for i, n in enumerate(_on)]); k_ = np.zeros(len(oP))
    for s_ in 'LR': c_ = JJ[f'upperarm01.{s_}____head'] + [0, .35, 0]; k_ = np.maximum(k_, np.clip(1.7 - np.linalg.norm(oP - c_, axis=1), 0, 1))
    k_[[v for l in loops0(oF) for v in l]] = 0; oP = oP + (q - oP) * (k_ * .55)[:, None]
# --- press out any stray cloth vertex
for it in range(3):
    for i, n in enumerate(_on):
        if len(n) > 3:
            q = oP[list(n)]; m_ = q.mean(0); e_ = np.linalg.norm(q - m_, axis=1).mean()
            if np.linalg.norm(oP[i] - m_) > .75 * e_: oP[i] = oP[i] * .3 + m_ * .7
# --- tuck the shirt in and add a belt
par = list(range(len(oP)))
def root_(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for f in oF:
    for a in f[1:]: par[root_(a)] = root_(f[0])
grp = np.array([root_(i) for i in range(len(oP))]); shirt = grp == grp[oP[:, 1].argmax()]; pants = ~shirt & (grp == grp[np.where(~shirt)[0][oP[~shirt][:, 1].argmax()]])
beltY = lambda z: 1.02 + z * .10
wc = np.array([0, .22]); bodyV = V[:13380]; bodyV = bodyV[(abs(bodyV[:, 1] - beltY(bodyV[:, 2])) < .22) & (abs(bodyV[:, 0]) < 2)]; baz = np.arctan2(bodyV[:, 0], bodyV[:, 2] - wc[1]); brd = np.hypot(bodyV[:, 0], bodyV[:, 2] - wc[1]); nW = 72; waz = np.linspace(-np.pi, np.pi, nW, endpoint=False)
WR = np.array([brd[np.abs(np.angle(np.exp(1j * (baz - a)))) < .16].max() for a in waz])
for _ in range(4): WR = (np.roll(WR, 1) + WR * 2 + np.roll(WR, -1)) / 4
wr_ = lambda P: np.interp(np.arctan2(P[:, 0], P[:, 2] - wc[1]), np.append(waz, np.pi), np.append(WR, WR[0]))
def setrad(P, m, r): q = np.hypot(P[m, 0], P[m, 2] - wc[1]); k = r / q; P[m, 0] *= k; P[m, 2] = wc[1] + (P[m, 2] - wc[1]) * k
R_ = np.hypot(oP[:, 0], oP[:, 2] - wc[1]); W_ = wr_(oP); by = beltY(oP[:, 2]); t = np.clip((oP[:, 1] - by) / .9, 0, 1); t = t * t * (3 - 2 * t); m = shirt & (abs(oP[:, 0]) < 2.2) & (oP[:, 1] < by + .9)
goal = W_ + .06 + .10 * np.sin(np.pi * np.clip((oP[:, 1] - by) / .9, 0, 1)); newr = np.where(oP[:, 1] < by, W_ - .22, goal * (1 - t) + R_ * t); setrad(oP, m, newr[m]); low_ = shirt & (oP[:, 1] < by); oP[low_, 1] = by[low_] - np.minimum(by[low_] - oP[low_, 1], .14)
topE = np.zeros(len(oP), bool); topE[[v for l in loops0(oF) for v in l if pants[v] and oP[v, 1] > 0]] = True
t = np.clip((oP[:, 1] - (by - .8)) / .8, 0, 1); t = t * t * (3 - 2 * t); m = pants & (oP[:, 1] > by - .8); newr = (W_ + .075) * t + R_ * (1 - t); setrad(oP, m, newr[m]); hi_ = pants & ((oP[:, 1] > by) | topE); oP[hi_, 1] = beltY(oP[hi_, 2])
prof = [(-.17, .06), (-.17, .12), (.17, .12), (.17, .05)]; ring = [np.stack([np.sin(waz) * (WR + d), beltY(wc[1] + np.cos(waz) * WR) + h, wc[1] + np.cos(waz) * (WR + d)], 1) for h, d in prof]
beP = np.concatenate(ring); beF = np.array([[j * nW + i, j * nW + (i + 1) % nW, (j + 1) * nW + (i + 1) % nW, (j + 1) * nW + i] for j in range(3) for i in range(nW)])
bz = wc[1] + WR[nW // 2] + .12; byc = beltY(bz); bx = np.array([[x, byc + y, bz + z - abs(x) * .06] for z in (0, .05) for x, y in ((-.24, -.2), (.24, -.2), (.24, .2), (-.24, .2))]); buF = np.array([[4, 5, 6, 7], [0, 4, 7, 3], [5, 1, 2, 6], [3, 7, 6, 2], [0, 1, 5, 4]])
nearest = lambda P, Q, w: np.array([w[np.argsort(((Q - p) ** 2).sum(1))[:4]].mean(0) for p in P])
tr = V[:13380]; beW = nearest(beP, tr, W[:13380]); buW = np.tile(nearest(bx[4:].mean(0, keepdims=True), tr, W[:13380]), (8, 1))

# --- polo collar grown from the shirt's neck opening
loops = loops0(oF); nk = JJ['neck01____head']; neck = min((l for l in loops if len(l) > 12), key=lambda l: np.linalg.norm(oP[l].mean(0) - nk)); c = oP[neck]; ctr = c.mean(0)
a = np.arctan2(c[:, 0] - ctr[0], c[:, 2] - ctr[2]); o = np.argsort(a); c = c[o]; a = a[o]; w = oW[neck][o]; print('neck loop', len(c), 'loops', [len(l) for l in loops])
n = 60; ga = np.linspace(-np.pi + .0, np.pi, n); per = lambda y: np.interp(ga, np.concatenate([a - 6.2832, a, a + 6.2832]), np.concatenate([y, y, y])); C = np.stack([per(c[:, i]) for i in range(3)], 1); CWn = np.stack([per(w[:, i]) for i in range(w.shape[1])], 1)
for _ in range(3): C = (np.roll(C[:-1], 1, 0) + C[:-1] * 2 + np.roll(C[:-1], -1, 0)) / 4; C = np.concatenate([C, C[:1]])
out = C - ctr; out[:, 1] = 0; out /= np.linalg.norm(out, axis=1, keepdims=True); front = np.exp(-(ga / .42) ** 2); up = np.array([0, 1, 0]); rings = []
for h, d in ((-.03, .02), (.16, -.10), (.27, -.13), (.30, -.07), (.22, .03), (.06, .13), (-.10, .20)):
    f = h - front * (h * .9 + (.16 if h > 0 else .22)); rings.append(C + up * f[:, None] + out * (d + front * .05)[:, None] + np.array([0, 0, 1]) * (front * .04)[:, None])
RP = np.concatenate(rings); k = len(rings); RF = np.array([[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(k - 1) for i in range(n - 1) if not (abs(ga[i] + ga[i + 1]) / 2 < .10 and j > 0)])
RUV = np.tile([[.05, .97]], (len(RP), 1)); RW = np.tile(CWn, (k, 1))

# --- emit
hand = W[:, SEG.index('handL')] > .5
keep = ~gone[FV].any(1) & (FV < 13380).all(1); capped = headV[FV].all(1) & ((V[FV][:, :, 1] - line(V[FV].reshape(-1, 3)).reshape(-1, 4)).min(1) > H * .02); keep &= ~capped  # scalp under the cap is never seen
glove = hand[FV].all(1)
we, ww_ = JJ['lowerarm01.L____head'], JJ['wrist.L____head']; ga_ = (ww_ - we) / np.linalg.norm(ww_ - we); gt = (V - ww_) @ ga_; onL = W0[:, [i for i, n_ in enumerate(names) if n_.endswith('.L') and any(n_.startswith(q) for q in ('wrist', 'metacarpal', 'finger', 'lowerarm'))]].sum(1) > .6
cut = -.30; gf = keep & onL[FV].all(1) & (np.where(onL, gt, -9)[FV].max(1) > cut); inner = keep & onL[FV].all(1) & (np.where(onL, gt, -9)[FV].min(1) > cut + .25)
gP = V + BN * .014; low_g = gt < cut; gP = np.where((onL & low_g)[:, None], gP + (cut - gt)[:, None] * ga_, gP)
n_ = scalp[FV].sum(1); sc_ = (n_ >= 4) | (n_ >= 1) & (V[FV][:, :, 1].min(1) > _ey[1] + .24); emit('skin', V, BN, W, FV[keep & ~inner & ~sc_], FU[keep & ~inner & ~sc_], UV); emit('scalp', V, BN, W, FV[keep & sc_], FU[keep & sc_], UV); emit('glove', gP, BN, W, FV[gf], FU[gf], UV)
emit('outfit', oP, normals(oP, oF), oW, oF, oU, oUV); emit('collar', RP, normals(RP, RF), RW, RF, RF, RUV)
emit('belt', beP, normals(beP, beF), beW, beF, beF, np.zeros((len(beP), 2))); emit('buckle', bx, normals(bx, buF), buW, buF, buF, np.zeros((8, 2)))
emit('shoes', sP, normals(sP, sF), sW, sF, sU, sUV); emit('cap', CP, normals(CP, CF), CW, CF, CF, CUV)
hk = (hP[hF][:, :, 1] < line(hP[hF].reshape(-1, 3)).reshape(-1, 4) + .02).any(1); hP[:, 1] = np.minimum(hP[:, 1], line(hP) + .10); emit('hair', hP, normals(hP, hF), hW, hF[hk], hU[hk], hUV); emit('eyes', eP, normals(eP, eF), eW, eF, eU, eUV); emit('brows', bP, normals(bP, bF), bW, bF, bU, bUV)

joints = {k: [round(float(x), 5) for x in (v - mid) * S] for k, v in JJ.items() if any(k.startswith(s) for s in ('root', 'spine', 'neck', 'head', 'clav', 'shoulder', 'upper', 'lower', 'wrist', 'pelvis', 'foot', 'toe1-1', 'finger2-1', 'finger3-1', 'finger5-1'))}
grip = {s: {'c': ((c - mid) * S).round(5).tolist(), 'ax': ca.round(5).tolist(), 'pn': pn.round(5).tolist(), 'fd': fd.round(5).tolist()} for s, (c, ca, pn, fd) in GC.items()}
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
    P = (P - mid) * S; lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype('<u2'); idx = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, idx, 1); ww /= ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype('u1')
    wq[:, 0] = 255 - wq[:, 1:].sum(1)
    head['parts'].append({'name': name, 'n': len(P), 'lo': lo.round(5).tolist(), 'hi': hi.round(5).tolist(), 'p': put(q), 'nr': put(np.round(N * 127).astype('i1')), 'uv': put(uv.astype('<f4')), 'si': put(idx.astype('u1')), 'sw': put(wq), 'ix': put(t.astype('<u2')), 'ni': int(t.size)})
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); json.dump({'data': base64.b64encode(struct.pack('<I', len(h)) + h + bytes(blob)).decode()}, open(OUT + 'golfer.json', 'w')); print('golfer.json', len(h) + len(blob))

# --- textures
T = A + 'textures/'; rng = np.random.default_rng(4)
Image.open(T + 'skin_young_caucasian_male.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(OUT + 'skin.jpg', quality=84)
im = Image.open(T + 'outfit_male_casualsuit06.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS); a = np.asarray(im).astype(float) / 255; g = a.mean(2); lowf = np.asarray(Image.fromarray((g * 255).astype('u1')).filter(ImageFilter.GaussianBlur(28))).astype(float) / 255
det = np.clip(g - lowf, -.2, .2); y = np.linspace(0, 1, 1024)[:, None] * np.ones((1, 1024)); weave = rng.normal(0, .012, (1024, 1024)); pants = y > .42
cloth = np.where(pants[..., None], np.array([.80, .77, .70]) * (1 + det[..., None] * .35 + weave[..., None]), np.array([.13, .27, .42]) * (1 + weave[..., None] * 2.2)); Image.fromarray((np.clip(cloth, 0, 1) * 255).astype('u1')).save(OUT + 'cloth.jpg', quality=88)
Image.open(T + 'outfit_male_casualsuit06_normal.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(OUT + 'cloth_n.jpg', quality=82)
s = np.asarray(Image.open(T + 'outfit_shoes02.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)).astype(float) / 255; s = s.mean(2, keepdims=True); Image.fromarray((np.clip((s - s.min()) / (np.ptp(s)) * .35 + .62, 0, 1) * np.array([1, .995, .98]) * 255).astype('u1')).save(OUT + 'shoes.jpg', quality=82)
for f, o, z in (('hair_short02.png', 'hair.png', 512), ('eyes_brown.png', 'eyes.png', 256), ('eyebrows_eyebrow001.png', 'brows.png', 256)): Image.open(T + f).convert('RGBA').resize((z, z), Image.LANCZOS).quantize(128, method=Image.Quantize.FASTOCTREE).save(OUT + o, optimize=True)
