"""Sculpts the grill master (stylised, not a scan) from distance fields -> assets/chef.bin
Each part: positions int16, colours uint8, indices uint16/32. Units are scene units, origin on the floor."""
import json, sys
import numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates
import fast_simplification as fs
rng = np.random.default_rng(4)
A = lambda *v: np.array(v, float)
L = lambda v: np.sqrt((v * v).sum(-1))
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def su(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def ss(a, b, k): return -su(-a, b, k)
def ell(p, c, r): q = (p - A(*c)) / A(*r); q2 = (p - A(*c)) / A(*r) ** 2; k = L(q); return k * (k - 1) / np.maximum(L(q2), 1e-6)
def sph(p, c, r): return L(p - A(*c)) - r
def cap(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb; a = A(*a); b = A(*b); d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return L(p - a - t[..., None] * d) - (ra + (rb - ra) * t)
def chain(p, pts, r): return np.min([cap(p, pts[i], pts[i + 1], r[i], r[i + 1]) for i in range(len(pts) - 1)], 0)
_n = rng.random((64, 64, 64)); 
def noise(p, f):
    q = (p * np.asarray(f, float)).reshape(-1, 3).T % 64
    return map_coordinates(_n, q, order=1, mode='grid-wrap').reshape(p.shape[:-1]) * 2 - 1
C = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
mix = lambda a, b, t: a + (b - a) * np.asarray(t)[..., None]
parts = []
def bake(name, sdf, col, lo, hi, h, tris, pivot=(0, 0, 0), mat='cloth'):
    ax = [np.arange(l, u, h) for l, u in zip(lo, hi)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    d = np.concatenate([sdf(g) for g in np.array_split(G, 12, 0)], 0)
    v, f, _, _ = marching_cubes(d.astype('f4'), 0, spacing=(h,) * 3)
    v = v + A(*lo); f = f[:, ::-1]
    if len(f) > tris: v, f = fs.simplify(v.astype('f4'), f.astype('i4'), 1 - tris / len(f), agg=3)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    if (np.cross(b - a, c - a) * (a + b + c)).sum() / 6 < 0: f = f[:, ::-1]
    parts.append((name, mat, pivot, v - A(*pivot), np.clip(col(v), 0, 1), f)); print(name, len(v), len(f))

SKIN, SKIN2, DARK, GREY = C('#bd8763'), C('#a9664b'), C('#120d0b'), C('#6a645f')
# ---------------------------------------------------------------- head (own frame, face towards +z)
HC = A(0, 3.43, .08)
hx = lambda p: np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
def skin(p):
    q = hx(p)
    d = ell(p, (0, .12, -.04), (.35, .375, .405))
    d = su(d, ell(p, (0, -.13, .05), (.292, .34, .315)), .1)
    d = su(d, ell(q, (.19, -.25, .05), (.1, .125, .165)), .1)
    d = su(d, ell(p, (0, -.415, .235), (.12, .08, .085)), .09)
    d = su(d, ell(q, (.165, -.09, .26), (.1, .085, .085)), .08)
    d = su(d, chain(q, [(0, .115, .335), (.13, .135, .312), (.25, .09, .19)], [.042, .044, .038]), .07)
    d = ss(d, ell(q, (.135, .02, .43), (.095, .06, .085)), .06)
    d = su(d, chain(p, [(0, .09, .375), (0, -.03, .425), (0, -.115, .462)], [.03, .036, .05]), .045)
    d = su(d, ell(q, (.05, -.135, .415), (.036, .032, .045)), .03)
    d = ss(d, ell(q, (.026, -.172, .435), (.016, .012, .022)), .012)
    d = su(d, ell(p, (0, -.255, .335), (.115, .07, .045)), .07)                    # muzzle
    t = np.linspace(0, .135, 6); crv = lambda dy, dz, bow=0: [(x, -.265 + dy + 2.7 * x * x - bow * np.exp(-(x / .02) ** 2), .392 + dz - 2.6 * x * x) for x in t]
    d = su(d, chain(q, crv(.011, -.004, .004), [.011, .012, .011, .009, .006, .003]), .014)
    d = su(d, chain(q, crv(-.014, -.006), [.016, .016, .014, .011, .007, .003]), .014)
    d = ss(d, chain(q, crv(-.001, .008), [.006] * 5 + [.008]), .008)
    d = ss(d, chain(q, [(.085, -.13, .4), (.15, -.2, .365), (.175, -.26, .33)], [.006, .012, .006]), .035)
    e = ell(q, (.362, .0, -.035), (.036, .105, .07)); e = ss(e, ell(q, (.395, .01, -.02), (.028, .072, .042)), .015)
    d = su(d, e, .03)
    # lids
    ey = A(.135, .022, .287); r = L(q - ey)
    op = .027 * (1 - ((q[..., 0] - ey[0]) / .098) ** 2) ; y = q[..., 1] - ey[1]
    lid = np.maximum(r - .108, -np.maximum(np.maximum(np.abs(y + .006) - op, .2 - (q[..., 2])), r - .2))
    d = su(d, lid, .012)
    d = np.maximum(d, -np.maximum(np.abs(y + .006) - op, np.maximum(r - .118, .2 - q[..., 2])))
    neck = cap(p, (0, -.3, -.06), (0, -.78, -.12), .205, .235)
    return su(d, neck, .07)
def flow(p): return noise(p, (52, 9, 20)) * .6 + noise(p, (90, 14, 34)) * .4
def hairline(p):
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    side = np.interp(z, [-.45, -.25, -.1, -.03, .06, .13, .2, .45], [-.33, -.24, -.1, -.16, -.13, .12, .24, .3])
    front = .315 + .035 * S(.08, .2, x) - .02 * S(.05, 0, x)
    return y - (side + (front - side) * S(.1, .24, z)) - .006 * noise(p, 45)
def hair(p):
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    top = S(.2, .44, y); q = np.exp(-((z - .16) / .2) ** 2) * S(.3, .08, x) * S(.28, .42, y)
    d = ell(p, (0, .125, -.045), (.352, .378, .408)) - (.004 + .045 * top + .085 * q) - (.003 + .036 * top) * flow(p - np.stack([0 * x, 0 * x, y * .5], -1))
    return ss(d, hairline(p), .02)
def brows(p, ds):
    q = hx(p); pts = [(.055, .142), (.1, .153), (.17, .152), (.238, .122)]
    c = np.min([cap(np.stack([q[..., 0], q[..., 1], 0 * q[..., 0]], -1), (*pts[i], 0), (*pts[i + 1], 0), .0135 - .002 * i, .0115 - .002 * i) for i in range(3)], 0)
    return np.maximum(-su(-c, -(ds - .009), .012), .15 - p[..., 2])
def head(p):
    ds = skin(p); return np.minimum(np.minimum(su(ds, hair(p), .008), 9), brows(p, ds))
def headcol(v):
    q = hx(v); x, y, z = q.T; n = noise(v, 22) * .5 + noise(v, 60) * .5
    c = mix(SKIN, SKIN2, .16 + .1 * n)
    blush = np.exp(-(((x - .18) / .09) ** 2 + ((y + .1) / .08) ** 2)) * (z > .1) * .45 + np.exp(-((x / .07) ** 2 + ((y + .13) / .05) ** 2)) * (z > .38) * .4 + S(.34, .37, x) * .35
    c = mix(c, C('#b0563c'), blush); c = mix(c, C('#8d5038'), np.exp(-(((x - .135) / .1) ** 2 + ((y - .02) / .05) ** 2)) * (z > .2) * .35)
    # short beard
    cheek = np.interp(z, [-.05, .05, .15, .25, .33, .42], [.04, -.06, -.17, -.225, -.205, -.19])
    m = S(.035, -.05, y - cheek) * S(-.13, -.02, z) * S(-.53, -.44, y) * S(.345, .32, x)
    lipd = np.abs(y + .268 - 2.7 * x * x); lips = S(.03, .02, lipd) * S(.145, .12, x) * (z > .3)
    m = m * (1 - S(.05, .02, np.hypot(x, (y + .34) * .8)) * .0) * (1 - lips)
    c = mix(c, mix(DARK, GREY, np.clip(.12 + .4 * np.exp(-((y + .42) / .07) ** 2) + .2 * n, 0, 1)), np.clip(m * (.6 + .3 * n), 0, .8))
    c = mix(c, C('#9a5044'), lips * .55); c = mix(c, C('#4a1f1a'), S(.008, .002, lipd) * S(.14, .12, x) * (z > .3) * .8)
    ds = skin(v); hh = hair(v)
    top = S(.1, .27, y + .25 * (z - .0))
    hc = mix(mix(GREY, DARK, np.clip(.22 + .4 * n, 0, 1)), C('#0f0b0a'), top); hc = hc * (1 + .5 * flow(v))[:, None]
    c = mix(c, hc, S(.004, -.001, hh - .003) * S(-.012, .006, hairline(v)))
    c = mix(c, C('#1b1310'), brows(v, ds) < .004)
    return c
bake('head', head, headcol, (-.46, -.62, -.52), (.46, .66, .56), .0072, 46000, mat='skin')
parts[-1] = (*parts[-1][:2], tuple(HC), *parts[-1][3:])

# ---------------------------------------------------------------- torso, apron, legs
BLACK, WINE, SAF, DENIM = C('#191a1e'), C('#651327'), C('#e2a02c'), C('#20242e')
def folds(p): return .016 * noise(p, (5, 13, 5)) * S(2.5, 1.9, p[..., 1]) + .009 * noise(p, (9, 9, 9))
def shirt(p):
    q = hx(p)
    d = ell(p, (0, 2.42, -.02), (.62, .48, .345)); d = su(d, ell(p, (0, 1.86, .01), (.485, .6, .325)), .22)
    d = su(d, ell(q, (.24, 2.47, .2), (.26, .2, .14)), .1); d = su(d, chain(q, [(.0, 2.84, -.07), (.36, 2.79, -.03), (.62, 2.66, 0)], [.19, .165, .19]), .14)
    d = su(d, sph(q, (.67, 2.665, 0), .238), .06)
    d = np.maximum(d - folds(p), 1.36 - p[..., 1])
    collar = np.abs(np.hypot(np.hypot(p[..., 0], p[..., 2] + .035) - .268, (p[..., 1] - 2.905 + .16 * (p[..., 2] - .0)) * 1)) - .026
    d = ss(d, cap(p, (0, 3.07, -.06), (0, 3.4, -.02), .262), .02)
    return su(d, collar, .015)
def legs(p):
    q = hx(p); d = ell(p, (0, 1.36, 0), (.475, .3, .32)); d = su(d, cap(q, (.235, 1.25, 0), (.26, .16, -.02), .235, .165), .08)
    return d - .01 * noise(p, (6, 14, 6))
def shoes(p): q = hx(p); return np.maximum(su(ell(q, (.27, .1, .1), (.15, .12, .27)), ell(q, (.265, .16, -.06), (.14, .13, .15)), .06), .012 - p[..., 1])
def apron(p):
    b = np.minimum(shirt(p), su(legs(p), ell(p, (0, 1.2, .06), (.5, .75, .33)), .1))
    x, y = np.abs(p[..., 0]), p[..., 1]
    w = np.interp(y, [.68, 1.9, 2.02, 2.12, 2.5, 2.62], [.5, .46, .43, .33, .25, .25])
    reg = np.maximum(np.maximum(x - w, np.maximum(y - 1.95, .7 - y)), .02 - p[..., 2])
    body = -su(-(np.abs(b - .022) - .017 - .3 * 0), -reg, .012)
    pocket = -su(-(np.abs(b - .045) - .014), -np.maximum(x - .27, np.abs(y - 1.62) - .15), .012)
    strap = np.maximum(np.abs(shirt(p) - .02) - .013, np.abs(x - (.235 - .06 * S(2.5, 2.9, y))) - .036); strap = np.maximum(strap, np.maximum(2.48 - y, -.16 - p[..., 2]))
    tie = np.maximum(np.abs(shirt(p) - .02) - .013, np.abs(y - 1.98) - .035)
    tie = np.maximum(np.abs(shirt(p) - .024) - .017, np.abs(y - 1.94) - .05)
    return np.minimum(np.minimum(body, pocket), tie), reg, pocket
def torso(p): return np.minimum(np.minimum(shirt(p), legs(p)), shoes(p))
def torsocol(v):
    c = np.array([BLACK, DENIM, C('#2a2320')])[np.stack([shirt(v), legs(v), shoes(v)], -1).argmin(-1)]
    y = (v[:, 1] - 2.42) / .15; x = (v[:, 0] - .27 + .07 * np.clip(y, 0, 2) ** 1.6) / .1                # gold boteh on the chest
    w = np.sqrt(np.clip(1 - np.clip(-y, 0, 1) ** 2, 0, 1)) * np.where(y > 0, np.clip(1 - y / 1.4, 0, 1) ** .8, 1); e = np.abs(x) - w
    g = (y > -1) & (y < 1.4) & (v[:, 2] > .05) & (((e < 0) & (e > -.26)) | (np.hypot(x, y + .25) < .32))
    return np.where(g[:, None], C('#d9a441'), c)
bake('body', torso, torsocol, (-.98, 0, -.52), (.98, 3.02, .62), .0125, 44000, mat='cloth')
bake('apron', lambda p: apron(p)[0], lambda v: WINE * np.where((apron(v)[2] < .004), .85, 1)[:, None], (-.66, .62, -.42), (.66, 2.1, .62), .0105, 16000, mat='cloth')

# ---------------------------------------------------------------- arms
def basis(z, up):
    z = z / L(z); x = np.cross(up, z); x /= L(x); return np.stack([x, np.cross(z, x), z], 1)
def arm(name, sh, hand, axis, up, pole, watch):
    sh, hand, axis = A(*sh), A(*hand), A(*axis); R = basis(axis, A(*up))          # grip rod runs along local z
    wrist = hand + R @ A(0, .19, -.05)
    l1, l2 = .84, .78; d = wrist - sh; D = min(L(d), l1 + l2 - .01); u = d / L(d)
    a = (l1 ** 2 - l2 ** 2 + D * D) / (2 * D); pl = A(*pole); pl = pl - (pl @ u) * u; pl /= L(pl); el = sh + u * a + pl * np.sqrt(l1 ** 2 - a * a)
    f = (wrist - el) / L(wrist - el); g = (el - sh) / L(el - sh)
    def flesh(p):
        d = cap(p, sh, el, .205, .155); d = su(d, sph(p, tuple(sh + g * .42 + A(0, .02, .04)), .17), .12)
        d = su(d, chain(p, [tuple(el), tuple(el + f * .25), tuple(wrist)], [.15, .168, .1]), .06)
        h = (p - hand) @ R
        d = su(d, cap(h, (0, .2, -.05), (0, .13, 0), .09, .085), .05)
        k = np.maximum(np.maximum(np.abs(h[..., 0]) - .075, np.abs(h[..., 2]) - .125), np.abs(h[..., 1] - .085) - .04) - .035
        d = su(d, k, .05)
        for j, zc in enumerate((-.12, -.04, .04, .115)):                              # fingers curl round the rod
            th = np.linspace(.35, -3.3, 8); rr = .098 - .004 * abs(j - 1.3)
            pts = [(rr * np.cos(t) * 1.0, rr * np.sin(t), zc) for t in th]
            d = su(d, chain(h, pts, [.043, .045, .043, .043, .041, .04, .038, .034]), .012)
        d = su(d, chain(h, [(-.07, .1, .06), (-.125, .05, .15), (-.085, -.03, .19), (-.02, -.075, .185)], [.055, .05, .044, .036]), .025)
        return d
    def sleeve(p):
        t = (p - sh) @ g
        d = su(cap(p, sh - g * .02, sh + g * .5, .246, .24), sph(p, tuple(sh + A(0, .0, 0)), .245), .08) - .012 * noise(p, (8, 8, 8)) - .008 * noise(p, (4, 16, 4))
        hem = .012 * S(.4, .42, t)
        return np.maximum(np.maximum(d - hem, t - .47), -np.maximum(cap(p, sh + g * .3, sh + g, .222, .212), .3 - t))
    wc = wrist - f * .12
    def strap(p):
        t = (p - wc) @ f; r = L(p - wc - t[..., None] * f) - .02; dial = wc + (R @ A(1, 0, 0)) * -.0 + np.cross(f, A(1, 0, 0)) / L(np.cross(f, A(1, 0, 0))) * -.1
        n = (dial - wc) / L(dial - wc); q = p - wc; ax = q @ n; rr = L(q - ax[..., None] * n)
        return np.minimum(np.maximum(np.abs(r - .108) - .016, np.abs(t) - .045) , np.maximum(np.abs(ax - .142) - .026, rr - .085) - .008), ax, rr
    def f_(p):
        d = flesh(p); return np.minimum(d, strap(p)[0]) if watch else d
    def col(v):
        n = noise(v, 20); c = mix(SKIN, SKIN2, .16 + .12 * n); h = (v - hand) @ R
        c = mix(c, C('#b06045'), np.exp(-(L(h) / .16) ** 2) * .35)
        hairy = S(.1, .5, (v - el) @ f) * S(.75, .5, (v - el) @ f); c = mix(c, C('#4a3024'), hairy * (.16 + .16 * noise(v, (60, 60, 60))))
        if watch:
            s, ax, rr = strap(v); w = s < flesh(v); c = np.where(w[:, None], C('#1d3f93'), c)
            c = np.where((w & (ax > .162) & (rr < .062))[:, None], C('#c7d3dc'), c)
        return c
    pts = np.stack([sh, el, wrist, hand]); bake(name, f_, col, pts.min(0) - .32, pts.max(0) + .32, .0125, 14000, tuple(sh), 'skin')
    bake(name + '_s', sleeve, lambda v: np.tile(BLACK, (len(v), 1)), np.minimum(sh, el) - .34, np.maximum(sh, el) + .34, .0125, 7000, tuple(sh), 'cloth')
arm('armL', (.7, 2.68, 0), (.83, 1.42, .3), (0, 0, 1), (0, 1, -.35), (.55, -.3, -.75), False)
arm('armR', (-.7, 2.68, 0), (-.78, 1.98, .82), (.12, -.42, .9), (-.15, .9, .1), (-.75, -.6, -.6), True)

out = bytearray(); meta = []
for name, mat, piv, v, c, f in parts:
    sc = float(np.abs(v).max()); big = len(v) > 65535
    def put(a):
        global out
        while len(out) % 4: out += b'\0'
        o = len(out); out += a.tobytes(); return o
    meta.append(dict(name=name, mat=mat, pivot=[round(float(x), 4) for x in piv], scale=sc / 32767, n=len(v), m=int(f.size), big=big,
        p=put((v / sc * 32767).round().astype('<i2')), c=put((c * 255).round().astype('u1')), i=put(f.astype('<u4' if big else '<u2'))))
j = json.dumps(meta).encode(); j += b' ' * (-(len(j) + 4) % 4)
open(sys.argv[1], 'wb').write(np.uint32(len(j)).tobytes() + j + bytes(out)); print('bytes', len(out))
