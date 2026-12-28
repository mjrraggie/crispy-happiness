"""Solves the golfer's motion and writes golfer/swing.json.
Every frame is fitted at once: both hands stay locked to the club, the feet stay planted, joints stay inside human
limits, the club passes through the positions coaches measure (P1 to P10), and the whole thing moves smoothly.
Usage: python3 build_swing.py <golfer.json> <output folder> [clip ...]     needs numpy, scipy, jax"""
import base64, json, struct, sys
import numpy as np, jax, jax.numpy as jnp
from scipy.optimize import minimize
jax.config.update('jax_enable_x64', True)
b = base64.b64decode(json.load(open(sys.argv[1]))['data']); n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + n]); D = np.pi / 180
J = {k[:-8] if k.endswith('____head') else k: np.array(v) for k, v in H['joints'].items()}; unit = lambda v: v / np.linalg.norm(v)
hipC = (J['upperleg01.L'] + J['upperleg01.R']) / 2
def skew(k): z = jnp.zeros_like(k[..., 0]); return jnp.stack([jnp.stack([z, -k[..., 2], k[..., 1]], -1), jnp.stack([k[..., 2], z, -k[..., 0]], -1), jnp.stack([-k[..., 1], k[..., 0], z], -1)], -2)
def rv(v):  # rotation vector to matrix
    t2 = (v * v).sum(-1)[..., None, None] + 1e-12; t = jnp.sqrt(t2); K = skew(v); return jnp.eye(3) + jnp.sin(t) / t * K + (1 - jnp.cos(t)) / t2 * (K @ K)
def ax(k, a): return rv(jnp.asarray(k) * a[..., None])
def euler(tilt, side, yaw):  # golfer space: bend toward the ball, lean away from the target, turn; includes the quarter turn from the rest pose
    Z, X, Y = np.eye(3)[2], np.eye(3)[0], np.eye(3)[1]; return ax(Z, -tilt * D) @ ax(X, side * D) @ ax(Y, yaw * D) @ rv(jnp.array([0, np.pi / 2, 0.]))
SIDE = []
for s, sx in (('L', 1), ('R', -1)):
    g = {k: np.array(v) for k, v in H['grip'][s].items()}; u = unit(J['lowerarm01.' + s] - J['upperarm01.' + s]); f = unit(J['wrist.' + s] - J['lowerarm01.' + s]); hinge = unit(np.cross(u, f)); rest = np.arccos(u @ f)
    fd, pn = g['fd'], g['pn']; rad = np.cross(fd, pn); rad = rad if rad @ g['ax'] > 0 else -rad; fl = unit(np.cross(hinge, f)); p2 = pn - f * (pn @ f); A0 = np.arctan2(*(lambda t: (t @ unit(np.cross(f, fl)), t @ fl))(unit(p2))); r2 = rad - f * (rad @ f)
    # pronation: 0 = palm up, 90 = thumb up, 180 = palm down
    # turning the forearm by +p about f moves the palm from fl toward thumbdir; the thumb is a quarter turn ahead of or behind the palm
    q = np.sign(np.cross(pn, rad) @ f)  # +1: thumb leads the palm in the + sense
    T, K = J['upperleg01.' + s], J['lowerleg01.' + s]; F = J['foot.' + s]; kx = unit(np.cross(unit(K - T), [0, 0, 1.])); kx = kx if np.cross(kx, unit(F - K))[2] < 0 else -kx
    pe = g['pn'] - g['ax'] * (g['pn'] @ g['ax']); pe = unit(pe)
    SIDE.append(dict(cl=J['clavicle.' + s], sh=J['upperarm01.' + s], el=J['lowerarm01.' + s], wr=J['wrist.' + s], hip=T, kn=K, an=F, toe=J['toe1-1.' + s], u=u, f=f, hinge=hinge, rest=rest, fd=fd, pn=pn, rad=rad, A0=A0, q=q, kx=kx, c=g['c'], ca=g['ax'], pe=pe, sx=sx))
    print(s, 'elbow rest', round(rest / D), 'palm angle', round(A0 / D), 'thumb sense', q)
