# Build realistic, rigged, animated people (GLB) from CC0 MakeHuman data (ara3d-data npm package, data only)
# and Mixamo walk/idle clips (from three.js examples' Soldier.glb), retargeted offline.
# usage: python3 -I build.py <ara3d-assets-dir> <Soldier.glb> <out.glb>
import sys, os, io, json, struct, gzip
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mhp, glb

A, MDIR, OUT = sys.argv[1:4]
CLIPS = {'walk': (f'{MDIR}/Soldier.glb', 'Walk', None), 'idle': (f'{MDIR}/Xbot.glb', 'idle', None)}
CAT = json.load(open(f'{A}/catalog.json'))
BASE = mhp.load(f'{A}/base.pack')
META = BASE[0]['meta']
P0 = mhp.get(BASE, 'positions').reshape(-1, 3).astype(np.float64)
NV = P0.shape[0]
FV4 = mhp.get(BASE, 'faceVerts').reshape(-1, 4).astype(np.int64)
TG = mhp.load(f'{A}/targets.pack')
TMETA = TG[0]['meta']['targets']
T_idx = mhp.get(TG, 'idx')
def _i16(lo, hi): return (mhp.get(TG, lo).astype(np.uint16) | (mhp.get(TG, hi).astype(np.uint16) << 8)).view(np.int16)
T_d = np.stack([_i16('xlo', 'xhi'), _i16('ylo', 'yhi'), _i16('zlo', 'zhi')], 1)

def target(name):
    s, n, sc = TMETA[name]
    return T_idx[s:s + n].astype(np.int64), T_d[s:s + n].astype(np.float64) * sc

BONES = META['bones']
BNAME = [b['name'] for b in BONES]
BIDX = {n: i for i, n in enumerate(BNAME)}
wOff = mhp.get(BASE, 'wOff'); wBone = mhp.get(BASE, 'wBone'); wVal = mhp.get(BASE, 'wVal')
# dense base weights (NV x nb) is big: 19158*163 floats = 25MB, fine
WB = np.zeros((NV, len(BONES)), np.float32)
for v in range(NV):
    a, b = wOff[v], wOff[v + 1]
    WB[v, wBone[a:b]] += wVal[a:b]

def item(kind, id_):
    for o in CAT[kind]:
        if o['id'] == id_: return o
    raise KeyError(kind + ':' + id_)

def proxy_file(kind, id_):
    return f"{A}/proxies/{kind}_{id_}.pack" if kind != 'eyes' else f'{A}/proxies/eyes_{id_}.pack'

# ---------------------------------------------------------------- quaternions (x,y,z,w)
def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def qinv(q): r = q.copy(); r[..., :3] *= -1; return r
def qrot(q, v):
    qv = np.concatenate([v, np.zeros(v.shape[:-1] + (1,))], -1)
    return qmul(qmul(q, qv), qinv(q))[..., :3]
