"""Node ComfyUI tự viết: sửa ảnh tô màu trước khi nướng texture, và xoay máy bay về đúng hướng."""

import copy

import numpy as np
import torch
from scipy import ndimage

# Điểm ảnh sáng hơn mức này là nền trắng: ảnh dựng từ lưới có nền trắng tuyệt đối, ảnh Qwen tô thì không
MESH_WHITE = 0.985
PAINT_WHITE = 0.925
VOXELS = 48


def bounding_box(mask):
    rows = np.where(mask.any(1))[0]
    columns = np.where(mask.any(0))[0]
    return rows[0], rows[-1], columns[0], columns[-1]


def fit_to_mesh(painted, render):
    """Co giãn ảnh tô cho khung bao trùng khung bao của lưới, chỉ khi như vậy khớp hơn.

    Qwen hay vẽ vật to, nhỏ hơn hoặc lệch vài phần trăm. Trả về ảnh và độ khớp (IoU).
    """
    mesh_mask = render[..., :3].min(-1) < MESH_WHITE
    paint_mask = ndimage.binary_opening(painted[..., :3].min(-1) < PAINT_WHITE, iterations=1)
    if not mesh_mask.any() or not paint_mask.any():
        return painted, 0.0

    def overlap(mask):
        return (mask & mesh_mask).sum() / max(1, (mask | mesh_mask).sum())

    top, bottom, left, right = bounding_box(mesh_mask)
    paint_top, paint_bottom, paint_left, paint_right = bounding_box(paint_mask)
    height, width = mesh_mask.shape
    paint_height = paint_bottom - paint_top
    paint_width = paint_right - paint_left
    grid = np.meshgrid(
        paint_top + (np.arange(height) - top) * paint_height / max(1, bottom - top),
        paint_left + (np.arange(width) - left) * paint_width / max(1, right - left),
        indexing="ij",
    )
    channels = [
        ndimage.map_coordinates(painted[..., i], grid, order=1, mode="constant", cval=1.0)
        for i in range(3)
    ]
    fitted = np.stack(channels, -1).astype(np.float32)
    before = overlap(paint_mask)
    after = overlap(fitted.min(-1) < PAINT_WHITE)
    if after > before + 0.01:
        return fitted, float(after)
    return painted, float(before)


def border_background(painted):
    """Vùng trắng nối liền với mép ảnh."""
    labels, _ = ndimage.label(painted[..., :3].min(-1) > 0.9)
    border = np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]])
    border_labels = np.unique(border)
    return np.isin(labels, border_labels[border_labels > 0])


def bleed_color(painted, render, edge_shrink):
    """Kéo màu của vật ra ngoài viền để nền trắng không lem vào texture khi nướng."""
    painted, _ = fit_to_mesh(painted[..., :3], render)
    mask = render[..., :3].min(-1) < MESH_WHITE
    core = ndimage.binary_erosion(mask, iterations=edge_shrink) if edge_shrink else mask
    # Chi tiết mảnh bị co mất: giữ lõi của nó
    thin = mask & ~ndimage.binary_dilation(core, iterations=edge_shrink + 2)
    # Nền trắng lấn vào trong viền khi Qwen vẽ lệch
    near_edge = ndimage.distance_transform_edt(mask) < 26
    background = ndimage.binary_dilation(border_background(painted), iterations=2) & near_edge
    source = core & ~background
    source = source | (thin & ndimage.binary_erosion(mask) & ~background)
    if source.any():
        rows, columns = ndimage.distance_transform_edt(
            ~source, return_distances=False, return_indices=True
        )
        painted = painted[rows, columns]
    return painted


class ColorBleed:
    RETURN_TYPES = ("IMAGE",)
    FUNCTION = "execute"
    CATEGORY = "game-studio"

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE",),
                "mesh_render": ("IMAGE",),
                "edge_shrink": ("INT", {"default": 4, "min": 0, "max": 32}),
            }
        }

    def execute(self, image, mesh_render, edge_shrink):
        views = [
            torch.from_numpy(bleed_color(painted, render, edge_shrink).copy())
            for painted, render in zip(image.cpu().numpy(), mesh_render.cpu().numpy())
        ]
        return (torch.stack(views),)


def voxelize(vertices):
    center = (vertices.min(0) + vertices.max(0)) / 2
    offsets = vertices - center
    extent = np.abs(offsets).max()
    cells = np.rint((offsets / extent + 1) / 2 * (VOXELS - 1)).astype(int)
    grid = np.zeros((VOXELS, VOXELS, VOXELS), bool)
    grid[cells[:, 0], cells[:, 1], cells[:, 2]] = True
    return ndimage.binary_dilation(grid)


class AlignForward:
    """Hunyuan3D dựng máy bay từ ảnh chụp chéo: mũi quay về +Z hoặc về -X.

    Tìm trục đối xứng rồi xoay cho mũi luôn về +Z.
    """

    RETURN_TYPES = ("MESH",)
    FUNCTION = "execute"
    CATEGORY = "game-studio"

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"mesh": ("MESH",)}}

    def execute(self, mesh):
        grid = voxelize(mesh.vertices[0].float().cpu().numpy())
        asymmetry_x = (grid ^ grid[::-1]).mean()
        asymmetry_z = (grid ^ grid[:, :, ::-1]).mean()
        needs_turn = asymmetry_z < asymmetry_x
        print(
            f"[AlignForward] lệch đối xứng x={asymmetry_x:.4f} z={asymmetry_z:.4f} ->",
            "xoay 90" if needs_turn else "giữ nguyên",
            flush=True,
        )
        if not needs_turn:
            return (mesh,)
        vertices = mesh.vertices.clone()
        vertices[..., 0] = mesh.vertices[..., 2]
        vertices[..., 2] = -mesh.vertices[..., 0]
        turned = copy.copy(mesh)
        turned.vertices = vertices
        return (turned,)


NODE_CLASS_MAPPINGS = {"ColorBleed": ColorBleed, "AlignForward": AlignForward}