N_ = dict(pel=3, pelR=3, sp1=3, sp2=3, sp3=3, nk=3, hd=3, clL=2, clR=2, shL=3, shR=3, elL=1, elR=1, prL=1, prR=1, wrL=2, wrR=2, hipL=3, hipR=3, knL=1, knR=1, anL=3, anR=3, toL=1, toR=1); SL = {}; o = 0
for k, v in N_.items(): SL[k] = slice(o, o + v); o += v
ND = o
def fk(P):  # P: frames x dof
    g = lambda k: P[:, SL[k]]; o = {}; R0 = rv(jnp.array([0, np.pi / 2, 0.])); at = lambda Q, p, a, b_: p + jnp.einsum('tij,j->ti', Q, jnp.asarray(b_ - a))
    Qp = R0 @ rv(g('pelR')); pel = g('pel'); Q1 = Qp @ rv(g('sp1')); p1 = at(Qp, pel, hipC, J['spine04']); Q2 = Q1 @ rv(g('sp2')); p2 = at(Q1, p1, J['spine04'], J['spine03']); Qc = Q2 @ rv(g('sp3')); pc = at(Q2, p2, J['spine03'], J['spine02'])
    Qn = Qc @ rv(g('nk')); pn = at(Qc, pc, J['spine02'], J['neck01']); Qh = Qn @ rv(g('hd')); ph = at(Qn, pn, J['neck01'], J['head']); o.update(pelvis=(Qp, pel), spineL=(Q1, p1), spineM=(Q2, p2), chest=(Qc, pc), neck=(Qn, pn), head=(Qh, ph))
    for i, s in enumerate('LR'):
        S = SIDE[i]; cl = g('cl' + s); Qk = Qc @ rv(jnp.stack([0 * cl[:, 0], S['sx'] * -cl[:, 1], S['sx'] * cl[:, 0]], -1)); a = at(Qc, pc, J['spine02'], S['cl']); sh = at(Qk, a, S['cl'], S['sh']); Qu = Qk @ rv(g('sh' + s)); el = at(Qu, sh, S['sh'], S['el'])
        Qf = Qu @ ax(S['hinge'], g('el' + s)[:, 0] - S['rest']); wr = at(Qf, el, S['el'], S['wr']); pr = g('pr' + s)[:, 0]; Qw = Qf @ ax(S['f'], pr); w = g('wr' + s); Qd = Qw @ ax(np.cross(S['fd'], S['pn']), w[:, 0]) @ ax(S['pn'], w[:, 1])
        o['clav' + s] = (Qk, a); o['ua' + s] = (Qu, sh); o['fa' + s] = (Qf, el); o['fw' + s] = (Qw, el); o['hand' + s] = (Qd, wr); o['c' + s] = at(Qd, wr, S['wr'], S['c']); e = lambda v, Q=Qd: jnp.einsum('tij,j->ti', Q, jnp.asarray(v)); o['ca' + s] = e(S['ca']); o['pe' + s] = e(S['pe'])
        fw = e(S['f'], Qf); o['wf' + s] = jnp.arcsin(jnp.clip(-(fw * e(S['pn'])).sum(-1), -.999, .999)); o['wd' + s] = jnp.arcsin(jnp.clip(-(fw * e(S['rad'])).sum(-1), -.999, .999)); o['pron' + s] = S['q'] * -(pr + S['A0'])
        hp = at(Qp, pel, hipC, S['hip']); Qt = Qp @ rv(g('hip' + s)); kn = at(Qt, hp, S['hip'], S['kn']); Qs = Qt @ ax(S['kx'], g('kn' + s)[:, 0]); an = at(Qs, kn, S['kn'], S['an']); Qa = Qs @ rv(g('an' + s)); to = at(Qa, an, S['an'], S['toe']); Qo = Qa @ ax(np.array([1., 0, 0]), g('to' + s)[:, 0])
        o['th' + s] = (Qt, hp); o['shin' + s] = (Qs, kn); o['foot' + s] = (Qa, an); o['toe' + s] = (Qo, to)
    return o