def qbetween(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    c = np.cross(a, b); d = np.dot(a, b)
    if d < -0.9999: return np.array([0, 0, 1.0, 0])
    q = np.array([c[0], c[1], c[2], 1 + d]); return q / np.linalg.norm(q)
QI = np.array([0, 0, 0, 1.0])

# ---------------------------------------------------------------- source animation (Mixamo)
QY = np.array([0, 1.0, 0, 0])  # 180 deg about y
class Source:
    def __init__(self, fn):
        self.J, self.acc = glb.read(fn)
        self.N = self.J['nodes']
        self.name = [n.get('name', '').replace('mixamorig:', '') for n in self.N]
        self.parent = {}
        for i, n in enumerate(self.N):
            for c in n.get('children', []): self.parent[c] = i
        r = self.world({})
        self.flip = r['LeftUpLeg'][0][0] < r['RightUpLeg'][0][0]  # source left at -x => faces -z
        self.rest = self.fix(r)
        self.map = make_map(self.rest)
    def local(self, i):
        n = self.N[i]
        return (np.array(n.get('translation', [0, 0, 0]), float), np.array(n.get('rotation', [0, 0, 0, 1]), float), float(np.array(n.get('scale', [1, 1, 1]))[0]))
    def world(self, over):
        W = {}
        def get(i):
            if i in W: return W[i]
            t, r, s = self.local(i)
            if i in over: t, r = over[i]
            if i in self.parent:
                pp, pq, ps = get(self.parent[i])
                res = (pp + qrot(pq, t * ps), qmul(pq, r), ps * s)
            else:
                res = (t * 1.0, r, s)
            W[i] = res; return res
        for i in range(len(self.N)): get(i)
        return {self.name[i]: W[i] for i in range(len(self.N))}
    def fix(self, W):
        if not self.flip: return W
        return {k: (qrot(QY, p), qmul(QY, q), s) for k, (p, q, s) in W.items()}
    def clip(self, name, frame=None):
        an = [a for a in self.J['animations'] if a['name'] == name][0]
        ch = {}; times = None
        for c in an['channels']:
            s = an['samplers'][c['sampler']]
            t = self.acc(s['input']); v = self.acc(s['output'])
            if c['target']['path'] in ('translation', 'rotation'):
                ch[(c['target']['node'], c['target']['path'])] = (t, v)
                if times is None or len(t) > len(times): times = t
        if frame is not None: times = times[frame:frame + 1]
        frames = []
        for ft in times:
            over = {}
            for (node, path), (t, v) in ch.items():
                k = int(np.clip(np.searchsorted(t, ft), 0, len(t) - 1))
                cur = over.get(node, list(self.local(node)[:2]))
                cur[0 if path == 'translation' else 1] = np.array(v[k], float)
                over[node] = cur
            frames.append(self.fix(self.world({k: tuple(v) for k, v in over.items()})))
        return np.array(times, float), frames

def make_map(REST):
    # target bone -> (source joint, target-dir end bone (tail), source child for direction, align)
    MAP = {'root': ('Hips', None, None, False), 'spine05': ('Spine', None, None, False), 'spine03': ('Spine1', None, None, False),
           'spine01': ('Spine2', None, None, False), 'neck01': ('Neck', None, None, False), 'head': ('Head', None, None, False)}
    for side, S in (('L', 'Left'), ('R', 'Right')):
        MAP.update({
            f'clavicle.{side}': (f'{S}Shoulder', f'clavicle.{side}', f'{S}Arm', True),
            f'upperarm01.{side}': (f'{S}Arm', f'upperarm02.{side}', f'{S}ForeArm', True),
            f'lowerarm01.{side}': (f'{S}ForeArm', f'lowerarm02.{side}', f'{S}Hand', True),
            f'wrist.{side}': (f'{S}Hand', None, f'{S}HandMiddle1', 'wrist'),
            f'upperleg01.{side}': (f'{S}UpLeg', f'upperleg02.{side}', f'{S}Leg', True),
            f'lowerleg01.{side}': (f'{S}Leg', f'lowerleg02.{side}', f'{S}Foot', True),
            f'foot.{side}': (f'{S}Foot', f'foot.{side}', f'{S}ToeBase', True),
        })
        for k in range(1, 6): MAP[f'toe{k}-1.{side}'] = (f'{S}ToeBase', None, None, 'parent')
        fing = {1: 'Thumb', 2: 'Index', 3: 'Middle', 4: 'Ring', 5: 'Pinky'}
        for k, fn in fing.items():
            for seg in (1, 2, 3):
                src = f'{S}Hand{fn}{seg}' if k != 1 else f'{S}HandThumb{seg}'
                if src in REST: MAP[f'finger{k}-{seg}.{side}'] = (src, None, None, 'parent')
    return MAP

SOURCES = {}
def source(fn):
    if fn not in SOURCES: SOURCES[fn] = Source(fn)
    return SOURCES[fn]

# ---------------------------------------------------------------- build one character
def build_character(spec):
    P = P0.copy()
    g, age = spec['gender'], spec.get('age', 0.0)  # age 0 young .. 1 old
    races = spec.get('race', {'caucasian': 1.0})
    for r, rw in races.items():
        for a, aw in (('young', 1 - age), ('old', age)):
            if rw * aw <= 0: continue
            i, d = target(f'macrodetails/{r}-{g}-{a}'); P[i] += d * rw * aw
    wt = spec.get('weight', 'averageweight'); mu = spec.get('muscle', 'averagemuscle')
    for a, aw in (('young', 1 - age), ('old', age)):
        if aw <= 0: continue
        i, d = target(f'macrodetails/universal-{g}-{a}-{mu}-{wt}'); P[i] += d * aw
    for tname, tw in spec.get('targets', {}).items():
        i, d = target(tname); P[i] += d * tw

    # a few target entries carry corrupt deltas (e.g. base vertex 1 near the right eye is thrown
    # several cm off, making a sliver down the face). Replace outliers with the neighbours' mean delta.
    D = P - P0
    good = np.ones(NV)
    for _ in range(4):
        Dn = np.zeros_like(D); cnt = np.zeros(NV)
        for i in range(4):
            for j in (1, 3):
                nb = FV4[:, (i + j) % 4]
                np.add.at(Dn, FV4[:, i], D[nb] * good[nb, None]); np.add.at(cnt, FV4[:, i], good[nb])
        Dn /= np.maximum(cnt, 1)[:, None]
        bad = np.linalg.norm(D - Dn, axis=1) > 0.08
        if not bad.any(): break
        D = np.where(bad[:, None], Dn, D); good = np.where(bad, 0.0, good)
    P = P0 + D

    joints = {k: P[np.array(v)].mean(0) for k, v in META['joints'].items()}
    head = {b['name']: joints[b['head']] for b in BONES}
    tail = {b['name']: joints[b['tail']] for b in BONES}

    prims = []  # (name, positions(N,3), uvs(N,2), weights(N,nb), faces list of tuples(v...), faceuv, uvarr, material)
    deleted = set()
    def proxy(kind, id_, mat):
        pk = mhp.load(proxy_file(kind, id_))
        m = pk[0]['meta']
        refs = mhp.get(pk, 'refs').reshape(-1, 3).astype(np.int64)
        w = mhp.get(pk, 'weights').reshape(-1, 3).astype(np.float64)
        off = mhp.get(pk, 'offsets').reshape(-1, 3).astype(np.float64)
        sc = np.ones(3)
        for ax, s in enumerate(m.get('scale') or []):
            if s: sc[ax] = abs(P[s[0], ax] - P[s[1], ax]) / s[2]
        V = (P[refs] * w[..., None]).sum(1) + off * sc
        Wt = (WB[refs] * w[..., None].astype(np.float32)).sum(1)
        fs = mhp.get(pk, 'faceSizes'); fv = mhp.get(pk, 'faceVerts'); fu = mhp.get(pk, 'faceUVs')
        uv = mhp.get(pk, 'uvs').reshape(-1, 2)
        faces, fuvs, o = [], [], 0
        for s in fs:
            s = int(s); faces.append(tuple(fv[o:o + s])); fuvs.append(tuple(fu[o:o + s])); o += s
        dv = mhp.get(pk, 'deleteVerts')
        deleted.update(dv.tolist())
        prims.append((kind, V, Wt, faces, fuvs, uv, mat))

    def matdef(o, kind):
        md = dict(o['material']) if 'material' in o else {}
        return md
    out = item('outfits', spec['outfit'])
    proxy('outfit', spec['outfit'], dict(out['material'], tint=spec.get('outfitTint')))
    if spec.get('shoes'):
        sh = item('shoes', spec['shoes']); proxy('shoes', spec['shoes'], sh['material'])
    if spec.get('hat'):
        h = item('hats', spec['hat']); proxy('hat', spec['hat'], dict(h['material'], tint=spec.get('hatTint')))
    if spec.get('hair'):
        h = item('hair', spec['hair']); proxy('hair', spec['hair'], dict(h['material'], tint=spec.get('hairTint')))
    eb = item('eyebrows', spec.get('eyebrows', 'eyebrow001')); proxy('eyebrows', eb['id'], eb['material'])
    el = item('eyelashes', spec.get('eyelashes', 'eyelashes01')); proxy('eyelashes', el['id'], el['material'])
    ey = item('eyes', spec.get('eyes', 'brown')); proxy('eyes', 'low-poly', dict(ey['material'], roughness=0.15))

    # body (base mesh) minus hidden verts
    fv = mhp.get(BASE, 'faceVerts').reshape(-1, 4); fu = mhp.get(BASE, 'faceUVs').reshape(-1, 4)
    uv = mhp.get(BASE, 'uvs').reshape(-1, 2)
    dl = np.zeros(NV, bool); dl[list(deleted)] = True
    keep = ~dl[fv].any(1)
    skin = item('skins', spec['skin'])
    bfaces = [tuple(f) for f in fv[keep]]; bfuv = [tuple(f) for f in fu[keep]]
    prims.insert(0, ('body', P, WB, bfaces, bfuv, uv, dict(skin['material'], roughness=0.62, skinTint=spec.get('skinTint'))))
    return prims, head, tail

# ---------------------------------------------------------------- per character: retarget clips
def retarget(head, tail, src_fn, clipname, scale_to_m, floor_y, frame=None):
    SRC = source(src_fn); MAP = SRC.map; S_REST = SRC.rest
    times, frames = SRC.clip(clipname, frame)
    # world rest of target is identity for all bones
    Aal = {}
    for b, (src, endb, schild, al) in MAP.items():
        if al is True:
            tdir = (tail[endb] if endb else tail[b]) - head[b]
            sdir = S_REST[schild][0] - S_REST[src][0]
            Aal[b] = qbetween(tdir, sdir)
        elif al == 'wrist':
            tdir = head[f'finger3-1.{b[-1]}'] - head[b]
            sdir = S_REST[schild][0] - S_REST[src][0]
            Aal[b] = qbetween(tdir, sdir)
    for b, (src, endb, schild, al) in MAP.items():
        if al == 'parent':
            # inherit alignment from closest aligned ancestor
            p = BONES[BIDX[b]]['parent']
            while p not in Aal and p is not None: p = BONES[BIDX[p]]['parent']
            Aal[b] = Aal.get(p, QI)
        elif al is False: Aal[b] = QI
    order = []
    seen = set()
    def visit(n):
        if n in seen: return
        p = BONES[BIDX[n]]['parent']
        if p: visit(p)
        seen.add(n); order.append(n)
    for n in BNAME: visit(n)
    hip_h_src = S_REST['Hips'][0][1] - min(S_REST['LeftToeBase'][0][1], S_REST['RightToeBase'][0][1])
    hip_h_tgt = (head['upperleg01.L'][1] - floor_y)
    ratio = hip_h_tgt / hip_h_src * 1.0
    rots = {n: [] for n in BNAME}; rootT = []
    for F in frames:
        Qw = {}
        for n in order:
            p = BONES[BIDX[n]]['parent']
            if n in MAP:
                src = MAP[n][0]
                D = qmul(F[src][1], qinv(S_REST[src][1]))
                Qw[n] = qmul(D, Aal[n])
            else:
                Qw[n] = Qw[p] if p else QI
            ql = Qw[n] if not p else qmul(qinv(Qw[p]), Qw[n])
            rots[n].append(ql / np.linalg.norm(ql))
        dp = (F['Hips'][0] - S_REST['Hips'][0]) * ratio
        rootT.append(dp)
    rootT = np.array(rootT)
    # in-place: remove linear drift in x/z so the loop closes
    n = len(rootT)
    for ax in (0, 2):
        rootT[:, ax] -= np.linspace(rootT[0, ax], rootT[-1, ax], n) - rootT[0, ax]
        rootT[:, ax] -= rootT[:, ax].mean() * 0.0
    # sign continuity for quats
    for k in rots:
        arr = np.array(rots[k])
        for i in range(1, len(arr)):
            if np.dot(arr[i], arr[i - 1]) < 0: arr[i] = -arr[i]
        rots[k] = arr
    # foot speed estimate (m/s) for in-place walk: how fast the planted foot slides back
    fz = np.array([F['LeftFoot'][0][2] for F in frames]) * ratio
    dur = float(times[-1] - times[0])
    return times - times[0], rots, rootT, dur, fz

# ---------------------------------------------------------------- GLB writer
class GLB:
    def __init__(self):
        self.j = {'asset': {'version': '2.0', 'generator': 'vp-walkthrough mh build.py'}, 'scene': 0, 'scenes': [{'nodes': []}],
                  'nodes': [], 'meshes': [], 'skins': [], 'accessors': [], 'bufferViews': [], 'materials': [], 'textures': [],
                  'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'animations': [],
                  'buffers': [{'byteLength': 0}], 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
        self.bin = bytearray(); self.imgcache = {}
    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        o = len(self.bin); self.bin += data
        bv = {'buffer': 0, 'byteOffset': o, 'byteLength': len(data)}
        if target: bv['target'] = target
        self.j['bufferViews'].append(bv); return len(self.j['bufferViews']) - 1
    def acc(self, arr, ctype, typ, target=None, normalized=False, minmax=False, stride_pad=None):
        arr = np.ascontiguousarray(arr)
        if stride_pad:  # pad each element to 4-byte alignment (e.g. int16 vec3 -> 8 bytes)
            n, c = arr.shape
            pad = np.zeros((n, stride_pad), arr.dtype); pad[:, :c] = arr
            bvi = self.view(pad.tobytes(), target); self.j['bufferViews'][bvi]['byteStride'] = stride_pad * arr.dtype.itemsize
        else:
            bvi = self.view(arr.tobytes(), target)
        a = {'bufferView': bvi, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
        if normalized: a['normalized'] = True
        if minmax:
            a['min'] = np.asarray(arr.min(0) if arr.ndim > 1 else [arr.min()]).astype(float).tolist()
            a['max'] = np.asarray(arr.max(0) if arr.ndim > 1 else [arr.max()]).astype(float).tolist()
        self.j['accessors'].append(a); return len(self.j['accessors']) - 1
    def image(self, path, size, fmt):
        key = (path, size, fmt)
        if key in self.imgcache: return self.imgcache[key]
        im = Image.open(path)
        if im.mode == 'P': im = im.convert('RGBA')
        if im.size[0] > size: im = im.resize((size, size), Image.LANCZOS)
        b = io.BytesIO()
        if fmt == 'png':
            im.save(b, 'PNG', optimize=True); mime = 'image/png'
        else:
            im.convert('RGB').save(b, 'JPEG', quality=84, optimize=True); mime = 'image/jpeg'
        bv = self.view(b.getvalue())
        self.j['images'].append({'bufferView': bv, 'mimeType': mime})
        self.j['textures'].append({'sampler': 0, 'source': len(self.j['images']) - 1})
        self.imgcache[key] = len(self.j['textures']) - 1
        return self.imgcache[key]
    def write(self, fn):
        while len(self.bin) % 4: self.bin.append(0)
        self.j['buffers'][0]['byteLength'] = len(self.bin)
        js = json.dumps(self.j, separators=(',', ':')).encode()
        while len(js) % 4: js += b' '
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        with open(fn, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, total))
            f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942)); f.write(self.bin)

