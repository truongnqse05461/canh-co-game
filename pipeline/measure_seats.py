"""Đo mũi và lỗ buồng lái của từng máy bay từ lưới GLB, ghi pipeline/meta.json.

Đơn vị: cạnh dài nhất của máy bay = 1, gốc ở tâm hộp bao.
"""

import json
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
META_FILE = ROOT / "pipeline/meta.json"
# Bản đồ độ cao có GRID x GRID ô, trải từ -0.5 đến 0.5
GRID = 121
MIDDLE = GRID // 2
SAMPLE_COUNT = 900000
# Ô không có điểm nào của máy bay
EMPTY = -9.0

COMPONENT_TYPES = {5126: "<f4", 5125: "<u4", 5123: "<u2"}
COMPONENT_COUNTS = {"SCALAR": 1, "VEC3": 3}


def load_mesh(file):
    """Đỉnh (đã đưa về tâm và chia theo cạnh dài nhất) và mặt của file GLB."""
    data = file.read_bytes()
    json_length = struct.unpack("<I", data[12:16])[0]
    header = json.loads(data[20 : 20 + json_length])
    binary = data[28 + json_length :]

    def read_accessor(index):
        accessor = header["accessors"][index]
        view = header["bufferViews"][accessor["bufferView"]]
        width = COMPONENT_COUNTS[accessor["type"]]
        offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        dtype = COMPONENT_TYPES[accessor["componentType"]]
        return np.frombuffer(binary, dtype, accessor["count"] * width, offset).reshape(-1, width)

    vertex_parts = []
    face_parts = []
    vertex_count = 0
    for mesh in header["meshes"]:
        for primitive in mesh["primitives"]:
            part = read_accessor(primitive["attributes"]["POSITION"])
            vertex_parts.append(part)
            face_parts.append(read_accessor(primitive["indices"]).reshape(-1, 3) + vertex_count)
            vertex_count += len(part)
    vertices = np.concatenate(vertex_parts).astype(float)
    low, high = vertices.min(0), vertices.max(0)
    return (vertices - (low + high) / 2) / (high - low).max(), np.concatenate(face_parts)


def height_map(vertices, faces):
    """Độ cao nhìn từ trên xuống, ô [z, x]. Rải điểm ngẫu nhiên đều trên bề mặt."""
    rng = np.random.default_rng(0)
    triangles = vertices[faces]
    edge_a = triangles[:, 1] - triangles[:, 0]
    edge_b = triangles[:, 2] - triangles[:, 0]
    areas = np.linalg.norm(np.cross(edge_a, edge_b), axis=1)
    picked = rng.choice(len(faces), SAMPLE_COUNT, p=areas / areas.sum())
    weight_a, weight_b = rng.random((2, len(picked), 1))
    outside = weight_a + weight_b > 1
    weight_a[outside] = 1 - weight_a[outside]
    weight_b[outside] = 1 - weight_b[outside]
    points = triangles[picked, 0] + weight_a * edge_a[picked] + weight_b * edge_b[picked]
    heights = np.full((GRID, GRID), EMPTY)
    cells = np.rint((points[:, [2, 0]] + 0.5) * (GRID - 1)).astype(int)
    np.maximum.at(heights, (cells[:, 0], cells[:, 1]), points[:, 1])
    return heights


def find_cockpit(heights, line):
    """Đáy lỗ: thấp hơn hẳn cả phía trước lẫn phía sau và hai bên. Trả về độ sâu, vị trí."""
    solid = np.where(line > -1)[0]
    first, last = solid[0], solid[-1]
    best_depth, best_row = None, None
    for row in range(first + 6, last - 5):
        across = heights[row, MIDDLE - 16 : MIDDLE + 17]
        walls = (
            line[max(first, row - 22) : row].max(),
            line[row : min(last, row + 22) + 1].max(),
            across[:16].max(),
            across[17:].max(),
        )
        depth = min(walls) - line[row]
        if best_depth is None or depth > best_depth:
            best_depth, best_row = depth, row
    return best_depth, best_row


def spread(profile, start, level):
    """Mở rộng hai phía từ start chừng nào còn thấp hơn level."""
    low = high = start
    while profile[low - 1] < level and low > 1:
        low -= 1
    while profile[high + 1] < level and high < GRID - 2:
        high += 1
    return low, high


def measure(file):
    vertices, faces = load_mesh(file)
    heights = height_map(vertices, faces)
    # Độ cao dọc thân, bỏ qua vây mảnh ở giữa
    line = np.minimum.reduce(
        [np.maximum(heights[:, MIDDLE - i], heights[:, MIDDLE + i]) for i in (0, 2, 4)]
    )
    depth, row = find_cockpit(heights, line)
    rim = line[row] + depth
    half_level = line[row] + depth * 0.5
    back, front = spread(line, row, half_level)
    center = (back + front) // 2
    left, right = spread(heights[center], MIDDLE, half_level)
    width = (right - left) / (GRID - 1)
    length = (front - back) / (GRID - 1)
    center_z = np.linspace(-0.5, 0.5, GRID)[center]

    spine = vertices[np.abs(vertices[:, 0]) < 0.06]
    nose_z = spine[:, 2].max()
    nose_tip = spine[spine[:, 2] > nose_z - 0.02]
    pilot_scale = float(np.clip(min(width, length) / 0.29, 0.30, 0.44))
    meta = {
        "nose": [0, round(float(nose_tip[:, 1].mean()), 3), round(float(nose_z), 3)],
        "seat": [0, round(float(rim - 0.38 * pilot_scale), 3), round(float(center_z - 0.02), 3)],
        "pilotScale": round(pilot_scale, 3),
        "prop": 0.17,
    }
    summary = f"lỗ sâu {depth:.3f}, rộng {width:.3f}, dài {length:.3f}, mép cao {rim:.3f}"
    return meta, summary


def main():
    all_meta = json.loads(META_FILE.read_text(encoding="utf8")) if META_FILE.exists() else {}
    for file in sorted((ROOT / "work/glb").glob("plane_*.glb")):
        meta, summary = measure(file)
        previous = all_meta.get(file.stem, {})
        # "override": số sửa tay, luôn thắng số đo
        all_meta[file.stem] = {**previous, **meta, **previous.get("override", {})}
        print(file.stem, meta, summary)
    META_FILE.write_text(json.dumps(all_meta, indent=1), encoding="utf8")


if __name__ == "__main__":
    main()
