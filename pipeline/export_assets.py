"""Đóng gói tài nguyên từ work/ vào game/public/assets.

GLB nén meshopt, ảnh WebP, nhạc lặp liền mạch, manifest.json.
Chạy: python pipeline/export_assets.py [--redo]   (mặc định chỉ làm file mới hơn bản đã xuất)
"""

import argparse
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WORK_DIR = ROOT / "work"
ASSET_DIR = ROOT / "game/public/assets"
META_FILE = ROOT / "pipeline/meta.json"
GLTF_CLI = ROOT / "game/node_modules/@gltf-transform/cli/bin/cli.js"
GLTF_OPTIONS = {
    "--compress": "meshopt",
    "--texture-compress": "webp",
    "--texture-size": "1024",
    "--simplify": "false",
    "--join": "false",
    "--flatten": "false",
    "--instance": "false",
    "--palette": "false",
}

SAMPLE_RATE = 44100
# Độ dài tối đa của tiếng động, giây
SOUND_LIMITS = {"win": 4, "skill": 2.2, "boost": 1.8}
DEFAULT_SOUND_LIMIT = 1.3
MUSIC_BPM = {"menu": 104, "race": 160}
CROSSFADE_SECONDS = 2


def export_model(source, is_stale):
    """Phi công lấy bản đã gắn xương."""
    name = source.stem
    if name.startswith("pilot_"):
        source = WORK_DIR / "rig" / source.name
    if not source.exists():
        print("chưa gắn xương:", name)
        return
    target = ASSET_DIR / "models" / source.name
    if not is_stale(source, target):
        return
    options = [part for option in GLTF_OPTIONS.items() for part in option]
    result = subprocess.run(
        ["node", str(GLTF_CLI), "optimize", str(source), str(target), *options],
        capture_output=True,
        text=True,
        encoding="utf8",
    )
    if result.returncode == 0:
        print(name, f"{target.stat().st_size / 1024:.0f} KB")
    else:
        print("LỖI", name, result.stderr[-400:])


def export_image(source, is_stale):
    name = source.stem
    target = ASSET_DIR / "img" / f"{name}.webp"
    if not is_stale(source, target):
        return
    image = Image.open(source)
    if image.mode == "RGBA" and not name.startswith("cloud"):
        # Cắt bỏ viền trong suốt
        visible_box = image.getchannel("A").point(lambda alpha: 255 * (alpha > 20)).getbbox()
        if visible_box:
            image = image.crop(visible_box)
    if name.startswith("item"):
        image.thumbnail((256, 256))
    image.save(target, quality=86, method=6)


def export_face(source, is_stale):
    """Chân dung: cắt phần đầu từ ảnh mẫu T-pose."""
    target = ASSET_DIR / "img" / f"face_{source.stem.removeprefix('pilot_')}.webp"
    if not is_stale(source, target):
        return
    image = Image.open(source).convert("RGB")
    mask = np.asarray(image).astype(int).min(2) < 236
    rows = np.where(mask.sum(1) > 4)[0]
    top, bottom = rows[0], rows[-1]
    # Thỏ có tai dài nên phần đầu cao hơn
    size = int((bottom - top) * (0.68 if "rabbit" in source.stem else 0.54))
    head = mask[top : top + size]
    columns = np.where(head[: int(size * 0.6)].sum(0) > 2)[0]
    left = (columns[0] + columns[-1]) // 2 - size // 2
    upper = top - size // 20
    face = image.crop((left, upper, left + size, upper + size))
    face.resize((192, 192), Image.LANCZOS).save(target, quality=88)


def run_ffmpeg(*arguments, stdin=None):
    command = ["ffmpeg", "-v", "error", "-y", *arguments]
    return subprocess.run(command, input=stdin, capture_output=True, check=True).stdout


def read_audio(source):
    raw = run_ffmpeg("-i", str(source), "-f", "f32le", "-ac", "2", "-ar", str(SAMPLE_RATE), "-")
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


def write_audio(samples, target):
    run_ffmpeg(
        *("-f", "f32le", "-ar", str(SAMPLE_RATE), "-ac", "2", "-i", "-"),
        *("-c:a", "libvorbis", "-q:a", "4", str(target)),
        stdin=samples.astype(np.float32).tobytes(),
    )


