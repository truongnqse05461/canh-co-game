"""Đo tốc độ từng loại gen, lần đầu (phải nạp model) và lần sau, không đụng vào tài nguyên của game.

Chạy khi không có việc gen nào khác: python pipeline/bench_generation.py
"""

import time

import graphs
from comfy import api, run, start_server

PROMPT = "a small red toy car, 3D render, white background"
OUTPUT_NAME = "do"
FIRST_SEED = 900
MAKERS = {
    "concept": lambda seed: graphs.image(PROMPT, OUTPUT_NAME, seed=seed),
    "image": lambda seed: graphs.image(PROMPT, OUTPUT_NAME, 512, 512, seed),
    "music": lambda seed: graphs.music(
        "happy ukulele, instrumental", OUTPUT_NAME, 60, 104, "C major", seed
    ),
    "sfx": lambda seed: graphs.sfx("short coin chime", OUTPUT_NAME, 1, seed),
}


def main():
    start_server()
    for kind, make_graph in MAKERS.items():
        # Gỡ model khỏi bộ nhớ để lần đầu phải nạp lại
        api("/free", {"unload_models": True, "free_memory": True})
        time.sleep(3)
        for i, attempt in enumerate(("lần đầu", "lần 2", "lần 3")):
            run(make_graph(FIRST_SEED + i), f"{kind}:đo {attempt}")


if __name__ == "__main__":
    main()
