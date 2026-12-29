"""Reads motion-captured movement from Microsoft's Rocketbox library (MIT licence) as rotations away from the bind pose.
Used by build_moves.py (the golfer between shots) and build_people.py (the gallery)."""
import struct, zlib
import numpy as np
B = 'Pelvis Spine Spine1 Spine2 Neck Head'.split() + [f'{s} {n}' for s in 'LR' for n in 'Clavicle UpperArm Forearm Hand Thigh Calf Foot Toe0'.split()] + [f'{s} Finger{f}{k}' for s in 'LR' for f in range(5) for k in ('', '1', '2')]
UP = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # skin points are stored along z, bones along y

def nodes(path):  # a binary FBX file as (name, properties, children)
    d = open(path, 'rb').read(); assert d[:18] == b'Kaydara FBX Binary'; big = struct.unpack('<I', d[23:27])[0] >= 7500; fm, n0 = ('<QQQ', 24) if big else ('<III', 12)
    def node(p):
        end, cnt, _ = struct.unpack(fm, d[p:p + n0]); nl = d[p + n0]; q = p + n0 + 1 + nl; name = d[p + n0 + 1:q].decode(); props = []; subs = []
        if end == 0: return None, p + n0 + 1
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
    root = ('', [], top); return {k[1][0]: k for k in kid(root, 'Objects')[2]}, [c[1] for c in kid(root, 'Connections')[2]]
kid = lambda n, k: next((c for c in n[2] if c[0] == k), None)

def euler(v):  # degrees (…,3), applied x then y then z
    a = np.radians(v); c, s = np.cos(a), np.sin(a); cx, cy, cz = c[..., 0], c[..., 1], c[..., 2]; sx, sy, sz = s[..., 0], s[..., 1], s[..., 2]
    return np.stack([np.stack([cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz], -1), np.stack([cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz], -1), np.stack([-sy, sx * cy, cx * cy], -1)], -2)

def bind(path):  # resting place and turn of every bone of a person
    obj, con = nodes(path); nm = {i: o[1][1].split('\0')[0] for i, o in obj.items() if o[0] == 'Model'}; out = {}
    for i, o in obj.items():
        if o[0] == 'Deformer' and o[1][2] == 'Cluster':
            b = next(nm[c[1]] for c in con if c[2] == i and c[1] in nm)[6:]; M = kid(o, 'TransformLink')[1][0].reshape(4, 4); R = M[:3, :3].T; out[b] = (M[3, :3] * .01, R / np.linalg.norm(R, axis=0))
    return out

def move(path, rest):  # every frame (30 a second): bone turns away from rest, and where the pelvis is
    obj, con = nodes(path); model = {i: o for i, o in obj.items() if o[0] == 'Model'}; name = {i: o[1][1].split('\0')[0] for i, o in model.items()}; par = {c[1]: c[2] for c in con if c[0] == 'OO' and c[1] in model and c[2] in model}
    P = {i: {k[1][0]: np.array(k[1][4:7], float) for k in kid(o, 'Properties70')[2] if len(k[1]) == 7} for i, o in model.items()}; cur = {}
    for c in con:
        if c[0] == 'OP' and c[1] in obj and obj[c[1]][0] == 'AnimationCurveNode' and c[2] in model:
            for e in con:
                if e[0] == 'OP' and e[2] == c[1] and e[1] in obj and obj[e[1]][0] == 'AnimationCurve': cur[c[2], c[3], 'XYZ'.index(e[3][-1])] = obj[e[1]]
    T = max(int(kid(c, 'KeyTime')[1][0][-1]) for c in cur.values()); n = T // 1539538600 + 1; t = np.arange(n) * 1539538600.
    def track(i, k):
        v = np.repeat(P[i].get(k, np.zeros(3))[None], n, 0)
        for a in range(3):
            c = cur.get((i, k, a))
            if c is not None: y = kid(c, 'KeyValueFloat')[1][0].astype(float); y = np.degrees(np.unwrap(np.radians(y))) if 'Rot' in k else y; v[:, a] = np.interp(t, kid(c, 'KeyTime')[1][0].astype(float), y)
        return v
    memo = {}
    def world(i):
        if i not in memo:
            R = euler(P[i].get('PreRotation', np.zeros(3))) @ euler(track(i, 'Lcl Rotation')); x = track(i, 'Lcl Translation')
            if i in par: Rp, xp = world(par[i]); x = xp + np.einsum('nij,nj->ni', Rp, x); R = Rp @ R
            memo[i] = (R, x)
        return memo[i]
    ids = {name[i][6:]: i for i in model if name[i].startswith('Bip01 ')}
    return {b: world(ids[b])[0] @ rest[b][1].T for b in B if b in ids and b in rest}, world(ids['Pelvis'])[1] * .01

def joints(D, pel, rest, k=1.):  # joint positions of a person with their own bone lengths
    up = {'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
    for s in 'LR':
        up.update({f'{s} Clavicle': 'Spine2', f'{s} UpperArm': f'{s} Clavicle', f'{s} Forearm': f'{s} UpperArm', f'{s} Hand': f'{s} Forearm', f'{s} Thigh': 'Pelvis', f'{s} Calf': f'{s} Thigh', f'{s} Foot': f'{s} Calf', f'{s} Toe0': f'{s} Foot'})
        for f in range(5): up.update({f'{s} Finger{f}': f'{s} Hand', f'{s} Finger{f}1': f'{s} Finger{f}', f'{s} Finger{f}2': f'{s} Finger{f}1'})
    J = {'Pelvis': pel * k}
    for b in B[1:]:
        if b in rest and b in D: J[b] = J[up[b]] + D[up[b]] @ (rest[b][0] - rest[up[b]][0])
    return J
