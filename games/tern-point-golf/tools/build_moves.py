"""Builds golfer/moves.json: what the golfer does between shots, from captured movement (see moves.py).
Usage: python3 -I build_moves.py <microsoft-rocketbox/Assets> <golfer folder>     needs numpy"""
import base64, json, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import *
A, G = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'; SCL, FPS = 1.02, 15
CLIPS = {'idle': ('idle_look_around_03', 0, 99), 'wait': ('idle_neutral_06', 0, 16), 'pump': ('cheer_03', .3, 99), 'big': ('cheer_05', .2, 6.6), 'wave': ('wave_01', .3, 99), 'nod': ('gestic_listen_accept_02', 0, 99), 'shrug': ('gestic_shrug_02', .6, 99), 'no': ('gestic_listen_deny_01', 0, 99)}
rest = {b: (p * SCL, R) for b, (p, R) in bind(A + 'Avatars/Professions/Police_Male_05/Export/Police_Male_05.fbx').items()}
b = base64.b64decode(json.load(open(G + 'golfer.json'))['data']); segs = json.loads(b[4:4 + struct.unpack('<I', b[:4])[0]])['segments']
one = {'pelvis': 'Pelvis', 'spineL': 'Spine', 'spineM': 'Spine1', 'chest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}; two = {'clav': 'Clavicle', 'ua2': 'UpperArm', 'fa1': 'Forearm', 'hand': 'Hand', 'th2': 'Thigh', 'shin': 'Calf', 'foot': 'Foot', 'toe': 'Toe0'}

def quat(R):
    m = R.reshape(-1, 3, 3); q = np.empty((len(m), 4)); K = np.zeros((len(m), 4, 4)); t = np.trace(m, axis1=1, axis2=2)
    K[:, 3, 3] = t; K[:, 0, 0], K[:, 1, 1], K[:, 2, 2] = 2 * m[:, 0, 0] - t, 2 * m[:, 1, 1] - t, 2 * m[:, 2, 2] - t
    for i, j in ((0, 1), (0, 2), (1, 2)): K[:, i, j] = K[:, j, i] = m[:, i, j] + m[:, j, i]
    for i, (a, c) in enumerate(((2, 1), (0, 2), (1, 0))): K[:, i, 3] = K[:, 3, i] = m[:, a, c] - m[:, c, a]
    q = np.linalg.eigh(K)[1][:, :, 3]
    for i in range(1, len(q)):
        if q[i] @ q[i - 1] < 0: q[i] *= -1
    return q
mul = lambda a, b: np.stack([a[:, 3] * b[:, 0] + a[:, 0] * b[:, 3] + a[:, 1] * b[:, 2] - a[:, 2] * b[:, 1], a[:, 3] * b[:, 1] - a[:, 0] * b[:, 2] + a[:, 1] * b[:, 3] + a[:, 2] * b[:, 0], a[:, 3] * b[:, 2] + a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] + a[:, 2] * b[:, 3], a[:, 3] * b[:, 3] - a[:, 0] * b[:, 0] - a[:, 1] * b[:, 1] - a[:, 2] * b[:, 2]], 1)
inv = lambda q: q * [-1, -1, -1, 1]
def share(par, q, ax, k):  # turn q with only part k of its twist about the limb, measured against its parent
    r = mul(inv(par), q); d = r[:, :3] @ ax; t = np.concatenate([ax * d[:, None], r[:, 3:]], 1); t /= np.linalg.norm(t, axis=1, keepdims=True); t *= np.sign(t[:, 3:] + 1e-12); a = np.arccos(np.clip(t[:, 3], -1, 1)) * (k - 1); s = np.sign(t[:, :3] @ ax + 1e-12)
    return mul(par, mul(r, np.concatenate([ax * (np.sin(a) * s)[:, None], np.cos(a)[:, None]], 1)))

out, data = {}, b''
for name, (f, t0, t1) in CLIPS.items():
    D, pel = move(f'{A}Animations/all_animations_max_motextr_static/m_{f}.max.fbx', rest); J = joints(D, pel, rest, SCL); J['mid'] = (J['L Thigh'] + J['R Thigh']) / 2
    lift = (rest['L Foot'][0][1] + rest['R Foot'][0][1]) / 2 - (J['L Foot'][0, 1] + J['R Foot'][0, 1]) / 2; S = {k: quat(D[v]) for k, v in one.items()}
    for s in 'LR':
        for k, v in two.items(): S[k + s] = quat(D[f'{s} {v}'])
        ax = lambda a, c: (lambda v: v / np.linalg.norm(v))(rest[f'{s} {c}'][0] - rest[f'{s} {a}'][0])
        S['ua1' + s] = share(S['clav' + s], S['ua2' + s], ax('UpperArm', 'Forearm'), .4); S['th1' + s] = share(S['pelvis'], S['th2' + s], ax('Thigh', 'Calf'), .4)
        fx = ax('Forearm', 'Hand'); S['fa2' + s] = share(S['fa1' + s], S['hand' + s], fx, 1.); r = mul(inv(S['fa1' + s]), S['hand' + s]); d = r[:, :3] @ fx; an = np.arctan2(d, r[:, 3]); an = (an + np.pi / 2) % np.pi - np.pi / 2; S['fa2' + s] = mul(S['fa1' + s], np.concatenate([fx * np.sin(an * .5)[:, None], np.cos(an * .5)[:, None]], 1))
    ts = np.arange(max(0, t0) * 30, min(len(pel) - 1, t1 * 30), 30 / FPS); n = len(ts); i = np.clip(np.round(ts).astype(int), 0, len(pel) - 1); Q = np.stack([S[k][i] for k in segs], 1); P = J['mid'][i] + [0, lift, 0]; P[:, [0, 2]] -= P[0, [0, 2]]
    out[name] = {'n': n, 'fps': FPS, 'q': len(data)}; data += np.round(Q * 32767).astype('<i2').tobytes(); out[name]['p'] = len(data); data += np.round(P * 1e4).astype('<i2').tobytes(); print(name, n, round(n / FPS, 1), P[0].round(3), 'feet', round(float(min(J['L Foot'][i, 1].min(), J['R Foot'][i, 1].min()) + lift), 3))
json.dump({'clips': out, 'data': base64.b64encode(data).decode()}, open(G + 'moves.json', 'w'), separators=(',', ':')); print(os.path.getsize(G + 'moves.json'))
