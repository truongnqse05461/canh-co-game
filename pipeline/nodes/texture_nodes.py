"""Node ComfyUI: kéo màu của vật ra ngoài viền để nền trắng không lem vào texture khi nướng."""

import copy

import numpy as np
import torch
from scipy import ndimage as ni


def can_khung(a, c):
    """Qwen hay vẽ vật to/nhỏ hơn hoặc lệch vài phần trăm: co giãn ảnh tô cho khung bao trùng khung bao của lưới, chỉ khi khớp hơn. Trả về ảnh, độ khớp (IoU)."""
    m, w = c[..., :3].min(-1) < 0.985, ni.binary_opening(a[..., :3].min(-1) < 0.925, iterations=1)
    iou = lambda x: (x & m).sum() / max(1, (x | m).sum())
    if not m.any() or not w.any():
        return a, 0.0

    def box(x):
        i, j = np.where(x.any(1))[0], np.where(x.any(0))[0]
        return i[0], i[-1], j[0], j[-1]

    y0, y1, x0, x1 = box(m)
    Y0, Y1, X0, X1 = box(w)
    h, l = m.shape
    gy, gx = np.meshgrid(
        Y0 + (np.arange(h) - y0) * (Y1 - Y0) / max(1, y1 - y0),
        X0 + (np.arange(l) - x0) * (X1 - X0) / max(1, x1 - x0),
        indexing="ij",
    )
    b = np.stack(
        [
            ni.map_coordinates(a[..., k], [gy, gx], order=1, mode="constant", cval=1.0)
            for k in range(3)
        ],
        -1,
    ).astype(np.float32)
    u, v = iou(w), iou(b.min(-1) < 0.925)
    return (b, float(v)) if v > u + 0.01 else (a, float(u))


class LoangMau:
    @classmethod
    def INPUT_TYPES(s):
        return {
            "required": {
                "anh": ("IMAGE",),
                "dat_set": ("IMAGE",),
                "co_vien": ("INT", {"default": 4, "min": 0, "max": 32}),
            }
        }

    RETURN_TYPES, FUNCTION, CATEGORY = ("IMAGE",), "chay", "game-studio"

    def chay(self, anh, dat_set, co_vien):
        out = []
        for a, c in zip(anh.cpu().numpy(), dat_set.cpu().numpy()):
            a, _ = can_khung(a[..., :3], c)
            m = c[..., :3].min(-1) < 0.985
            e = ni.binary_erosion(m, iterations=co_vien) if co_vien else m
            thin = m & ~ni.binary_dilation(
                e, iterations=co_vien + 2
            )  # chi tiết mảnh bị co mất: giữ lõi của nó
            w = a[..., :3].min(-1) > 0.9
            lab, _ = ni.label(w)
            ids = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
            bg = np.isin(lab, ids[ids > 0])
            bg = ni.binary_dilation(bg, iterations=2) & (
                ni.distance_transform_edt(m) < 26
            )  # nền trắng lấn vào trong viền khi Qwen vẽ lệch
            e = e & ~bg
            e = e | (thin & ni.binary_erosion(m) & ~bg)
            if e.any():
                i = ni.distance_transform_edt(~e, return_distances=False, return_indices=True)
                a = a[i[0], i[1]]
            out.append(torch.from_numpy(a.copy()))
        return (torch.stack(out),)


NODE_CLASS_MAPPINGS = {"LoangMau": LoangMau}


class XoayChuan:
    """Hunyuan3D dựng máy bay từ ảnh chụp chéo: mũi quay về +Z hoặc về -X. Tìm trục đối xứng rồi xoay cho mũi luôn về +Z."""

    @classmethod
    def INPUT_TYPES(s):
        return {"required": {"mesh": ("MESH",)}}

    RETURN_TYPES, FUNCTION, CATEGORY = ("MESH",), "chay", "game-studio"

    def chay(self, mesh):
        v = mesh.vertices[0].float().cpu().numpy()
        c = (v.min(0) + v.max(0)) / 2
        p = v - c
        s = np.abs(p).max()
        n = 48
        g = np.rint((p / s + 1) / 2 * (n - 1)).astype(int)
        o = np.zeros((n, n, n), bool)
        o[g[:, 0], g[:, 1], g[:, 2]] = True
        o = ni.binary_dilation(o)
        lx, lz = (o ^ o[::-1]).mean(), (o ^ o[:, :, ::-1]).mean()
        print(
            f"[XoayChuan] lệch đối xứng x={lx:.4f} z={lz:.4f} ->",
            "xoay 90" if lz < lx else "giữ nguyên",
            flush=True,
        )
        if lz < lx:
            m = copy.copy(mesh)
            q = mesh.vertices.clone()
            q[..., 0], q[..., 2] = mesh.vertices[..., 2], -mesh.vertices[..., 0]
            m.vertices = q
            mesh = m
        return (mesh,)


NODE_CLASS_MAPPINGS["XoayChuan"] = XoayChuan
