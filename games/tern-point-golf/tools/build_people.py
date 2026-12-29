"""Builds golfer/people.webp and people_n.webp: twelve spectators in eight poses, with the direction each spot faces so the sun can light them.
Usage: python3 -I build_people.py pose <microsoft-rocketbox/Assets> <work folder>; node build_people.mjs <work folder> <three.min.js>; python3 -I build_people.py pack <work folder> <golfer folder>"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import *
from PIL import Image
CAST = ['Female_Adult_01', 'Male_Adult_14', 'Male_Adult_01', 'Female_Adult_08', 'Male_Adult_16', 'Female_Adult_17', 'Male_Adult_12', 'Male_Adult_11', 'Female_Adult_12', 'Male_Adult_13', 'Female_Adult_05', 'Male_Adult_06']; YAW = [14, -20, 8, -12, 22, -6, 16, -24, 10, -14, 20, -8]
if sys.argv[1] == 'pose':
    A, W = sys.argv[2].rstrip('/') + '/', sys.argv[3].rstrip('/') + '/'; os.makedirs(W, exist_ok=True); info = []; clip = lambda s, n, r: move(f'{A}Animations/all_animations_max_motextr_static/{s}_{n}.max.fbx', r); UPPER = [b for b in B if not any(k in b for k in ('Pelvis', 'Thigh', 'Calf', 'Foot', 'Toe'))]
    for who, name in enumerate(CAST):
        base = f'{A}Avatars/Adults/{name}/'; rest = bind(f'{base}Export/{name}.fbx'); obj, con = nodes(f'{base}Export/{name}.fbx'); g = next(o for o in obj.values() if o[0] == 'Geometry'); P = kid(g, 'Vertices')[1][0].reshape(-1, 3) * .01 @ UP.T; ix = kid(g, 'PolygonVertexIndex')[1][0]; F = np.where(ix < 0, ~ix, ix).reshape(-1, 3)
        u = kid(g, 'LayerElementUV'); UV = kid(u, 'UV')[1][0].reshape(-1, 2)[kid(u, 'UVIndex')[1][0]].reshape(-1, 3, 2); N = (kid(kid(g, 'LayerElementNormal'), 'Normals')[1][0].reshape(-1, 3) @ UP.T).reshape(-1, 3, 3); M = kid(kid(g, 'LayerElementMaterial'), 'Materials')[1][0]; mats = [obj[c[1]][1][1].split('\0')[0].lower() for c in con if c[1] in obj and obj[c[1]][0] == 'Material']
        nm = {i: o[1][1].split('\0')[0] for i, o in obj.items() if o[0] == 'Model'}; w = np.zeros((len(P), len(B)))
        for i, o in obj.items():
            if o[0] == 'Deformer' and o[1][2] == 'Cluster' and kid(o, 'Weights'):
                b = next(nm[c[1]] for c in con if c[2] == i and c[1] in nm)[6:]; w[kid(o, 'Indexes')[1][0], B.index(b if b in B and b in rest else 'Head')] += kid(o, 'Weights')[1][0]
        w /= np.maximum(w.sum(1, keepdims=True), 1e-9); s = name[0].lower(); C = {}
        idle, clap, hands, sit = clip(s, 'idle_neutral_01' if s == 'f' else 'idle_neutral_06', rest), clip(s, 'claphands_01', rest), clip(s, 'cheer_01' if s == 'f' else 'cheer_04', rest), clip(s, 'sit_chair_idle_neutral_01', rest); wait = clip(s, 'idle_waiting_01', rest); at = lambda c, i: ({b: c[0][b][i] for b in c[0]}, c[1][i])
        gap = lambda c: (lambda J: np.linalg.norm(J['L Hand'] - J['R Hand'], axis=1))(joints(*c, rest)); n = len(clap[1]); d = gap(clap)[n // 4:n * 3 // 4]; cl = n // 4 + int(d.argmin()); near = d[max(0, cl - n // 4 - 9):cl - n // 4 + 10]; op = max(n // 4, cl - 9) + int(np.where(near < .42, near, 0).argmax()); d = near; hi = joints(*hands, rest); top = int((hi['L Hand'][:, 1] + hi['R Hand'][:, 1]).argmax())
        akimbo = joints(*wait, rest); el = np.linalg.norm(akimbo['L Forearm'] - akimbo['R Forearm'], axis=1) - .4 * np.linalg.norm(akimbo['L Hand'] - akimbo['R Hand'], axis=1); ns = len(sit[1])
        seat = lambda up, i: ({**at(sit, ns // 3)[0], **{b: v for b, v in at(up, i)[0].items() if b in UPPER}}, at(sit, ns // 3)[1])
        poses = [at(idle, len(idle[1]) * (3 + who % 4) // 8), at(wait, int(el.argmax())), at(clap, op), at(clap, cl), at(hands, top), at(sit, ns // 3), seat(clap, op), seat(clap, cl)]; out = []
        for D, pel in poses:
            J = joints(D, pel, rest); X = np.zeros_like(P); R = np.zeros((len(P), 3, 3))
            for k, b in enumerate(B):
                if b in J: v = w[:, k:k + 1]; X += v * ((P - rest[b][0]) @ D[b].T + J[b]); R += v[:, :, None] * D[b]
            a = np.radians(YAW[who]); T = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); X -= [pel[0], X[:, 1].min(), pel[2]]; n_ = np.einsum('fij,fcj->fci', R[F[:, 0]], N); out.append(np.concatenate([(X @ T.T)[F].reshape(-1, 3), (n_ @ T.T).reshape(-1, 3)], 1).astype('<f4'))
        np.concatenate([o.ravel() for o in out] + [UV.astype('<f4').ravel()]).tofile(f'{W}p{who}.bin'); tex = {}
        for t in os.listdir(base + 'Textures'):
            k = next((k for k in ('opacity', 'head', 'body') if k in t and 'color' in t), None)
            if k: im = Image.open(f'{base}Textures/{t}').convert('RGBA'); im.thumbnail((1024, 1024)); im.save(f'{W}{who}_{k}.png'); tex[k] = 1
        kind = [next((k for k in ('opacity', 'head', 'body') if k in m), ['body', 'head', 'opacity'][min(i, 2)]) for i, m in enumerate(mats)]; info.append({'tris': len(F), 'mat': [kind[m] for m in M], 'poses': len(out)}); print(name, len(F), mats, sorted(tex), 'clap', d.min().round(2), d.max().round(2))
    for i in info: r = []; [r.append([m, 1]) if not r or r[-1][0] != m else r[-1].__setitem__(1, r[-1][1] + 1) for m in i['mat']]; i['mat'] = r
    json.dump(info, open(W + 'info.json', 'w'))
else:
    W, G = sys.argv[2].rstrip('/') + '/', sys.argv[3].rstrip('/') + '/'; a, n = (np.asarray(Image.open(W + f).convert('RGBA'), float) / 255 for f in ('color.png', 'normal.png')); al = a[..., 3:]; half = lambda x: (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4
    def fill(c, m):  # carry colours outward past the outline so small copies have no dark rim
        c, m = c * m, m.copy()
        for k in range(24):
            s = sum(np.roll(c, d, x) for x in (0, 1) for d in (-1, 1)); t = sum(np.roll(m, d, x) for x in (0, 1) for d in (-1, 1)); e = (m <= 0) & (t > 0); c = np.where(e, s / np.maximum(t, 1e-6), c); m = np.where(e, 1., m)
        return c / np.maximum(m, 1e-6)
    m = half(al); c = half(a[..., :3] * al) / np.maximum(m, 1e-6); c = fill(c, (m > .02) * 1.); q = half(n[..., :3] * al) / np.maximum(m, 1e-6); q = fill(q, (m > .02) * 1.); im = lambda x: Image.fromarray((x.clip(0, 1) * 255 + .5).astype('u1'))
    im(np.concatenate([c, m], 2)).save(G + 'people.webp', quality=82, alpha_quality=90, method=6, exact=True); o = im(q); o.resize((o.width // 2, o.height // 2), Image.BOX).save(G + 'people_n.webp', quality=80, method=6); print(o.size, os.path.getsize(G + 'people.webp'), os.path.getsize(G + 'people_n.webp'))
