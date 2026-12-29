"""Đo tốc độ từng loại gen, lần đầu (phải nạp model) và lần sau, không đụng vào tài nguyên của game. Chạy khi không có việc gen nào khác."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import graphs as G
from comfy import api, run

nha = lambda: api("/free", {"unload_models": True, "free_memory": True})
P = "a small red toy car, 3D render, white background"
for x, f in (
    ("concept", lambda s: G.image(P, "do", seed=s)),
    ("image", lambda s: G.image(P, "do", 512, 512, s)),
    ("music", lambda s: G.music("happy ukulele, instrumental", "do", 60, 104, "C major", s)),
    ("sfx", lambda s: G.sfx("short coin chime", "do", 1, s)),
):
    import time

    nha()
    time.sleep(3)
    for i, t in enumerate(("lần đầu", "lần 2", "lần 3")):
        run(f(900 + i), f"{x}:đo {t}")
