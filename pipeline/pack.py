"""Writes meshes as compact numbers that site/js/core.js can read."""

import numpy as np
import json
import struct


class Pack:
    def __init__(s):
        s.b = []
        s.n = 0
        s.m = []

    def put(s, a):
        a = np.ascontiguousarray(a)
        d = a.tobytes()
        o = s.n
        p = (-len(d)) % 4
        s.b += [d, b"\0" * p]
        s.n += len(d) + p
        return o

    def mesh(s, name, mat, pos, nrm, idx_attrs, **kw):
        """arrays are per corner (3 per triangle); dedupe to an indexed mesh"""
        e = dict(name=name, mat=mat, **kw)
        lo, hi = pos.min(0), pos.max(0)
        sp = np.maximum(hi - lo, 1e-6)
        q = np.round((pos - lo) / sp * 65535).astype(np.uint16)
        nn = np.round(nrm * 127).astype(np.int8)
        cols = [q.astype(np.int64), nn.astype(np.int64)]
        for k, v in idx_attrs.items():
            cols.append(v.view(np.uint32).astype(np.int64) if v.dtype == np.float32 else v.astype(np.int64))
        key = np.concatenate(cols, 1)
        _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        inv = inv.reshape(-1)
        # keep first-seen order for cache locality
        o = np.argsort(fi)
        rk = np.empty_like(o)
        rk[o] = np.arange(len(o))
        fi = fi[o]
        inv = rk[inv]
        n = len(fi)
        pad = lambda a, w, t: np.concatenate([a, np.zeros((n, w - a.shape[1]), t)], 1)
        e.update(
            n=n,
            lo=[round(float(x), 5) for x in lo],
            sp=[round(float(x), 5) for x in sp],
            pos=s.put(pad(q[fi], 4, np.uint16)),
            nrm=s.put(pad(nn[fi], 4, np.int8)),
        )
        e["ic"] = len(inv)
        e["i32"] = int(n > 65535)
        e["idx"] = s.put(inv.astype(np.uint32 if n > 65535 else np.uint16))
        for k, v in idx_attrs.items():
            e[k] = s.put(v[fi])
        s.m.append(e)
        return e

    def save(s, p, **x):
        # the same as pack.mjs: length of the JSON, JSON filled up with spaces to a multiple of 8, numbers
        j = json.dumps(dict(meshes=s.m, **x), separators=(",", ":"), ensure_ascii=False).encode()
        j += b" " * (-(len(j) + 4) % 8)
        with open(p, "wb") as f:
            f.write(struct.pack("<I", len(j)) + j + b"".join(s.b))
        print(
            p,
            len(s.m),
            "meshes",
            sum(m["n"] for m in s.m),
            "verts",
            sum(m["ic"] for m in s.m) // 3,
            "tris",
            round(s.n / 1e6, 2),
            "MB",
        )
