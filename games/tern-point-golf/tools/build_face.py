"""Builds golfer/face.json: blinks, smiles, brows and glances for the golfer's head, from the facial shapes of the same Rocketbox person.
Usage: python3 -I build_face.py <microsoft-rocketbox/Assets> <golfer folder>     needs numpy, scipy"""
import base64, json, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import *
from scipy.spatial import cKDTree
A, G = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
MIX = {'blink': {'AK_09_EyeBlinkLeft': 1, 'AK_10_EyeBlinkRight': 1}, 'smile': {'AU_12_LipCornerPuller': .45, 'SR_34_Mouth_Smile_Left': .3, 'SR_35_Mouth_Smile_Right': .3, 'AK_07_CheekSquintLeft': .5, 'AK_08_CheekSquintRight': .5, 'AK_19_EyeSquintLeft': .2, 'AK_20_EyeSquintRight': .2}, 'grin': {'HB_07_MouthSmile': .55, 'AU_12_LipCornerPuller': .55, 'SR_34_Mouth_Smile_Left': .75, 'SR_35_Mouth_Smile_Right': .75, 'AK_48_MouthUpperUpLeft': .5, 'AK_49_MouthUpperUpRight': .5, 'AK_34_MouthLowerDownLeft': .3, 'AK_35_MouthLowerDownRight': .3, 'AK_07_CheekSquintLeft': .9, 'AK_08_CheekSquintRight': .9, 'AK_19_EyeSquintLeft': .4, 'AK_20_EyeSquintRight': .4}, 'focus': {'AK_01_BrowDownLeft': .7, 'AK_02_BrowDownRight': .7, 'AK_19_EyeSquintLeft': .45, 'AK_20_EyeSquintRight': .45}, 'lift': {'AK_03_BrowInnerUp': .7, 'AK_04_BrowOuterUpLeft': .6, 'AK_05_BrowOuterUpRight': .6}, 'jaw': {'AK_25_JawOpen': .55}, 'frown': {'AK_30_MouthFrownLeft': .7, 'AK_31_MouthFrownRight': .7, 'AK_36_MouthPressLeft': .5, 'AK_37_MouthPressRight': .5}, 'left': {'AK_15_EyeLookOutLeft': .8, 'AK_14_EyeLookInRight': .8}, 'right': {'AK_13_EyeLookInLeft': .8, 'AK_16_EyeLookOutRight': .8}, 'down': {'AK_11_EyeLookDownLeft': .6, 'AK_12_EyeLookDownRight': .6}}
obj, con = nodes(A + 'Avatars/Adults/Male_Adult_08/Export/Male_Adult_08_facial.fbx'); g = next(o for o in obj.values() if o[0] == 'Geometry' and o[1][2] == 'Mesh')
P = kid(g, 'Vertices')[1][0].reshape(-1, 3) * .01; yup = P[:, 1].max() - P[:, 1].min() > 1.5; tr = (lambda v: v) if yup else (lambda v: v @ UP.T); P = tr(P); ix = kid(g, 'PolygonVertexIndex')[1][0]; F = np.where(ix < 0, ~ix, ix).reshape(-1, 3); u = kid(g, 'LayerElementUV'); UV = kid(u, 'UV')[1][0].reshape(-1, 2)[kid(u, 'UVIndex')[1][0]].reshape(-1, 3, 2); M = kid(kid(g, 'LayerElementMaterial'), 'Materials')[1][0]
print('y up', yup, 'height', P.min(0).round(2), P.max(0).round(2), 'materials', np.unique(M))
sh = {}
for o in obj.values():
    if o[0] == 'Geometry' and o[1][2] == 'Shape':
        d = np.zeros_like(P); d[kid(o, 'Indexes')[1][0]] = tr(kid(o, 'Vertices')[1][0].reshape(-1, 3) * .01); sh[o[1][1].split('\0')[0]] = d