# --- what each club asks for: ball to toes, stance width, ball position, spine tilt
CL = dict(wedge=dict(L=.90, lie=63, toe=.46, w=.34, bz=.00, tilt=39, side=6, lean=.055, dr=0), iron=dict(L=.94, lie=61, toe=.52, w=.42, bz=.04, tilt=37, side=8, lean=.045, dr=0), driver=dict(L=1.14, lie=54, toe=.74, w=.54, bz=.17, tilt=32, side=12, lean=-.02, dr=1), putter=dict(L=.88, lie=69, toe=.27, w=.30, bz=.05, tilt=46, side=2, lean=.01, dr=0))
NB, ND_, NT, NR = 20, 20, 24, 16
def track(keys, f):  # smooth curve through (frame, value) keys
    from scipy.interpolate import PchipInterpolator
    k = np.array([a for a, _ in keys], float); v = np.array([np.atleast_1d(x) for _, x in keys], float); y = PchipInterpolator(k, v, axis=0)(np.clip(f, k[0], k[-1])); return y[:, 0] if y.shape[1] == 1 else y
def targets(c):
    C = CL[c]; dv = C['dr']; full = c != 'putter'; n = NB + ND_ + NT + NR + 1 if full else 25; f = np.arange(n, dtype=float); T = {'n': n, 'full': full}; A = 0; B = NB; I = NB + ND_; F = I + NT; R = F + NR
    b_ = lambda s: s * NB; d_ = lambda s: B + (1 - s) * ND_; t_ = lambda t: I + t * NT; K = lambda *k: track(k, f)
    if not full:
        s = np.linspace(1, -1, n); T['s'] = s; z = 0 * f; T.update(pt=46 + z, py=-s * 2, ps=1 + z, pp=25 + z, ct=C['tilt'] + z, cs=2 - s * 1.5, cy=-s * 7.5, dirs=None, sdir=None)
        T.update(kL=20 + z, kR=20 + z, elL=22 + z, elR=28 + z, wfL=-8 + z, wfR=-14 + z, wdL=-14 + z, wdR=-14 + z, comz=C['bz'] + z, lift=z, look=z, contact=np.arange(n)); a = s * .30; T['head_z'] = np.sin(a) * .78; T['head_y'] = (1 - np.cos(a)) * .55; T['w_ball'] = np.ones(n); return T
    T['pt'] = K((A, 20), (B, 17), (I, 13), (t_(.45), 5), (F, -2), (R, 0)); T['py'] = K((A, 0), (b_(.25), -8), (b_(.57), -27), (B, -45), (d_(.8), -38), (d_(.57), -16), (d_(.2), 22), (I, 40), (t_(.2), 58), (t_(.45), 76), (t_(.75), 90), (F, 96), (R, 88))
    T['ps'] = K((A, 2), (B, -8), (I, 9), (t_(.4), 6), (F, 0)); T['ct'] = K((A, C['tilt']), (B, C['tilt'] - 1), (I, C['tilt'] - 5), (t_(.3), C['tilt'] - 8), (t_(.6), 16), (F, -4), (R, 1))
    T['cs'] = K((A, C['side']), (b_(.5), 3), (B, 3), (d_(.5), 9), (I, 25 + 2 * dv), (t_(.3), 28 + 3 * dv), (t_(.7), 12), (F, 3), (R, 0)); T['cy'] = K((A, 3), (b_(.25), -24), (b_(.57), -62), (B, -90 - 4 * dv), (d_(.8), -78), (d_(.57), -48), (d_(.2), 6), (I, 33), (t_(.2), 54), (t_(.45), 82), (t_(.75), 112), (F, 124), (R, 94))
    T['kL'] = K((A, 20), (B, 32), (d_(.5), 30), (I, 12), (t_(.4), 5), (F, 6), (R, 6)); T['kR'] = K((A, 20), (B, 17), (d_(.4), 30), (I, 34), (t_(.45), 44), (F, 52), (R, 40))
    T['elL'] = K((A, 8), (B, 14), (d_(.3), 7), (I, 5), (t_(.3), 8), (t_(.5), 40), (t_(.75), 88), (F, 100), (R, 75)); T['elR'] = K((A, 18), (b_(.25), 24), (b_(.57), 72), (B, 104), (d_(.57), 86), (d_(.2), 52), (I, 26), (t_(.2), 8), (t_(.45), 10), (t_(.75), 55), (F, 78), (R, 70))
    T['wfL'] = K((A, -14), (b_(.57), -8), (B, -2), (d_(.4), 8), (I, 6), (t_(.25), -14), (t_(.6), -22), (F, -22)); T['wfR'] = K((A, -18), (b_(.57), -36), (B, -52), (d_(.3), -50), (I, -30), (t_(.25), -8), (t_(.6), 0), (F, -8))
    T['wdL'] = K((A, -16), (b_(.25), 0), (b_(.57), 16), (B, 20), (d_(.3), 20), (I, -14), (t_(.2), -18), (t_(.5), 10), (F, 12)); T['wdR'] = K((A, -12), (B, 8), (d_(.3), 4), (I, -16), (t_(.5), 6), (F, 6))
    w = C['w']; T['comz'] = C['bz'] + K((A, 0), (b_(.4), .20 * w), (B, .14 * w), (d_(.6), -.02 * w), (I, -.24 * w), (t_(.45), -.38 * w), (F, -.46 * w), (R, -.44 * w)); T['lift'] = K((A, 0), (d_(.35), 0), (I, .13), (t_(.2), .32), (t_(.45), .64), (F, 1), (R, 1)); T['look'] = K((A, 0), (t_(.28), 0), (t_(.65), .8), (F, 1))
    h0 = np.array([-.0, 0, 0]); T['sdir'] = [(b_(.22), (.04, .02, 1)), (b_(.57), (-.34, .92, .20)), (b_(.8), (-.30, .86, -.42)), (B, (-.02, .22 - .16 * dv, -.97)), (d_(.8), (-.32, .84, -.40)), (d_(.57), (-.42, .88, .22)), (d_(.38), (-.36, .60, .72)), (d_(.2), (-.12, .02, .99)), (t_(.2), (-.06, .0, -1)), (t_(.45), (-.44, .86, -.24)), (t_(.7), (-.62, .55, .56)), (F, (.70, -.38, .60)), (R, (.18, .62, -.76))]
    T['hands'] = [(b_(.57), (-.50, 1.26, .60)), (B, (-.80, 1.66, .36)), (d_(.57), (-.52, 1.22, .50)), (d_(.2), (-.50, .86, .20)), (t_(.2), (-.44, .92, -.46)), (t_(.45), (-.52, 1.34, -.66)), (F, (-.97, 1.58, -.28)), (R, (-.62, 1.06, -.62))]
    T['hx'] = K((A, 0), (B, .025 + .02 * dv), (d_(.5), .015 + .03 * dv), (I, .01 + .05 * dv), (t_(.25), -.01 + .05 * dv)); T['hw'] = K((A, 1), (t_(.25), 1), (t_(.5), 0)); T['w_ball'] = np.zeros(n); T['w_ball'][0] = 1; T['w_ball'][I] = 1; T['idx'] = (A, B, I, F, R); return T
