"""Node ComfyUI: kéo màu của vật ra ngoài viền để nền trắng không lem vào texture khi nướng."""
import copy

import numpy as np
import torch
from scipy import ndimage as ni


class LoangMau:
    @classmethod
    def INPUT_TYPES(s): return {"required": {"anh": ("IMAGE",), "dat_set": ("IMAGE",), "co_vien": ("INT", {"default": 4, "min": 0, "max": 32})}}
    RETURN_TYPES, FUNCTION, CATEGORY = ("IMAGE",), "chay", "game-studio"

    def chay(self, anh, dat_set, co_vien):
        out = []
        for a, c in zip(anh.cpu().numpy(), dat_set.cpu().numpy()):
            m = c[..., :3].min(-1) < 0.985
            e = ni.binary_erosion(m, iterations=co_vien) if co_vien else m
            thin = m & ~ni.binary_dilation(e, iterations=co_vien + 2)  # chi tiết mảnh bị co mất: giữ lõi của nó
            w = a[..., :3].min(-1) > 0.9; lab, _ = ni.label(w); ids = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); bg = np.isin(lab, ids[ids > 0])
            bg = ni.binary_dilation(bg, iterations=2) & (ni.distance_transform_edt(m) < 26)  # nền trắng lấn vào trong viền khi Qwen vẽ lệch
            e = e & ~bg
            e = e | (thin & ni.binary_erosion(m) & ~bg)
            if e.any(): i = ni.distance_transform_edt(~e, return_distances=False, return_indices=True); a = a[i[0], i[1]]
            out.append(torch.from_numpy(a.copy()))
        return (torch.stack(out),)


NODE_CLASS_MAPPINGS = {"LoangMau": LoangMau}


class XoayChuan:
    """Hunyuan3D dựng máy bay từ ảnh chụp chéo: mũi quay về +Z hoặc về -X. Tìm trục đối xứng rồi xoay cho mũi luôn về +Z."""
    @classmethod
    def INPUT_TYPES(s): return {"required": {"mesh": ("MESH",)}}
    RETURN_TYPES, FUNCTION, CATEGORY = ("MESH",), "chay", "game-studio"

    def chay(self, mesh):
        v = mesh.vertices[0].float().cpu().numpy(); c = (v.min(0) + v.max(0)) / 2; p = v - c; s = np.abs(p).max(); n = 48; g = np.rint((p / s + 1) / 2 * (n - 1)).astype(int)
        o = np.zeros((n, n, n), bool); o[g[:, 0], g[:, 1], g[:, 2]] = True; o = ni.binary_dilation(o); lx, lz = (o ^ o[::-1]).mean(), (o ^ o[:, :, ::-1]).mean()
        print(f"[XoayChuan] lệch đối xứng x={lx:.4f} z={lz:.4f} ->", "xoay 90" if lz < lx else "giữ nguyên", flush=True)
        if lz < lx:
            m = copy.copy(mesh); q = mesh.vertices.clone(); q[..., 0], q[..., 2] = mesh.vertices[..., 2], -mesh.vertices[..., 0]; m.vertices = q; mesh = m
        return (mesh,)


NODE_CLASS_MAPPINGS["XoayChuan"] = XoayChuan