def tex_path(name):
    for d in ('web/textures', 'textures'):
        p = f'{A}/{d}/{name}'
        if os.path.exists(p): return p
    return None

def add_material(G, m, kind, texsize):
    md = {'name': kind, 'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': float(m.get('roughness', 0.8))}}
    col = m.get('color', '#ffffff').lstrip('#'); c = [int(col[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x ** 2.2 for x in c]
    tint = m.get('tint') or m.get('skinTint')
    if tint: c = [a * b for a, b in zip(c, tint)]
    md['pbrMetallicRoughness']['baseColorFactor'] = c + [1.0]
    if m.get('diffuse'):
        p = tex_path(m['diffuse'])
        if p:
            alpha = m.get('alpha') == 'mask'
            md['pbrMetallicRoughness']['baseColorTexture'] = {'index': G.image(p, texsize.get(kind, 512), 'png' if alpha else 'jpg')}
            if alpha: md['alphaMode'] = 'MASK'; md['alphaCutoff'] = 0.45
    if m.get('normal') and kind in ('outfit',):
        p = tex_path(m['normal'])
        if p: md['normalTexture'] = {'index': G.image(p, 256, 'jpg'), 'scale': 1.0}
    if m.get('doubleSided') or kind in ('hair', 'eyebrows', 'eyelashes'): md['doubleSided'] = True
    G.j['materials'].append(md); return len(G.j['materials']) - 1

def mesh_prim(G, kind, V, Wt, faces, fuvs, uv, nb, to_m, yoff):
    # normals on unsplit verts
    used = sorted({v for f in faces for v in f})
    N = np.zeros_like(V)
    for f in faces:
        f2 = list(dict.fromkeys(f))
        if len(f2) < 3: continue
        a, b, c = V[f2[0]], V[f2[1]], V[f2[2]]
        n = np.cross(b - a, c - a)
        if len(f2) == 4: n += np.cross(c - a, V[f2[3]] - a)
        for v in f2: N[v] += n
    # split by (v, uv)
    key = {}; pos = []; nrm = []; tc = []; wts = []; idx = []
    def vid(v, u):
        k = (v, u)
        if k not in key:
            key[k] = len(pos); pos.append(V[v]); nrm.append(N[v]); tc.append(uv[u]); wts.append(v)
        return key[k]
    for f, fu in zip(faces, fuvs):
        ids = [vid(v, u) for v, u in zip(f, fu)]
        ids = list(dict.fromkeys(ids))
        if len(ids) < 3: continue
        for k in range(1, len(ids) - 1): idx += [ids[0], ids[k], ids[k + 1]]
    pos = np.array(pos) * to_m; pos[:, 1] += yoff
    nrm = np.array(nrm); nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
    tc = np.array(tc); tc[:, 1] = 1 - tc[:, 1]
    W = Wt[np.array(wts)]
    top = np.argsort(-W, axis=1)[:, :4]
    tw = np.take_along_axis(W, top, 1); tw = np.maximum(tw, 0); s = tw.sum(1, keepdims=True); s[s == 0] = 1; tw /= s
    # quantize: positions float32 (small), normals int8, uv uint16, weights uint8, joints uint8
    wq = np.round(tw * 255).astype(np.int32)
    wq[:, 0] += 255 - wq.sum(1)
    attrs = {
        'POSITION': G.acc(pos.astype(np.float32), 5126, 'VEC3', 34962, minmax=True),
        'NORMAL': G.acc(np.round(nrm * 127).astype(np.int8), 5120, 'VEC3', 34962, normalized=True, stride_pad=4),
        'TEXCOORD_0': G.acc(np.round(np.clip(tc, 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', 34962, normalized=True),
        'JOINTS_0': G.acc(top.astype(np.uint8), 5121, 'VEC4', 34962),
        'WEIGHTS_0': G.acc(wq.astype(np.uint8), 5121, 'VEC4', 34962, normalized=True),
    }
    ia = np.array(idx, np.uint16 if len(pos) < 65535 else np.uint32)
    ind = G.acc(ia, 5123 if ia.dtype == np.uint16 else 5125, 'SCALAR', 34963)
    return {'attributes': attrs, 'indices': ind}, len(ia) // 3

def main():
    roster = json.load(open(sys.argv[4] if len(sys.argv) > 4 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'roster.json')))
    G = GLB()
    stats = []
    for ci, spec in enumerate(roster):
        cid = spec['id']
        prims, head, tail = build_character(spec)
        to_m = 0.1
        floor_y = min(p[1][:, 1].min() for p in prims if p[0] in ('shoes', 'body')) if any(p[0] == 'shoes' for p in prims) else prims[0][1][:13380, 1].min()
        # floor: lowest point of the feet geometry actually drawn
        lows = []
        for kind, V, Wt, faces, fuvs, uv, m in prims:
            if kind in ('shoes', 'body', 'outfit'):
                used = np.unique(np.array([v for f in faces for v in f]))
                lows.append(V[used, 1].min())
        floor_y = min(lows)
        yoff = -floor_y * to_m
        # skeleton nodes
        root_node = len(G.j['nodes']); G.j['nodes'].append({'name': cid, 'children': []})
        G.j['scenes'][0]['nodes'].append(root_node)
        bnode = {}
        for b in BONES:
            bnode[b['name']] = len(G.j['nodes']); G.j['nodes'].append({'name': f"{cid}_{b['name']}"})
        for b in BONES:
            h = head[b['name']] * to_m + np.array([0, yoff, 0])
            if b['parent']:
                ph = head[b['parent']] * to_m + np.array([0, yoff, 0])
                G.j['nodes'][bnode[b['parent']]].setdefault('children', []).append(bnode[b['name']])
                G.j['nodes'][bnode[b['name']]]['translation'] = (h - ph).tolist()
            else:
                G.j['nodes'][bnode[b['name']]]['translation'] = h.tolist()
                G.j['nodes'][root_node]['children'].append(bnode[b['name']])
        ibm = np.zeros((len(BONES), 16), np.float32)
        for i, b in enumerate(BONES):
            h = head[b['name']] * to_m + np.array([0, yoff, 0])
            M = np.eye(4); M[:3, 3] = -h
            ibm[i] = M.T.reshape(-1)
        skin = {'joints': [bnode[b['name']] for b in BONES], 'inverseBindMatrices': G.acc(ibm, 5126, 'MAT4'), 'skeleton': bnode['root']}
        G.j['skins'].append(skin)
        mesh = {'name': cid + '_mesh', 'primitives': []}
        tris = 0
        texsize = spec.get('texsize', {'body': 1024, 'outfit': 1024, 'hair': 512, 'eyes': 128, 'eyebrows': 256, 'eyelashes': 256, 'shoes': 512, 'hat': 512})
        for kind, V, Wt, faces, fuvs, uv, m in prims:
            pr, nt = mesh_prim(G, kind, V, Wt, faces, fuvs, uv, len(BONES), to_m, yoff)
            pr['material'] = add_material(G, m, kind, texsize)
            mesh['primitives'].append(pr); tris += nt
        G.j['meshes'].append(mesh)
        mn = len(G.j['nodes']); G.j['nodes'].append({'name': cid + '_body', 'mesh': len(G.j['meshes']) - 1, 'skin': len(G.j['skins']) - 1})
        G.j['nodes'][root_node]['children'].insert(0, mn)
        # animations
        extras = {'tris': tris}
        for clip, (sfile, sclip, sframe) in CLIPS.items():
            t, rots, rootT, dur, fz = retarget(head, tail, sfile, sclip, to_m, floor_y * to_m, sframe)
            an = {'name': f'{cid}|{clip}', 'samplers': [], 'channels': []}
            tin = G.acc(t.astype(np.float32), 5126, 'SCALAR', minmax=True)
            moving = [n for n in BNAME if np.abs(rots[n] - np.array([0, 0, 0, 1])).max() > 1e-4]
            for n in moving:
                out = G.acc(rots[n].astype(np.float32), 5126, 'VEC4')
                an['samplers'].append({'input': tin, 'output': out, 'interpolation': 'LINEAR'})
                an['channels'].append({'sampler': len(an['samplers']) - 1, 'target': {'node': bnode[n], 'path': 'rotation'}})
            rh = head['root'] * to_m + np.array([0, yoff, 0])
            out = G.acc((rootT + rh).astype(np.float32), 5126, 'VEC3')
            an['samplers'].append({'input': tin, 'output': out, 'interpolation': 'LINEAR'})
            an['channels'].append({'sampler': len(an['samplers']) - 1, 'target': {'node': bnode['root'], 'path': 'translation'}})
            G.j['animations'].append(an)
            if clip == 'walk':
                extras['walkStride'] = float(fz.max() - fz.min())
                extras['walkPeriod'] = dur
        height = float((max(p[1][:, 1].max() for p in prims if p[0] in ('body', 'hair', 'hat')) - floor_y) * to_m)
        extras['height'] = height
        G.j['nodes'][root_node]['extras'] = extras
        stats.append((cid, tris, round(height, 3), extras.get('walkStride'), extras.get('walkPeriod')))
        print('built', stats[-1], 'bin so far', len(G.bin), flush=True)
    G.write(OUT)
    print('wrote', OUT, os.path.getsize(OUT))

main()