def solve(c, it=2500, warm=None):
    C = CL[c]; T = targets(c); n = T['n']; full = T['full']; tx = -(C['toe'] + .075); fz = [C['bz'] - C['w'] / 2, C['bz'] + C['w'] / 2]; ank = tx - .135
    wd = {}
    for k in ('hands', 'sdir'):
        if full:
            f = np.arange(n); v = track([(a, np.array(q) / (np.linalg.norm(q) if k == 'sdir' else 1)) for a, q in T[k]], f); w_ = np.full(n, .25); 
            for a, q in T[k]: w_[int(round(a))] = 5 if int(round(a)) in T['idx'] else 1
            first, last = T[k][0][0], T[k][-1][0]; w_[f < first] = 0; I = T['idx'][2]; lo, hi = max(a for a, _ in T[k] if a < I), min(a for a, _ in T[k] if a > I); w_[(f > lo) & (f < hi)] = 0; T[k] = v / (np.linalg.norm(v, axis=1, keepdims=True) if k == 'sdir' else 1); wd[k] = w_
    qP = euler(jnp.array(T['pt'] * 0 + (22 if not full else T['pt'])), jnp.array(T['ps']), jnp.array(T['py'])); qC = euler(jnp.array(T['ct']), jnp.array(T['cs']), jnp.array(T['cy']))
    foot0 = []
    for i, s in enumerate('LR'):
        yaw = (-(-24 if full else -10) if i == 0 else -(8 if full else 6)) * D; lf = T['lift'] if i and full else 0 * np.arange(n); y_ = yaw + (lf * 58 * D if i else 0); a = -lf * 60 * D
        Qy = np.array(ax(np.array([0, 1., 0]), jnp.array(yaw + lf * 0 + np.zeros(n)))); Qy2 = np.array(ax(np.array([0, 1., 0]), jnp.array(np.zeros(n) + y_))); Qp_ = np.array(ax(np.array([0, 0, 1.]), jnp.array(a + np.zeros(n)))); R0 = np.array(rv(jnp.array([0, np.pi / 2, 0.])))
        toe = np.stack([np.full(n, tx + .02 * (i == 0)), np.full(n, J['toe1-1.L'][1]) + 0 * lf, np.full(n, fz[i] - (.03 if i == 0 else 0)) - .03 * lf], 1); foot0.append((Qy2 @ Qp_ @ R0, toe, Qy2 @ np.array(ax(np.array([0, 0, 1.]), jnp.array(a * .25 + np.zeros(n)))) @ R0))
    H0 = lambda x, lo, hi: jnp.maximum(0, lo - x) + jnp.maximum(0, x - hi)
    I = T['idx'][2] if full else n // 2
    def loss(x, full_out=False):
        P = x.reshape(n, ND); o = fk(P); L = {}; sq = lambda v: (v * v).sum(-1) if v.ndim > 1 else v * v; g = lambda k: P[:, SL[k]]
        ca, c0, cR, cb, pe, pr = o['caL'], o['cL'], o['cR'], o['caR'], o['peL'], o['peR']
        L['grip'] = sq((cR - c0 - ca * .068) / .003).sum() + sq((cb - ca) / .03).sum() + sq((pr + jnp.einsum('tij,tj->ti', rv(-ca * 30 * D), pe)) / .16).sum()
        butt = c0 - ca * .045; head = butt + ca * C['L']; wb = jnp.array(T['w_ball'])
        if full:
            goal = jnp.array([0, .012, 0.]); L['ball'] = (wb * sq((head - goal) / .004)).sum(); L['lean'] = ((butt[0, 2] + C['lean']) / .02) ** 2 + ((butt[I, 2] + .10 - .05 * C['dr'] + .02) / .025) ** 2
            L['dir'] = (jnp.array(wd['sdir']) * sq((ca - T['sdir']) / .07)).sum(); L['hands'] = (jnp.array(wd['hands']) * sq((c0 - T['hands']) / .07)).sum()
        else:
            goal = jnp.stack([jnp.zeros(n), .012 + jnp.array(T['head_y']) * .25, jnp.array(T['head_z'])], 1); L['ball'] = sq((head - goal) / .006).sum(); L['lean'] = ((butt[I, 2] + C['lean']) / .01) ** 2
        L['lie'] = ((ca[0 if full else I, 1] + np.sin(C['lie'] * D)) / .015) ** 2
        # square face at address and impact: the back of the lead hand looks at the target, turned up toward the eyes
        up = jnp.cross(jnp.cross(ca, jnp.array([0, 0, -1.])), ca); eye = jnp.cross(ca, up); eye = eye * jnp.sign(eye[:, 1:2]); st = 26 * D; fwd = up / jnp.linalg.norm(up, axis=1, keepdims=True); eye = eye / jnp.linalg.norm(eye, axis=1, keepdims=True); L['face'] = ((wb if full else jnp.ones(n)) * sq((-pe - fwd * jnp.cos(st) - eye * jnp.sin(st)) / .05)).sum()
        rd = lambda Q, G: ((Q - G) ** 2).sum((-1, -2)) / 2
        L['pelvis'] = (rd(o['pelvis'][0], qP) / .08 ** 2).sum(); L['chest'] = (rd(o['chest'][0], qC) / .06 ** 2).sum(); s1, s2, s3 = g('sp1'), g('sp2'), g('sp3'); L['spine'] = sq((s1 - s2) / .10).sum() + sq((s2 - s3) / .10).sum()
        for i, s in enumerate('LR'):
            Q, toe, Qt = foot0[i]; L['foot' + s] = sq((o['toe' + s][1] - toe) / .003).sum() + (rd(o['foot' + s][0], jnp.array(Q)) / .05 ** 2).sum() + (rd(o['toe' + s][0], jnp.array(Qt)) / .08 ** 2).sum()
            L['knee' + s] = sq((g('kn' + s)[:, 0] / D - T['k' + s]) / 5).sum() + sq(H0(g('kn' + s)[:, 0] / D, 3, 75) / 1.).sum(); e = g('el' + s)[:, 0] / D; L['elbow' + s] = sq((e - T['el' + s]) / 9).sum() + sq(H0(e, 3, 135) / 1.).sum()
            wf, wd_ = o['wf' + s] / D, o['wd' + s] / D; L['wrist' + s] = sq((wf - T['wf' + s]) / 9).sum() + sq((wd_ - T['wd' + s]) / 9).sum() + sq(H0(wf, -62, 40) / 1.5).sum() + sq(H0(wd_, -34, 24) / 1.5).sum(); pn = o['pron' + s] / D; L['pron' + s] = sq(H0(pn, 12, 165) / 1.5).sum() + sq((pn - 95) / 70).sum()
            sh = g('sh' + s); u = jnp.asarray(SIDE[i]['u']); L['shoulder' + s] = sq((sh @ u) / .7).sum() + sq(H0((sh @ u) / D, -60, 60) / 3).sum(); cl = g('cl' + s) / D; L['clav' + s] = sq((cl - jnp.array([-5., 4.])) / 7).sum() + sq(H0(cl[:, 0], -14, 24) / 2).sum() + sq(H0(cl[:, 1], -18, 24) / 2).sum()
            hp = g('hip' + s); L['hip' + s] = sq(hp[:, 1] / .45).sum() + sq(hp[:, 2] / .45).sum(); L['ankle' + s] = sq(g('an' + s) / .7).sum()
        # weight over the feet
        com = .30 * o['chest'][1] + .22 * o['pelvis'][1] + .10 * o['head'][1] + .12 * c0 + .10 * (o['shinL'][1] + o['shinR'][1]) + .03 * (o['footL'][1] + o['footR'][1]); L['com'] = sq((com[:, 0] - (ank + .085)) / .025).sum() + sq((com[:, 2] - jnp.array(T['comz'])) / .025).sum()
        # eyes on the ball, then on the target
        Qh, ph = o['head']; ey = ph + jnp.einsum('tij,j->ti', Qh, jnp.array([0, .05, .10])); lk = jnp.array(T['look'])[:, None]; gz = jnp.array([0, .02, 0.]) * (1 - lk) + jnp.array([2., 1.9, -14.]) * lk - ey; gz = gz / jnp.linalg.norm(gz, axis=1, keepdims=True); hf = jnp.einsum('tij,tj->ti', Qh, jnp.concatenate([0 * lk, -.42 * (1 - lk) - .02 * lk, .907 + .09 * lk], 1)); L['gaze'] = sq((hf - gz) / .12).sum() + sq(g('nk') / .35).sum() + sq(g('hd') / .35).sum() + sq((g('nk') - g('hd')) / .4).sum()
        if full: L['head'] = (jnp.array(T['hw']) * (sq((ph[:, 2] - ph[0, 2] - jnp.array(T['hx'])) / .012) + sq((ph[:, 1] - ph[0, 1] + .01) / .03))).sum()
        # keep arms and club out of the body
        A, B_ = o['pelvis'][1], o['neck'][1]; hc = ph + jnp.einsum('tij,j->ti', Qh, jnp.array([0, .08, .03]))
        def cap(p, a, b_, r): ab = b_ - a; t = jnp.clip(((p - a) * ab).sum(-1) / (ab * ab).sum(-1), 0, 1); d = jnp.sqrt(((p - a - ab * t[:, None]) ** 2).sum(-1) + 1e-9); return sq(jnp.maximum(0, r - d) / .008).sum()
        cl_ = 0
        for s in 'LR':
            w0, e0 = o['hand' + s][1], o['fa' + s][1]; cl_ += cap(w0, A, B_, .175) + cap(e0, A, B_, .165) + cap((w0 + e0) / 2, A, B_, .165) + cap(w0, hc, hc + .001, .17) + cap(e0, hc, hc + .001, .17) + cap((w0 + e0) / 2, hc, hc + .001, .16)
        for s in 'LR':
            for t in 'LR': cl_ += cap(o['hand' + s][1], o['th' + t][1], o['shin' + t][1], .135) + cap(c0 + ca * .05, o['th' + t][1], o['shin' + t][1], .13)
            cl_ += cap(butt, o['th' + s][1], o['shin' + s][1], .10) + cap(butt, A, B_, .17)
        for q in (.2, .35, .5, .65, .8, .95): p = butt + ca * C['L'] * q; cl_ += cap(p, hc, hc + .001, .15) + cap(p, A, B_, .165) + cap(p, o['uaL'][1], o['faL'][1], .06) * (q > .3) + cap(p, o['uaR'][1], o['faR'][1], .06) * (q > .3)
        L['clear'] = cl_
        vv = P[2:] - 2 * P[1:-1] + P[:-2]; L['smooth'] = sq(vv / .018).sum() + sq((c0[2:] - 2 * c0[1:-1] + c0[:-2]) / .012).sum() + sq((ca[2:] - 2 * ca[1:-1] + ca[:-2]) / .10).sum() + sq((ph[2:] - 2 * ph[1:-1] + ph[:-2]) / .003).sum()
        if full_out: return L, o, head, butt
        return sum(L.values())
    x0 = np.zeros((n, ND)); x0[:, SL['pel']] = [ank - .05, .93, C['bz']]; x0[:, SL['elL']] = .3; x0[:, SL['elR']] = .4; x0[:, SL['knL']] = x0[:, SL['knR']] = .35
    vg = jax.jit(jax.value_and_grad(loss)); fun = lambda x: tuple(np.asarray(v, float) for v in vg(x)); x = x0.ravel()
    if warm is not None and warm.shape == x0.shape: x = warm.ravel()
    for k in range(3 if warm is None else 1): r = minimize(fun, x, jac=True, method='L-BFGS-B', options=dict(maxiter=it, maxfun=it * 2, maxcor=40)); x = r.x; print(c, 'pass', k, round(float(r.fun), 1), r.nit, flush=True)
    L, o, head, butt = loss(jnp.array(x), True); print({k: round(float(v), 1) for k, v in L.items()}); return C, T, x.reshape(n, ND), o, np.array(head), np.array(butt)

