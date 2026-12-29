"""Sinh tài nguyên bằng AI: ảnh mẫu, ảnh game, model 3D, nhạc, tiếng động.

Chạy: python pipeline/gen.py concept|image|model|music|sfx [tên...] [--redo] [--seed N] [--paint-seed N]
File đã có thì bỏ qua, thêm --redo để làm lại.
"""

import argparse
import shutil

import numpy as np
from PIL import Image

import graphs
import prompts
from comfy import INPUT_DIR, ROOT, run
from nodes.texture_nodes import fit_to_mesh

CONCEPT_DIR = ROOT / "work/concept"
MODEL_DIR = ROOT / "work/glb"
IMAGE_DIR = ROOT / "work/img"
AUDIO_DIR = ROOT / "work/audio"

# Dưới mức này coi như màu lệch khỏi lưới, phải tô lại
MIN_MATCH = 0.72
REPAINT_LIMIT = 2
# Số góc nhìn dùng để nướng texture, và cỡ mỗi ô khi so khớp
BAKED_VIEWS = 5
CELL = 512

CONCEPTS = {
    **{
        f"plane_{name}": f"{prompts.PLANE_PROMPT}. The design: {design}. {prompts.STYLE}"
        for name, design in prompts.PLANES.items()
    },
    **{
        f"pilot_{name}": f"{prompts.PILOT_PROMPT.format(*details)}. {prompts.STYLE}"
        for name, details in prompts.PILOTS.items()
    },
    **{
        name: f"Three-quarter front view of a single object: {description}, "
        f"whole object centered and fully visible. {prompts.STYLE}"
        for name, (description, _) in prompts.PROPS.items()
    },
}


def parse_args():
    parser = argparse.ArgumentParser(description="Sinh tài nguyên bằng AI")
    parser.add_argument("kind", choices=GENERATORS)
    parser.add_argument("names", nargs="*", help="chỉ làm các món này, bỏ trống là làm hết")
    parser.add_argument("--redo", action="store_true", help="làm lại dù đã có file")
    parser.add_argument("--seed", type=int, default=1, help="hạt giống")
    parser.add_argument(
        "--paint-seed", type=int, default=0, help="chỉ đổi hạt giống tô màu, giữ nguyên hình"
    )
    return parser.parse_args()


def pending(args, names, folder, extension, prefix=""):
    """Các món cần làm: được yêu cầu, có trong danh sách và chưa có file."""
    return [
        name
        for name in (args.names or names)
        if name in names and (args.redo or not (folder / f"{prefix}{name}.{extension}").exists())
    ]


def load_sheet(files, is_painted):
    """Ảnh lưới góc nhìn mới nhất: bản xám hoặc bản đã tô."""
    matches = [f for f in files if ("_color_" in f.name) == is_painted and f.suffix == ".png"]
    image = Image.open(matches[-1]).convert("RGB").resize((CELL * 3, CELL * 2))
    return np.asarray(image).astype(int)


