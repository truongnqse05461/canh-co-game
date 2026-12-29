"""Đóng gói tài nguyên từ work/ vào game/public/assets: GLB nén meshopt, ảnh WebP, nhạc lặp liền mạch, manifest.json."""

import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parent.parent
W, OUT = R / "work", R / "game/public/assets"
force = "--lai" in sys.argv
META = (
    json.loads((R / "pipeline/meta.json").read_text(encoding="utf8"))
    if (R / "pipeline/meta.json").exists()
    else {}
)
for d in ("models", "img", "audio"):
    (OUT / d).mkdir(parents=True, exist_ok=True)
new = lambda a, b: force or not b.exists() or b.stat().st_mtime < a.stat().st_mtime
CLI = R / "game/node_modules/@gltf-transform/cli/bin/cli.js"


def glb(f):
    n = f.stem
    rig = W / "rig" / f.name
    src = rig if n.startswith("pilot_") else f
    dst = OUT / "models" / f.name
    if not src.exists():
        return print("chưa gắn xương:", n)
    if new(src, dst):
        q = subprocess.run(
            [
                "node",
                str(CLI),
                "optimize",
                str(src),
                str(dst),
                "--compress",
                "meshopt",
                "--texture-compress",
                "webp",
                "--texture-size",
                "1024",
                "--simplify",
                "false",
                "--join",
                "false",
                "--flatten",
                "false",
                "--instance",
                "false",
                "--palette",
                "false",
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        print(n, "%.0f KB" % (dst.stat().st_size / 1024) if q.returncode == 0 else q.stderr[-400:])


def image(f):
    dst = OUT / "img" / (f.stem + ".webp")
    if not new(f, dst):
        return
    im = Image.open(f)
    if (
        im.mode == "RGBA"
        and not f.stem.startswith("cloud")
        and (b := im.getchannel("A").point(lambda v: 255 * (v > 20)).getbbox())
    ):
        im = im.crop(b)
    if f.stem.startswith("item"):
        im.thumbnail((256, 256))
    im.save(dst, quality=86, method=6)


def face(f):  # chân dung: cắt phần đầu từ ảnh concept T-pose
    dst = OUT / "img" / ("face_" + f.stem[6:] + ".webp")
    if not new(f, dst):
        return
    im = Image.open(f).convert("RGB")
    a = np.asarray(im).astype(int)
    m = a.min(2) < 236
    ys = np.where(m.sum(1) > 4)[0]
    y0, y1 = ys[0], ys[-1]
    s = int((y1 - y0) * (0.68 if "rabbit" in f.stem else 0.54))
    top = m[y0 : y0 + s]
    xs = np.where(top[: int(s * 0.6)].sum(0) > 2)[0]
    cx = (xs[0] + xs[-1]) // 2
    im.crop((cx - s // 2, y0 - s // 20, cx + s - s // 2, y0 - s // 20 + s)).resize(
        (192, 192), Image.LANCZOS
    ).save(dst, quality=88)


def ff(*a, inp=None):
    return subprocess.run(
        ["ffmpeg", "-v", "error", "-y", *a], input=inp, capture_output=True, check=True
    ).stdout


def audio(f):
    n = f.stem
    dst = OUT / "audio" / f"{n}.ogg"
    if not new(f, dst):
        return
    x = (
        np.frombuffer(ff("-i", str(f), "-f", "f32le", "-ac", "2", "-ar", "44100", "-"), np.float32)
        .reshape(-1, 2)
        .copy()
    )
    env = np.abs(x).max(1)
    if n.startswith("sfx_"):
        on = np.where(env > max(0.02, env.max() * 0.06))[0]
        x = x[max(0, on[0] - 200) :]
        lim = int(44100 * {"win": 4, "skill": 2.2, "boost": 1.8}.get(n[4:], 1.3))
        x = x[:lim]
        k = min(len(x) // 3, 11025)
        x[-k:] *= np.linspace(1, 0, k)[:, None] ** 2
        x *= 0.85 / max(1e-4, np.abs(x).max())
    else:  # nhạc: bỏ phần fade cuối rồi hòa đuôi vào đầu, độ dài tròn ô nhịp để lặp không bị hở
        rms = np.array(
            [np.sqrt((x[i : i + 22050] ** 2).mean()) for i in range(0, len(x) - 22050, 22050)]
        )
        good = np.where(rms > np.median(rms) * 0.6)[0]
        x = x[good[0] * 22050 : (good[-1] + 1) * 22050]
        k = 44100 * 2
        bar = 44100 * 240 / {"menu": 104, "race": 160}[n]
        x = x[: int(int((len(x) - k) / bar) * bar) + k]
        t = np.linspace(0, 1, k)[:, None]
        head = x[:k] * np.sqrt(t) + x[-k:] * np.sqrt(1 - t)
        x = np.concatenate([head, x[k:-k]])
        x *= 0.13 / np.sqrt((x**2).mean())
        x = np.tanh(x * 1.1) / 1.1
    ff(
        "-f",
        "f32le",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-i",
        "-",
        "-c:a",
        "libvorbis",
        "-q:a",
        "4",
        str(dst),
        inp=x.astype(np.float32).tobytes(),
    )
    print(n, "%.1fs" % (len(x) / 44100))


with ThreadPoolExecutor(5) as ex:
    for fn, d, p in (
        (glb, "glb", "*.glb"),
        (image, "img", "*.png"),
        (face, "concept", "pilot_*.png"),
        (audio, "audio", "*.flac"),
    ):
        list(ex.map(fn, sorted((W / d).glob(p))))
man = {
    "models": {f.stem: META.get(f.stem, {}) for f in sorted((OUT / "models").glob("*.glb"))},
    "img": sorted(f.stem for f in (OUT / "img").glob("*.webp")),
    "audio": sorted(f.stem for f in (OUT / "audio").glob("*.ogg")),
}
(OUT / "manifest.json").write_text(json.dumps(man, indent=1), encoding="utf8")
print(
    "model",
    len(man["models"]),
    "ảnh",
    len(man["img"]),
    "âm thanh",
    len(man["audio"]),
    "| tổng %.1f MB" % (sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) / 1e6),
)
