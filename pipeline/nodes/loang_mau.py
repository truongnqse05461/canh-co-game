"""Node ComfyUI: kéo màu của vật ra ngoài viền để nền trắng không lem vào texture khi nướng."""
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