def trim_sound(samples, name):
    """Bỏ khoảng lặng đầu, giới hạn độ dài, nhỏ dần ở cuối."""
    envelope = np.abs(samples).max(1)
    loud = np.where(envelope > max(0.02, envelope.max() * 0.06))[0]
    samples = samples[max(0, loud[0] - 200) :]
    samples = samples[: int(SAMPLE_RATE * SOUND_LIMITS.get(name, DEFAULT_SOUND_LIMIT))]
    fade = min(len(samples) // 3, SAMPLE_RATE // 4)
    samples[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    return samples * (0.85 / max(1e-4, np.abs(samples).max()))


def loop_music(samples, bpm):
    """Bỏ phần nhỏ dần cuối bài rồi hòa đuôi vào đầu, độ dài tròn ô nhịp để lặp không bị hở."""
    window = SAMPLE_RATE // 2
    loudness = np.array(
        [
            np.sqrt((samples[i : i + window] ** 2).mean())
            for i in range(0, len(samples) - window, window)
        ]
    )
    good = np.where(loudness > np.median(loudness) * 0.6)[0]
    samples = samples[good[0] * window : (good[-1] + 1) * window]
    fade = SAMPLE_RATE * CROSSFADE_SECONDS
    # Một ô nhịp 4/4
    bar = SAMPLE_RATE * 240 / bpm
    samples = samples[: int(int((len(samples) - fade) / bar) * bar) + fade]
    ramp = np.linspace(0, 1, fade)[:, None]
    head = samples[:fade] * np.sqrt(ramp) + samples[-fade:] * np.sqrt(1 - ramp)
    samples = np.concatenate([head, samples[fade:-fade]])
    samples *= 0.13 / np.sqrt((samples**2).mean())
    return np.tanh(samples * 1.1) / 1.1


def export_audio(source, is_stale):
    name = source.stem
    target = ASSET_DIR / "audio" / f"{name}.ogg"
    if not is_stale(source, target):
        return
    samples = read_audio(source)
    if name.startswith("sfx_"):
        samples = trim_sound(samples, name.removeprefix("sfx_"))
    else:
        samples = loop_music(samples, MUSIC_BPM[name])
    write_audio(samples, target)
    print(name, f"{len(samples) / SAMPLE_RATE:.1f}s")


def write_manifest():
    meta = json.loads(META_FILE.read_text(encoding="utf8")) if META_FILE.exists() else {}
    models = sorted((ASSET_DIR / "models").glob("*.glb"))
    manifest = {
        "models": {file.stem: meta.get(file.stem, {}) for file in models},
        "img": sorted(file.stem for file in (ASSET_DIR / "img").glob("*.webp")),
        "audio": sorted(file.stem for file in (ASSET_DIR / "audio").glob("*.ogg")),
    }
    (ASSET_DIR / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf8")
    total_bytes = sum(file.stat().st_size for file in ASSET_DIR.rglob("*") if file.is_file())
    print(
        f"model {len(manifest['models'])}, ảnh {len(manifest['img'])},",
        f"âm thanh {len(manifest['audio'])}, tổng {total_bytes / 1e6:.1f} MB",
    )


EXPORTS = (
    (export_model, "glb", "*.glb"),
    (export_image, "img", "*.png"),
    (export_face, "concept", "pilot_*.png"),
    (export_audio, "audio", "*.flac"),
)


def main():
    parser = argparse.ArgumentParser(description="Đóng gói tài nguyên vào game")
    parser.add_argument("--redo", action="store_true", help="xuất lại tất cả")
    args = parser.parse_args()

    def is_stale(source, target):
        if args.redo or not target.exists():
            return True
        return target.stat().st_mtime < source.stat().st_mtime

    for folder in ("models", "img", "audio"):
        (ASSET_DIR / folder).mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(5) as pool:
        for export, folder, pattern in EXPORTS:
            sources = sorted((WORK_DIR / folder).glob(pattern))
            list(pool.map(lambda source, export=export: export(source, is_stale), sources))
    write_manifest()


if __name__ == "__main__":
    main()
