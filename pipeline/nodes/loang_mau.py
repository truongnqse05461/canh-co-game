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
            m = c[..., :3].min(-1) < 0.985; m = ni.binary_fill_holes(m) if m.any() else m
            e = ni.binary_erosion(m, iterations=co_vien) if co_vien else m
            thin = m & ~ni.binary_dilation(e, iterations=co_vien + 2)  # chi tiết mảnh bị co mất: giữ lõi của nó
            bg = a[..., :3].min(-1) > 0.93
            e = e | (thin & ni.binary_erosion(m) & ~bg)
            if e.any(): i = ni.distance_transform_edt(~e, return_distances=False, return_indices=True); a = a[i[0], i[1]]
            out.append(torch.from_numpy(a.copy()))
        return (torch.stack(out),)


NODE_CLASS_MAPPINGS = {"LoangMau": LoangMau}