# --- write: one quaternion per body segment per frame; joint positions follow from the skeleton
SEG = H['segments']
def quat(M):
    M = np.asarray(M); q = np.zeros(M.shape[:-2] + (4,)); 
    for i in np.ndindex(q.shape[:-1]):
        m = M[i]; t = np.trace(m); k = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0], [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], t]]) / 3; w, v = np.linalg.eigh(k); q[i] = v[:, -1]
    return q
def segments(P, o):
    P = jnp.asarray(P); Q = {}
    def part(v, a, k):  # the same rotation with only a share k of its twist about a
        a = jnp.asarray(a); q = np.asarray(quat(rv(v))); d = q[:, :3] @ np.asarray(a); ang = 2 * np.arctan2(d, q[:, 3]); ang = (ang + np.pi) % (2 * np.pi) - np.pi; return rv(v) @ ax(a, jnp.array(-ang * (1 - k)))
    for k in ('pelvis', 'spineL', 'spineM', 'chest', 'neck', 'head'): Q[k] = o[k][0]
    for i, s in enumerate('LR'):
        S = SIDE[i]; g = lambda k: P[:, SL[k + s]]; Q['clav' + s] = o['clav' + s][0]; Q['ua1' + s] = o['clav' + s][0] @ part(g('sh'), S['u'], .4); Q['ua2' + s] = o['ua' + s][0]; pr = g('pr')[:, 0]; Q['fa1' + s] = o['fa' + s][0] @ ax(S['f'], pr * .3); Q['fa2' + s] = o['fa' + s][0] @ ax(S['f'], pr * .8); Q['hand' + s] = o['hand' + s][0]
        t = unit(S['kn'] - S['hip']); Q['th1' + s] = o['pelvis'][0] @ part(g('hip'), t, .4); Q['th2' + s] = o['th' + s][0]; Q['shin' + s] = o['shin' + s][0]; Q['foot' + s] = o['foot' + s][0]; Q['toe' + s] = o['toe' + s][0]
    return np.stack([quat(Q[k]) for k in SEG], 1)
