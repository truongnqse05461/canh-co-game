"""Đo mũi và lỗ buồng lái của từng máy bay từ lưới GLB, ghi pipeline/meta.json (đơn vị: cạnh dài nhất = 1, gốc ở tâm hộp)."""
import json, struct
from pathlib import Path
import numpy as np
R = Path(__file__).resolve().parent.parent; N = 121
def load(f):
    b = f.read_bytes(); k = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + k]); bi = b[28 + k:]
    def acc(i): a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; t = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]; m = {"SCALAR": 1, "VEC3": 3}[a["type"]]; o = v.get("byteOffset", 0) + a.get("byteOffset", 0); return np.frombuffer(bi, t, a["count"] * m, o).reshape(-1, m)
    V, F = [], []; n = 0
    for p in [p for m in j["meshes"] for p in m["primitives"]]: v = acc(p["attributes"]["POSITION"]); V.append(v); F.append(acc(p["indices"]).reshape(-1, 3) + n); n += len(v)
    v, f = np.concatenate(V).astype(float), np.concatenate(F); lo, hi = v.min(0), v.max(0); return (v - (lo + hi) / 2) / (hi - lo).max(), f
def top(v, f):  # bản đồ độ cao nhìn từ trên xuống, ô [z, x]
    rng = np.random.default_rng(0); t = v[f]; ar = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1); i = rng.choice(len(f), 900000, p=ar / ar.sum()); a, b = rng.random((2, len(i), 1)); s = a + b > 1; a[s], b[s] = 1 - a[s], 1 - b[s]; p = t[i, 0] + a * (t[i, 1] - t[i, 0]) + b * (t[i, 2] - t[i, 0])
    H = np.full((N, N), -9.0); g = np.rint((p[:, [2, 0]] + 0.5) * (N - 1)).astype(int); np.maximum.at(H, (g[:, 0], g[:, 1]), p[:, 1]); return H
def turn(v, t):  # Hunyuan đôi khi dựng máy bay quay ngang: tìm trục đối xứng rồi cho đuôi (đầu cao hơn) ra sau
    H = np.where((h := top(v, t)) > -1, h, -0.6); sx, sz = np.abs(H - H[:, ::-1]).mean(), np.abs(H - H[::-1]).mean(); a = 0 if sx <= sz else 90
    w = rot(v, a); up = np.sort(w[w[:, 2] > 0.12][:, 1])[-40:].mean() if (w[:, 2] > 0.12).any() else -1; dn = np.sort(w[w[:, 2] < -0.12][:, 1])[-40:].mean() if (w[:, 2] < -0.12).any() else -1
    return a + (180 if up > dn else 0), (round(float(sx), 3), round(float(sz), 3))
def rot(v, d): a = np.radians(d); return np.stack([v[:, 0] * np.cos(a) + v[:, 2] * np.sin(a), v[:, 1], -v[:, 0] * np.sin(a) + v[:, 2] * np.cos(a)], 1)
def measure(f):
    v, t = load(f); yaw, sym = turn(v, t); v = rot(v, yaw); H = top(v, t); ax = np.linspace(-0.5, 0.5, N); mid = N // 2; best = None
    line = H[:, mid - 1:mid + 2].mean(1); ok = np.where(line > -1)[0]
    for i in range(ok[0] + 6, ok[-1] - 5):  # đáy lỗ: thấp hơn hẳn cả phía trước lẫn phía sau và hai bên
        z0, z1 = max(ok[0], i - 22), min(ok[-1], i + 22); sx = H[i, mid - 16:mid + 17]; d = min(line[z0:i].max(), line[i:z1 + 1].max(), sx[:16].max(), sx[17:].max()) - line[i]
        if best is None or d > best[0]: best = (d, i)
    d, i = best; rim = line[i] + d; lv = line[i] + d * 0.5; a = i; b = i
    while line[a - 1] < lv and a > 1: a -= 1
    while line[b + 1] < lv and b < N - 2: b += 1
    c = (a + b) // 2; l = r = mid
    while H[c, l - 1] < lv and l > 1: l -= 1
    while H[c, r + 1] < lv and r < N - 2: r += 1
    w, ln = (r - l) / (N - 1), (b - a) / (N - 1); mx = v[:, 2].max(); nz = v[(np.abs(v[:, 0]) < 0.06)]; tip = nz[nz[:, 2] > nz[:, 2].max() - 0.02]
    k = float(np.clip(min(w, ln) / 0.29, 0.30, 0.44))
    return dict(yaw=round(float(np.radians(yaw)), 4), nose=[0, round(float(tip[:, 1].mean()), 3), round(float(nz[:, 2].max()), 3)], seat=[0, round(float(rim - 0.38 * k), 3), round(float(ax[c] - 0.02), 3)], pilotScale=round(k, 3), prop=0.17), dict(xoay=yaw, doi_xung=sym, sau=round(d, 3), rong=round(w, 3), dai=round(ln, 3), mep=round(rim, 3))
P = R / "pipeline/meta.json"; M = json.loads(P.read_text(encoding="utf8")) if P.exists() else {}
for f in sorted((R / "work/glb").glob("plane_*.glb")): m, info = measure(f); M[f.stem] = {**M.get(f.stem, {}), **m, **M.get(f.stem, {}).get("sua", {})}; print(f.stem, m, info)
P.write_text(json.dumps(M, indent=1), encoding="utf8")
