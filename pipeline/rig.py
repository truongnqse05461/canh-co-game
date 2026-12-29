"""Blender: gắn khung 11 xương cho nhân vật T-pose và tạo 3 chuyển động (Idle, Wave, Fly).

Chạy: blender -b --factory-startup -P pipeline/rig.py -- vào.glb ra.glb
Nhân vật được đưa về chiều cao 1, chân ở z = 0, mặt nhìn theo -Y.
"""

import math
import sys
from dataclasses import dataclass

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

FPS = 24
AXIS_X = Vector((1, 0, 0))
AXIS_Y = Vector((0, 1, 0))
AXIS_Z = Vector((0, 0, 1))


@dataclass
class Body:
    """Các số đo cơ thể để đặt khớp, theo chiều cao 1."""

    reach: float
    arm_z: float
    arm_y: float
    torso: float
    hip: float


def import_mesh(path):
    """Nhập GLB, gộp thành một lưới, bỏ mọi thứ khác."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [item for item in bpy.data.objects if item.type == "MESH"]
    bpy.context.view_layer.objects.active = meshes[0]
    for item in meshes:
        item.select_set(True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    character = bpy.context.view_layer.objects.active
    character.parent = None
    for item in list(bpy.data.objects):
        if item != character:
            bpy.data.objects.remove(item)
    bpy.ops.object.select_all(action="DESELECT")
    character.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return character


def largest_part(mesh):
    """Khối đỉnh nối liền lớn nhất."""
    remaining = set(mesh.verts)
    best = []
    while remaining:
        stack = [remaining.pop()]
        part = []
        while stack:
            vertex = stack.pop()
            part.append(vertex)
            for edge in vertex.link_edges:
                neighbor = edge.other_vert(vertex)
                if neighbor in remaining:
                    remaining.remove(neighbor)
                    stack.append(neighbor)
        best = max(best, part, key=len)
    return set(best)


def remove_base_plate(mesh):
    """Hunyuan3D đôi khi thêm một tấm nền dưới chân: cắt bỏ rồi giữ khối lớn nhất."""
    heights = [vertex.co.z for vertex in mesh.verts]
    floor = min(heights)
    height = max(heights) - floor
    center_x = sum(vertex.co.x for vertex in mesh.verts) / len(mesh.verts)

    def side_distance(vertex):
        return abs(vertex.co.x - center_x) / height

    feet = [vertex for vertex in mesh.verts if vertex.co.z < floor + 0.15 * height]
    if max(side_distance(vertex) for vertex in feet) <= 0.42:
        return
    belly = [
        vertex
        for vertex in mesh.verts
        if floor + 0.3 * height < vertex.co.z < floor + 0.45 * height
    ]
    center_y = sum(vertex.co.y for vertex in belly) / len(belly)

    def distance(vertex):
        return max(side_distance(vertex), abs(vertex.co.y - center_y) / height)

    lower = [vertex for vertex in mesh.verts if vertex.co.z < floor + 0.3 * height]
    plate = [vertex for vertex in lower if distance(vertex) > 0.21]
    inner_heights = sorted(vertex.co.z for vertex in plate if distance(vertex) < 0.27)
    cut_z = inner_heights[int(len(inner_heights) * 0.85)] + 0.018 * height
    below = [vertex for vertex in mesh.verts if vertex.co.z < cut_z]
    bmesh.ops.delete(mesh, geom=list({*plate, *below}), context="VERTS")
    kept = largest_part(mesh)
    dropped = [vertex for vertex in mesh.verts if vertex not in kept]
    bmesh.ops.delete(mesh, geom=dropped, context="VERTS")
    print("CẮT NỀN", len(plate), "đỉnh, mức", round((cut_z - floor) / height, 3))


def clean_mesh(character):
    """Hàn đỉnh bị tách theo UV, cắt tấm nền, đưa về chiều cao 1."""
    mesh = bmesh.new()
    mesh.from_mesh(character.data)
    bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=1e-5)
    remove_base_plate(mesh)
    mesh.to_mesh(character.data)
    mesh.free()
    points = [vertex.co.copy() for vertex in character.data.vertices]
    low = Vector([min(point[i] for point in points) for i in range(3)])
    high = Vector([max(point[i] for point in points) for i in range(3)])
    to_origin = Matrix.Translation((-(low.x + high.x) / 2, -(low.y + high.y) / 2, -low.z))
    character.data.transform(Matrix.Scale(1 / (high.z - low.z), 4) @ to_origin)


def measure_body(character):
    points = [vertex.co.copy() for vertex in character.data.vertices]
    reach = max(abs(point.x) for point in points)
    hands = [point for point in points if abs(point.x) > reach * 0.88]
    arm_z = sum(point.z for point in hands) / len(hands)
    arm_y = sum(point.y for point in hands) / len(hands)
    # Bề rộng thân đo ngay dưới cánh tay, để đặt khớp vai và hông
    sides = [abs(point.x) for point in points if arm_z - 0.2 < point.z < arm_z - 0.1]
    sides = sorted(sides or [reach * 0.4])
    torso = min(sides[int(len(sides) * 0.9)], reach * 0.6)
    body = Body(reach, arm_z, arm_y, torso, hip=max(0.12, arm_z * 0.45))
    print(
        f"ĐO sải tay {body.reach:.3f}, vai cao {body.arm_z:.3f},",
        f"thân rộng {body.torso:.3f}, hông cao {body.hip:.3f}",
    )
    return body


def create_armature(body):
    armature = bpy.data.objects.new("Rig", bpy.data.armatures.new("Rig"))
    bpy.context.collection.objects.link(armature)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.mode_set(mode="EDIT")
    bones = armature.data.edit_bones

    def add_bone(name, head, tail, parent=None):
        bone = bones.new(name)
        bone.head, bone.tail = head, tail
        bone.parent = bones.get(parent) if parent else None

    hip, arm_y, arm_z = body.hip, body.arm_y, body.arm_z
    waist = hip + (arm_z - hip) * 0.45
    shoulder = body.torso * 0.8
    elbow = shoulder + (body.reach - shoulder) * 0.5
    leg = body.torso * 0.5
    add_bone("Hips", (0, 0, hip), (0, 0, waist))
    add_bone("Chest", (0, 0, waist), (0, 0, arm_z + 0.03), "Hips")
    add_bone("Head", (0, 0, arm_z + 0.05), (0, 0, 0.97), "Chest")
    for side, sign in (("L", 1), ("R", -1)):
        shoulder_point = (sign * shoulder, arm_y, arm_z)
        elbow_point = (sign * elbow, arm_y, arm_z)
        hand_point = (sign * body.reach * 0.97, arm_y, arm_z)
        add_bone("Arm" + side, shoulder_point, elbow_point, "Chest")
        add_bone("Fore" + side, elbow_point, hand_point, "Arm" + side)
        knee_point = (sign * leg, 0, hip * 0.5)
        add_bone("Leg" + side, (sign * leg, 0, hip), knee_point, "Hips")
        add_bone("Foot" + side, knee_point, (sign * leg, 0, 0.02), "Leg" + side)
    bpy.ops.object.mode_set(mode="OBJECT")
    return armature


def distance_to_bone(point, head, tail):
    along = tail - head
    fraction = max(0, min(1, (point - head).dot(along) / along.length_squared))
    return (point - head - along * fraction).length


def is_out_of_reach(name, point, body):
    """Xương không được kéo phần cơ thể không thuộc về nó."""
    side = abs(point.x)
    if name.startswith(("Arm", "Fore")) and side < body.torso * 0.75:
        return True
    if name == "Head":
        return point.z < body.arm_z + 0.02
    return name.startswith(("Leg", "Foot")) and point.z > body.hip * 1.15


def assign_weights_by_distance(character, armature, body):
    """Tự tính trọng số theo khoảng cách tới đoạn xương, giữ 4 xương gần nhất mỗi đỉnh."""
    character.vertex_groups.clear()
    bones = [
        (bone.name, bone.head_local.copy(), bone.tail_local.copy()) for bone in armature.data.bones
    ]
    groups = {name: character.vertex_groups.new(name=name) for name, _, _ in bones}
    for vertex in character.data.vertices:
        point = vertex.co
        is_head_area = point.z > body.arm_z + 0.14 and abs(point.x) < body.reach * 0.8
        weights = []
        for name, head, tail in bones:
            distance = distance_to_bone(point, head, tail)
            if is_out_of_reach(name, point, body):
                distance += 1
            if name != "Head" and is_head_area:
                distance += 1
            weights.append((1 / (distance + 0.012) ** 5, name))
        strongest = sorted(weights, reverse=True)[:4]
        total = sum(weight for weight, _ in strongest)
        for weight, name in strongest:
            groups[name].add([vertex.index], weight / total, "REPLACE")


def bind_skin(character, armature, body):
    bpy.ops.object.select_all(action="DESELECT")
    character.select_set(True)
    armature.select_set(True)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    vertices = character.data.vertices
    unbound = sum(1 for vertex in vertices if sum(group.weight for group in vertex.groups) < 0.5)
    method = "bone heat"
    # Lưới hở làm bone heat thất bại
    if unbound > len(vertices) * 0.01:
        method = "khoảng cách"
        assign_weights_by_distance(character, armature, body)
    print("GẮN DA", method, "đỉnh chưa gán:", unbound, "/", len(vertices))


def turn(axis, degrees):
    return Quaternion(axis, math.radians(degrees))


def wave(time, cycles=1, phase=0):
    return math.sin(math.tau * (time * cycles + phase))


# Mỗi hàm nhận thời gian từ 0 đến 1, trả về góc xoay từng xương và độ nhún "up"
def pose_idle(time):
    sway = wave(time)
    return {
        "up": 0.008 * sway,
        "Chest": turn(AXIS_X, 2 * sway),
        "Head": turn(AXIS_Z, 7 * wave(time, 1, 0.2)) @ turn(AXIS_Y, 3 * sway),
        "ArmL": turn(AXIS_Y, 58 + 4 * sway),
        "ArmR": turn(AXIS_Y, -58 - 4 * sway),
        "ForeL": turn(AXIS_Y, 14),
        "ForeR": turn(AXIS_Y, -14),
    }


def pose_wave(time):
    return {
        "up": 0.02 * abs(wave(time, 2)),
        "Head": turn(AXIS_Y, -7 + 4 * wave(time, 2)),
        "Chest": turn(AXIS_Y, -3),
        "ArmL": turn(AXIS_Y, 56),
        "ForeL": turn(AXIS_Y, 14),
        "ArmR": turn(AXIS_Y, 38 + 8 * wave(time)),
        "ForeR": turn(AXIS_Y, 26 + 28 * wave(time, 3)),
    }


def pose_fly(time):
    sway = wave(time)
    return {
        "up": 0.006 * wave(time, 2),
        "Chest": turn(AXIS_X, 5 + 2 * sway),
        "Head": turn(AXIS_X, -4) @ turn(AXIS_Z, 5 * sway),
        "ArmL": turn(AXIS_Z, -58) @ turn(AXIS_Y, 22 + 2 * sway),
        "ForeL": turn(AXIS_Z, -24),
        "ArmR": turn(AXIS_Z, 58) @ turn(AXIS_Y, -22 + 2 * sway),
        "ForeR": turn(AXIS_Z, 24),
        "LegL": turn(AXIS_X, -78),
        "LegR": turn(AXIS_X, -78),
    }


def add_animation(armature, name, seconds, make_pose):
    action = bpy.data.actions.new(name)
    armature.animation_data.action = action
    frame_count = int(seconds * FPS)
    for frame in range(0, frame_count + 1, 2):
        pose = make_pose(frame / frame_count)
        for bone in armature.pose.bones:
            bone.rotation_mode = "QUATERNION"
            # Góc xoay cho theo trục của nhân vật, đổi sang trục riêng của xương
            rest = bone.bone.matrix_local.to_quaternion()
            rotation = pose.get(bone.name, Quaternion())
            bone.rotation_quaternion = rest.inverted() @ rotation @ rest
            bone.keyframe_insert("rotation_quaternion", frame=frame)
        hips = armature.pose.bones["Hips"]
        hips.location = (0, pose["up"], 0)
        hips.keyframe_insert("location", frame=frame)
    track = armature.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, action)
    armature.animation_data.action = None


def main():
    source, target = sys.argv[sys.argv.index("--") + 1 :][:2]
    character = import_mesh(source)
    clean_mesh(character)
    body = measure_body(character)
    armature = create_armature(body)
    bind_skin(character, armature, body)
    armature.animation_data_create()
    bpy.context.scene.render.fps = FPS
    add_animation(armature, "Idle", 3, pose_idle)
    add_animation(armature, "Wave", 2.4, pose_wave)
    add_animation(armature, "Fly", 1.6, pose_fly)
    bpy.ops.export_scene.gltf(
        filepath=target,
        export_format="GLB",
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_image_format="WEBP",
        export_image_quality=88,
    )
    print("XONG", target, len(character.data.polygons), "mặt")


main()