def match_scores(files):
    """Tô có đúng chỗ không: so bóng của lưới xám với bóng của ảnh đã tô ở từng góc, kèm độ xám."""
    clay_sheet, painted_sheet = (load_sheet(files, is_painted) for is_painted in (False, True))
    views = []
    for i in range(BAKED_VIEWS):
        top, left = CELL * (i // 3), CELL * (i % 3)
        cell = np.s_[top : top + CELL, left : left + CELL]
        clay = clay_sheet[cell]
        painted, overlap = fit_to_mesh(painted_sheet[cell] / 255.0, clay / 255.0)
        saturation = np.ptp(painted, 2)[clay.min(2) < 250]
        views.append((overlap, float((saturation < 0.055).mean())))
    # Một góc xám hơn hẳn góc khác nghĩa là quên tô
    least_grey = min(grey for _, grey in views)
    return [round(overlap * (1 - max(0, grey - least_grey - 0.35)), 2) for overlap, grey in views]


def run_with_repaint(name, make_graph):
    """Tô lại với hạt giống khác khi màu lệch khỏi lưới, giữ bản khớp nhất."""
    best_score, best_files = -1, None
    for attempt in range(REPAINT_LIMIT + 1):
        label = f"{name} (tô lại {attempt})" if attempt else name
        files = run(make_graph(attempt * 100), label)
        scores = match_scores(files)
        print("  khớp", scores, flush=True)
        if min(scores) > best_score:
            best_score, best_files = min(scores), files
        if best_score >= MIN_MATCH:
            break
    return best_files


def save_result(files, folder_name, target):
    matches = [f for f in files if folder_name in f.as_posix()]
    shutil.copy(matches[-1], target)


def generate_concepts(args):
    for name in pending(args, CONCEPTS, CONCEPT_DIR, "png"):
        graph = graphs.image(CONCEPTS[name], name, seed=args.seed)
        yield (
            f"concept:{name}",
            lambda job, g=graph: run(g, job),
            "img/",
            CONCEPT_DIR / f"{name}.png",
        )


def generate_images(args):
    for name in pending(args, prompts.IMAGES, IMAGE_DIR, "png"):
        prompt, width, height = prompts.IMAGES[name]
        graph = graphs.image(prompt, name, width, height, args.seed)
        yield f"image:{name}", lambda job, g=graph: run(g, job), "img/", IMAGE_DIR / f"{name}.png"


def describe_model(name):
    """Lời mô tả và số mặt của lưới."""
    kind, _, variant = name.partition("_")
    if kind == "plane":
        return prompts.PLANES[variant], 20000
    if kind == "pilot":
        return "cute {} character, {}".format(*prompts.PILOTS[variant]), 14000
    return prompts.PROPS[name]


def generate_models(args):
    for name in pending(args, CONCEPTS, MODEL_DIR, "glb"):
        concept = CONCEPT_DIR / f"{name}.png"
        if not concept.exists():
            print("chưa có concept", name)
            continue
        shutil.copy(concept, INPUT_DIR / f"{name}.png")
        description, faces = describe_model(name)

        def make_graph(paint_offset, name=name, description=description, faces=faces):
            return graphs.model3d(
                f"{name}.png",
                name,
                description,
                faces,
                args.seed,
                paint_seed=args.paint_seed + paint_offset,
            )

        yield (
            f"model:{name}",
            lambda job, make=make_graph: run_with_repaint(job, make),
            "glb/",
            MODEL_DIR / f"{name}.glb",
        )


def generate_music(args):
    for name in pending(args, prompts.MUSIC, AUDIO_DIR, "flac"):
        tags, seconds, bpm, key = prompts.MUSIC[name]
        graph = graphs.music(tags, name, seconds, bpm, key, args.seed)
        yield (
            f"music:{name}",
            lambda job, g=graph: run(g, job),
            "audio/",
            AUDIO_DIR / f"{name}.flac",
        )


def generate_sounds(args):
    for name in pending(args, prompts.SOUNDS, AUDIO_DIR, "flac", prefix="sfx_"):
        prompt, seconds = prompts.SOUNDS[name]
        graph = graphs.sfx(prompt, f"sfx_{name}", seconds, args.seed)
        target = AUDIO_DIR / f"sfx_{name}.flac"
        yield f"sfx:{name}", lambda job, g=graph: run(g, job), "audio/", target


# Mỗi hàm trả về lần lượt: tên việc, hàm chạy, thư mục kết quả trong ComfyUI, file đích
GENERATORS = {
    "concept": generate_concepts,
    "image": generate_images,
    "model": generate_models,
    "music": generate_music,
    "sfx": generate_sounds,
}


def main():
    args = parse_args()
    for folder in (CONCEPT_DIR, MODEL_DIR, IMAGE_DIR, AUDIO_DIR, INPUT_DIR):
        folder.mkdir(parents=True, exist_ok=True)
    error_count = 0
    for job, execute, folder_name, target in GENERATORS[args.kind](args):
        # Một món hỏng thì báo rồi làm tiếp món sau
        try:
            save_result(execute(job), folder_name, target)
        except Exception as error:
            error_count += 1
            print("LỖI", job, str(error)[:900], flush=True)
    print("xong, lỗi:", error_count)


if __name__ == "__main__":
    main()