b = base64.b64decode(json.load(open(G + 'golfer.json'))['data']); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n; p = next(q for q in h['parts'] if q['name'] == 'head'); c = p['n']
V = np.frombuffer(b, '<u2', c * 3, o + p['p']).reshape(-1, 3) / 65535 * (np.array(p['hi']) - p['lo']) + p['lo']; U = np.frombuffer(b, '<f4', c * 2, o + p['uv']).reshape(-1, 2); I = np.frombuffer(b, '<u2', p['ni'], o + p['ix']).reshape(-1, 3)
best = None
for m in np.unique(M):  # the head's own corners and the middles of its edges, matched by where they sit on the picture
    f, uv = F[M == m], UV[M == m]; a = np.concatenate([f[:, i] for i in range(3)] * 2); e = np.concatenate([f[:, i] for i in range(3)] + [f[:, (i + 1) % 3] for i in range(3)]); q = np.concatenate([uv[:, i] for i in range(3)] + [(uv[:, i] + uv[:, (i + 1) % 3]) / 2 for i in range(3)])
    side = lambda x: np.sign(x)[:, None] * .01 * (np.abs(x)[:, None] > .012); t = cKDTree(np.concatenate([q, side((P[a, 0] + P[e, 0]) / 2)], 1)); d, k = t.query(np.concatenate([U, side(V[:, 0])], 1))
    if best is None or np.median(d) < best[0]: best = (np.median(d), d, a[k], e[k])
_, d, a, e = best; Q = (P[a] + P[e]) / 2; s = np.linalg.lstsq(np.c_[Q[:, 1], np.ones(c)], V[:, 1], rcond=None)[0]; print('match', np.percentile(d, [50, 95, 100]).round(4), 'scale', s.round(3))
def norms(X):
    fn = np.cross(X[I[:, 1]] - X[I[:, 0]], X[I[:, 2]] - X[I[:, 0]]); _, inv = np.unique(V.round(5), axis=0, return_inverse=True); inv = inv.ravel(); w = np.zeros((inv.max() + 1, 3)); [np.add.at(w, inv[I[:, i]], fn) for i in range(3)]; w /= np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-12); return w[inv]
base = norms(V); out, data = {}, b''; st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); skin = (U[:, 1] > .42) * 1.
low = skin * st(1.710, 1.655, V[:, 1]) * st(1.585, 1.612, V[:, 1]) * st(-.005, .045, V[:, 2]); jaw = np.stack([V[:, 0] * .085 * low, -.003 * low * st(1.65, 1.61, V[:, 1]), .002 * low * st(.05, .02, np.abs(V[:, 0]))], 1); MIX['broad'] = jaw  # a fuller jaw, for some of them
# differences between the four faces: round cheeks, a longer chin, a wider nose, ears that stand out
x_, y_, z_ = V.T; ax = np.abs(x_); sg = np.sign(x_); B = lambda v, c, w: np.exp(-((v - c) / w) ** 2); O = np.zeros(c)
ck = skin * B(y_, 1.672, .026) * st(.022, .046, ax) * st(.018, .060, z_) * st(.092, .074, ax); MIX['cheek'] = np.stack([sg * .0052 * ck, -.0005 * ck, .0036 * ck], 1)
cn = skin * st(1.655, 1.622, y_) * st(1.585, 1.610, y_) * st(.045, .085, z_); MIX['chin'] = np.stack([-x_ * .05 * cn, -.0062 * cn, .0022 * cn], 1)
ns = skin * B(y_, 1.688, .013) * st(.026, .010, ax) * st(.110, .128, z_); MIX['nose'] = np.stack([x_ * .30 * ns, .0008 * ns, .0004 * ns], 1)
er = skin * B(y_, 1.708, .030) * st(.0755, .083, ax) * B(z_, .015, .024); MIX['ears'] = np.stack([sg * .0058 * er, O, .0012 * er], 1); HAND = ('broad', 'cheek', 'chin', 'nose', 'ears')
for name, mix in MIX.items():
    D = mix if name in HAND else (lambda D: (D[a] + D[e]) / 2 * s[0])(sum(w * sh[k] for k, w in mix.items())); D[d > .02] = 0; on = np.where(np.abs(D).max(1) > 6e-5)[0]; dn = norms(V + D) - base; on = np.where((np.abs(D).max(1) > 6e-5) | (np.abs(dn).max(1) > .02))[0]
    out[name] = {'n': len(on), 'i': len(data)}; data += on.astype('<u2').tobytes(); out[name]['d'] = len(data); data += np.round(D[on] * 1e6).clip(-32767, 32767).astype('<i2').tobytes(); out[name]['m'] = len(data); data += np.round(dn[on] * 100).clip(-127, 127).astype('i1').tobytes(); data += b'\0' * (len(data) % 2); print(name, len(on), 'largest move mm', (np.linalg.norm(D, axis=1).max() * 1000).round(1))
json.dump({'shapes': out, 'data': base64.b64encode(data).decode()}, open(G + 'face.json', 'w'), separators=(',', ':')); print(os.path.getsize(G + 'face.json'))
