"""Gộp nhật ký đo thô work/do-dac.jsonl thành docs/generation-log.csv và in bảng tóm tắt.

Mỗi dòng CSV là một lần gen. Tên trường của nhật ký và tên cột CSV giữ tiếng Việt.
"""

import csv
import json
import re
import statistics
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOG_FILE = ROOT / "work/do-dac.jsonl"
CSV_FILE = ROOT / "docs/generation-log.csv"
# Các lần gen đầu tiên chạy bằng PyTorch bản cu128
OLD_TORCH_RUNS = 4

QWEN = "Qwen-Image 2.1 Turbo"
QWEN_STEPS = "8 bước, CFG 1, euler"
# loại: (model, lượng tử hóa, kích thước, tham số)
KINDS = {
    "concept": (QWEN, "DiT int8, text encoder w4a8", "1024x1024", QWEN_STEPS),
    "image": (QWEN, "DiT int8, text encoder w4a8", "512-1344 px", QWEN_STEPS),
    "model": (
        "Hunyuan3D 2.1 (hình) + Qwen-Image 2.1 Turbo (màu)",
        "fp16 + int8",
        "lưới 256^3, tô 1536x1024, texture 1024",
        "hình 30 bước CFG 5; tô 8 bước CFG 1",
    ),
    "music": (
        "ACE-Step 1.5 turbo 2B (bản gộp)",
        "như file gốc",
        "60 hoặc 100 giây",
        "8 bước, CFG 1",
    ),
    "sfx": ("Stable Audio Open 1.0", "như file gốc", "6 giây", "50 bước, CFG 5, dpmpp_3m_sde"),
}
SUMMARY_COLUMNS = (
    "tong_giay",
    "gen_giay",
    "nap_model_giay",
    "khac_giay",
    "gpu_tb",
    "gpu_dinh",
    "watt_dinh",
)


def split_seconds(record):
    """Giây gen, giây nạp model, giây việc khác. Nhật ký đời đầu không có số này."""
    samplers = record.get("lay_mau", [])
    if not samplers:
        return "", "", ""
    loaders = sum(seconds for node, seconds in record["khac"].items() if "Loader" in node)
    sampling = sum(sampler["gen"] for sampler in samplers)
    loading = sum(sampler["nap"] for sampler in samplers) + loaders
    busy = sum(sampler["gen"] + sampler["nap"] for sampler in samplers)
    return round(sampling, 1), round(loading, 1), round(record["giay"] - busy - loaders, 1)


def make_row(record, kind, item, attempt, torch_version):
    model, quantization, size, parameters = KINDS[kind]
    samplers = record.get("lay_mau", [])
    sampling, loading, other = split_seconds(record)
    return {
        "thoi_diem": record.get("luc", ""),
        "viec": kind,
        "mon": item,
        "lan_thu": attempt,
        "model": model,
        "luong_tu_hoa": quantization,
        "kich_thuoc": size,
        "tham_so": parameters,
        "gpu": "RTX 3060 12GB",
        "pytorch": torch_version,
        "tong_giay": record["giay"],
        "gen_giay": sampling,
        "nap_model_giay": loading,
        "khac_giay": other,
        "giay_moi_buoc": " + ".join(str(sampler["giay_moi_buoc"]) for sampler in samplers),
        "vram_dinh_mb": record["vram_dinh_mb"],
        "vram_truoc_mb": record["vram_nen_mb"],
        "ram_dinh_gb": record["ram_dinh_gb"],
        "ram_truoc_gb": record["ram_nen_gb"],
        "ram_trong_thap_nhat_gb": record["ram_trong_thap_nhat_gb"],
        "gpu_tb": record.get("gpu_tb", ""),
        "gpu_dinh": record.get("gpu_dinh", ""),
        "watt_dinh": record.get("watt_dinh", ""),
        "chi_tiet": json.dumps(record.get("khac", {})) if samplers else "",
    }


def build_rows(records):
    rows = []
    attempts = Counter()
    for i, record in enumerate(records):
        kind, item = record["ten"].split(":", 1)
        # Bỏ phép thử lưới và lần lấy lại từ cache
        if kind not in KINDS or record["giay"] < 1:
            continue
        base_item = re.sub(r" \(tô lại.*", "", item)
        attempts[kind, base_item] += 1
        torch_version = "cu128 (tắt kernel CUDA)" if i < OLD_TORCH_RUNS else "cu130"
        rows.append(make_row(record, kind, item, attempts[kind, base_item], torch_version))
    return rows


def median_of(rows, column):
    values = [row[column] for row in rows if row[column] != ""]
    return round(statistics.median(values), 1) if values else "-"


def print_summary(rows):
    for kind in KINDS:
        selected = [
            row
            for row in rows
            if row["viec"] == kind and row["pytorch"] == "cu130" and "tô lại" not in row["mon"]
        ]
        if not selected:
            continue
        seconds = [row["tong_giay"] for row in selected]
        print(
            f"{kind}: {len(selected)} lần, {len({row['mon'] for row in selected})} món,",
            f"{min(seconds)} - {max(seconds)} giây,",
            f"VRAM {max(row['vram_dinh_mb'] for row in selected)} MB,",
            f"RAM {max(row['ram_dinh_gb'] for row in selected)} GB,",
            f"RAM trống ít nhất {min(row['ram_trong_thap_nhat_gb'] for row in selected)} GB",
        )
        print("  trung vị", {column: median_of(selected, column) for column in SUMMARY_COLUMNS})
    print("tổng phút gen", round(sum(row["tong_giay"] for row in rows) / 60))


def main():
    with open(LOG_FILE, encoding="utf8") as log:
        records = [json.loads(line) for line in log]
    rows = build_rows(records)
    with open(CSV_FILE, "w", encoding="utf-8-sig", newline="") as output:
        writer = csv.DictWriter(output, rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    print(len(rows), "dòng")
    print_summary(rows)


if __name__ == "__main__":
    main()
