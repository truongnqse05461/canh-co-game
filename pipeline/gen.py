"""Chạy: python pipeline/gen.py concept|image|model|music|sfx [tên...]   (bỏ qua file đã có, thêm --lai để làm lại, --seed N, --son N chỉ đổi hạt giống tô màu)"""

import shutil, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import prompts as A, graphs as G
from comfy import INP, ROOT, run

arg = [a for a in sys.argv[2:] if not a.startswith("--")]
redo = "--lai" in sys.argv
seed = int(sys.argv[sys.argv.index("--seed") + 1]) if "--seed" in sys.argv else 1
if "--seed" in sys.argv:
    arg.remove(str(seed))
son0 = 0
if "--son" in sys.argv:
    son0 = int(sys.argv[sys.argv.index("--son") + 1])
    arg.remove(str(son0))  # tô màu lại với hạt giống khác, giữ nguyên hình
kind = sys.argv[1]
C, M, I, S = (ROOT / "work" / d for d in ("concept", "glb", "img", "audio"))
for d in (C, M, I, S, INP):
    d.mkdir(parents=True, exist_ok=True)
CON = {
    **{f"plane_{k}": f"{A.PL}. The design: {v}. {A.STYLE}" for k, v in A.PLANES.items()},
    **{f"pilot_{k}": f"{A.PI.format(*v)}. {A.STYLE}" for k, v in A.PILOTS.items()},
    **{
        k: f"Three-quarter front view of a single object: {v[0]}, whole object centered and fully visible. {A.STYLE}"
        for k, v in A.PROPS.items()
    },
}


def todo(names, d, ext):
    return [x for x in (arg or names) if x in names and (redo or not (d / f"{x}.{ext}").exists())]


fail = 0


def khop(
    files,
):  # tô có đúng chỗ không: so bóng của lưới xám với bóng của ảnh đã tô ở 5 góc dùng để nướng, kèm độ xám
    import numpy as np
    from PIL import Image
    from nodes.texture_nodes import can_khung

    a, b = (
        np.asarray(
            Image.open([f for f in files if ("_mau_" in f.name) == k and f.suffix == ".png"][-1])
            .convert("RGB")
            .resize((1536, 1024))
        ).astype(int)
        for k in (False, True)
    )
    r = []
    for i in range(5):
        x, y = (
            z[512 * (i // 3) : 512 * (i // 3) + 512, 512 * (i % 3) : 512 * (i % 3) + 512]
            for z in (a, b)
        )
        y, t = can_khung(y / 255.0, x / 255.0)
        r.append((t, float((np.ptp(y, 2)[x.min(2) < 250] < 0.055).mean())))
    g0 = min(g for _, g in r)
    return [
        round(t * (1 - max(0, g - g0 - 0.35)), 2) for t, g in r
    ]  # một góc xám hơn hẳn góc khác = quên tô


def job(
    name, graph, out, pick, thu=None
):  # thu(k): graph tô lại với hạt giống khác khi màu lệch khỏi lưới
    global fail
    try:
        fs = run(graph, name)
        if thu:
            best = (min(khop(fs)), fs)
            print("  khớp", khop(fs), flush=True)
            for k in (1, 2):
                if best[0] >= 0.72:
                    break
                fs = run(thu(k * 100), name + f" (tô lại {k})")
                print("  khớp", khop(fs), flush=True)
                best = max(best, (min(khop(fs)), fs), key=lambda t: t[0])
            fs = best[1]
        shutil.copy([f for f in fs if pick in str(f).replace("\\", "/")][-1], out)
    except Exception as e:
        fail += 1
        print("LỖI", name, str(e)[:900], flush=True)


if kind == "concept":
    for x in todo(CON, C, "png"):
        job("concept:" + x, G.image(CON[x], x, seed=seed), C / f"{x}.png", "img/")
if kind == "image":
    for x in todo(A.IMAGES, I, "png"):
        p, w, h = A.IMAGES[x]
        job("image:" + x, G.image(p, x, w, h, seed), I / f"{x}.png", "img/")
if kind == "model":
    for x in todo(CON, M, "glb"):
        if not (C / f"{x}.png").exists():
            print("chưa có concept", x)
            continue
        shutil.copy(C / f"{x}.png", INP / f"{x}.png")
        k, _, i = x.partition("_")
        desc = (
            A.PLANES[i]
            if k == "plane"
            else "cute {} character, {}".format(*A.PILOTS[i])
            if k == "pilot"
            else A.PROPS[x][0]
        )
        g3 = lambda son=0: G.model3d(
            f"{x}.png",
            x,
            desc,
            A.PROPS[x][1] if x in A.PROPS else 20000 if k == "plane" else 14000,
            seed,
            son=son0 + son,
        )
        job("model:" + x, g3(), M / f"{x}.glb", "glb/", g3)
AUD = {
    "menu": (
        "cheerful whimsical children's game menu music, ukulele, glockenspiel, pizzicato strings, light hand percussion, warm sunny garden morning, playful, instrumental, loopable",
        60,
        104,
        "C major",
    ),
    "race": (
        "energetic upbeat arcade kart racing game music, funky slap bass, bright brass stabs, fast drums, marimba, whistling hook, joyful playful adventure, instrumental, loopable, high quality mix",
        100,
        160,
        "D major",
    ),
}
FX = {
    "star": ("bright magical coin pickup chime, short single sparkle", 1),
    "box": ("cartoon gift box pop open with sparkles, short", 1.2),
    "fire": ("tiny toy cannon pop, single short pew shot", 0.6),
    "boost": ("cartoon rocket boost whoosh, airy powerful swoosh", 1.8),
    "hit": ("cartoon comedic impact bonk with spring boing", 1.4),
    "bonk": ("soft wooden thud, single hit", 0.6),
    "pop": ("soap bubble pop, single short", 0.5),
    "ring": ("magical rising chime whoosh through a hoop", 1.4),
    "roll": ("quick airplane barrel roll whoosh swish", 0.9),
    "skill": ("epic cartoon power up charge and release, sparkling", 2.2),
    "win": ("short cheerful victory fanfare brass with crowd cheer", 4),
    "lap": ("short triumphant bell ding ding", 1.2),
}
if kind == "music":
    for x in todo(AUD, S, "flac"):
        t, s, b, k = AUD[x]
        job("music:" + x, G.music(t, x, s, b, k, seed), S / f"{x}.flac", "audio/")
if kind == "sfx":
    for x in [k for k in (arg or FX) if redo or not (S / f"sfx_{k}.flac").exists()]:
        job("sfx:" + x, G.sfx(FX[x][0], "sfx_" + x, FX[x][1], seed), S / f"sfx_{x}.flac", "audio/")
print("xong, lỗi:", fail)
