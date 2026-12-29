"""Gộp nhật ký đo thô work/do-dac.jsonl thành docs/generation-log.csv (mỗi dòng là một lần gen) và in bảng tóm tắt."""

import csv, json, re, statistics as st
from pathlib import Path

R = Path(__file__).resolve().parent.parent
L = [json.loads(x) for x in open(R / "work/do-dac.jsonl", encoding="utf8")]
Q = "Qwen-Image 2.1 Turbo"
H = "Hunyuan3D 2.1 (hình) + Qwen-Image 2.1 Turbo (màu)"
KIND = {
    "concept": (Q, "DiT int8, text encoder w4a8", "1024x1024", "8 bước, CFG 1, euler"),
    "image": (Q, "DiT int8, text encoder w4a8", "512-1344 px", "8 bước, CFG 1, euler"),
    "model": (
        H,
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
rows, dem = [], {}
for i, r in enumerate(L):
    k, ten = r["ten"].split(":", 1)
    if k not in KIND or r["giay"] < 1:
        continue  # bỏ phép thử lưới và lần lấy lại từ cache
    g = re.sub(r" \(tô lại.*", "", ten)
    dem[k, g] = dem.get((k, g), 0) + 1
    m = KIND[k]
    lay = r.get("lay_mau", [])
    rows.append(
        dict(
            thoi_diem=r.get("luc", ""),
            viec=k,
            mon=ten,
            lan_thu=dem[k, g],
            model=m[0],
            luong_tu_hoa=m[1],
            kich_thuoc=m[2],
            tham_so=m[3],
            gpu="RTX 3060 12GB",
            pytorch="cu128 (tắt kernel CUDA)" if i < 4 else "cu130",
            tong_giay=r["giay"],
            gen_giay=round(sum(x["gen"] for x in lay), 1) if lay else "",
            nap_model_giay=round(
                sum(x["nap"] for x in lay) + sum(v for n, v in r["khac"].items() if "Loader" in n),
                1,
            )
            if lay
            else "",
            khac_giay=round(
                r["giay"]
                - sum(x["gen"] + x["nap"] for x in lay)
                - sum(v for n, v in r["khac"].items() if "Loader" in n),
                1,
            )
            if lay
            else "",
            giay_moi_buoc=" + ".join(str(x["giay_moi_buoc"]) for x in lay),
            vram_dinh_mb=r["vram_dinh_mb"],
            vram_truoc_mb=r["vram_nen_mb"],
            ram_dinh_gb=r["ram_dinh_gb"],
            ram_truoc_gb=r["ram_nen_gb"],
            ram_trong_thap_nhat_gb=r["ram_trong_thap_nhat_gb"],
            gpu_tb=r.get("gpu_tb", ""),
            gpu_dinh=r.get("gpu_dinh", ""),
            watt_dinh=r.get("watt_dinh", ""),
            chi_tiet=json.dumps(r.get("khac", {})) if lay else "",
        )
    )
with open(R / "docs/generation-log.csv", "w", encoding="utf-8-sig", newline="") as f:
    w = csv.DictWriter(f, rows[0].keys())
    w.writeheader()
    w.writerows(rows)
print(len(rows), "dòng")
for k in KIND:
    X = [r for r in rows if r["viec"] == k and r["pytorch"] == "cu130" and "tô lại" not in r["mon"]]
    med = lambda n, Y=X: (lambda v: round(st.median(v), 1) if v else "-")(
        [r[n] for r in Y if r[n] != ""]
    )
    if X:
        print(
            k,
            "n",
            len(X),
            {
                n: med(n)
                for n in (
                    "tong_giay",
                    "gen_giay",
                    "nap_model_giay",
                    "khac_giay",
                    "gpu_tb",
                    "gpu_dinh",
                    "watt_dinh",
                )
            },
            "giây",
            min(r["tong_giay"] for r in X),
            "-",
            max(r["tong_giay"] for r in X),
            "VRAM",
            max(r["vram_dinh_mb"] for r in X),
            "RAM",
            max(r["ram_dinh_gb"] for r in X),
            "RAM trống",
            min(r["ram_trong_thap_nhat_gb"] for r in X),
            "món",
            len({r["mon"] for r in X}),
        )
print("tổng phút gen", round(sum(r["tong_giay"] for r in rows) / 60))