if __name__ == '__main__':
    OUT = sys.argv[2].rstrip('/') + '/'
    for c in [a for a in sys.argv[3:] if a != '--warm'] or list(CL):
        if c == 'pack': break
        C, T, P, o, head, butt = solve(c, 1500, np.load(OUT + c + '.npz')['P'] if '--warm' in sys.argv else None); q = segments(P, o)
        for i in range(1, len(q)): q[i] *= np.where((q[i] * q[i - 1]).sum(-1, keepdims=True) < 0, -1, 1)
        np.savez(OUT + c + '.npz', q=q, pel=np.array(o['pelvis'][1]), P=P, L=C['L'])
    if sys.argv[-1] == 'pack':
        out = {'counts': [NB, ND_, NT, NR], 'clips': {}}; blob = b''
        for c in CL:
            z = np.load(OUT + c + '.npz'); a = np.round(z['q'] * 32767).astype('<i2'); e = np.round(z['pel'] * 10000).astype('<i2'); out['clips'][c] = {'n': len(a), 'len': float(z['L']), 'q': len(blob), 'p': len(blob) + a.nbytes}; blob += a.tobytes() + e.tobytes()
        out['data'] = base64.b64encode(blob).decode(); json.dump(out, open(OUT + 'swing.json', 'w'), separators=(',', ':')); print('swing.json', len(out['data']))
