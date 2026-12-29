"""Blender: gắn khung xương 11 xương cho nhân vật T-pose và tạo 3 animation (Idle, Wave, Fly).
Chạy: blender -b --factory-startup -P pipeline/rig.py -- vào.glb ra.glb"""

import bmesh, bpy, sys, math
from mathutils import Matrix, Quaternion, Vector

src, dst = sys.argv[sys.argv.index("--") + 1 :][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ms = [o for o in bpy.data.objects if o.type == "MESH"]
bpy.context.view_layer.objects.active = ms[0]
for o in ms:
    o.select_set(True)
if len(ms) > 1:
    bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
ob.parent = None
for o in list(bpy.data.objects):
    if o != ob:
        bpy.data.objects.remove(o)
bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bm = bmesh.new()
bm.from_mesh(ob.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
zs = [v.co.z for v in bm.verts]
z0, H = min(zs), max(zs) - min(zs)
cx = sum(v.co.x for v in bm.verts) / len(bm.verts)
r = lambda v: abs(v.co.x - cx) / H
if (
    max(r(v) for v in bm.verts if v.co.z < z0 + 0.15 * H) > 0.42
):  # Hunyuan3D đôi khi thêm một tấm nền dưới chân: cắt bỏ rồi giữ khối lớn nhất
    up = [v for v in bm.verts if z0 + 0.3 * H < v.co.z < z0 + 0.45 * H]
    cy = sum(v.co.y for v in up) / len(up)
    bad = [v for v in bm.verts if v.co.z < z0 + 0.3 * H and max(r(v), abs(v.co.y - cy) / H) > 0.21]
    zc = sorted(v.co.z for v in bad if max(r(v), abs(v.co.y - cy) / H) < 0.27)
    zc = zc[int(len(zc) * 0.85)] + 0.018 * H
    bmesh.ops.delete(bm, geom=list({*bad, *(v for v in bm.verts if v.co.z < zc)}), context="VERTS")
    left, best = set(bm.verts), []
    while left:
        st = [left.pop()]
        c = []
        while st:
            v = st.pop()
            c.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in left:
                    left.remove(w)
                    st.append(w)
        best = max(best, c, key=len)
    keep = set(best)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context="VERTS")
    print("CAT NEN", len(bad), "đỉnh, mức", round((zc - z0) / H, 3))
bm.to_mesh(ob.data)
bm.free()  # hàn đỉnh bị tách theo UV
co = [v.co.copy() for v in ob.data.vertices]
lo = Vector([min(c[i] for c in co) for i in range(3)])
hi = Vector([max(c[i] for c in co) for i in range(3)])
k = 1 / (hi.z - lo.z)
ob.data.transform(
    Matrix.Scale(k, 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
)
co = [v.co.copy() for v in ob.data.vertices]
W = max(abs(c.x) for c in co)
tip = [c for c in co if abs(c.x) > W * 0.88]
az = sum(c.z for c in tip) / len(tip)
ay = sum(c.y for c in tip) / len(tip)
# Bề rộng thân đo ngay dưới cánh tay, để đặt khớp vai và hông
body = [abs(c.x) for c in co if az - 0.2 < c.z < az - 0.1] or [W * 0.4]
tw = min(sorted(body)[int(len(body) * 0.9)], W * 0.6)
hip = max(0.12, az * 0.45)
print("DO", dict(rong=round(W, 3), tay=round(az, 3), than=round(tw, 3), hong=round(hip, 3)))
arm = bpy.data.objects.new("Rig", bpy.data.armatures.new("Rig"))
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
E = arm.data.edit_bones


def bone(n, a, b, p=None):
    e = E.new(n)
    e.head, e.tail = a, b
    e.parent = E.get(p) if p else None


bone("Hips", (0, 0, hip), (0, 0, hip + (az - hip) * 0.45))
bone("Chest", (0, 0, hip + (az - hip) * 0.45), (0, 0, az + 0.03), "Hips")
bone("Head", (0, 0, az + 0.05), (0, 0, 0.97), "Chest")
for s, x in (("L", 1), ("R", -1)):
    sh, el = tw * 0.8, tw * 0.8 + (W - tw * 0.8) * 0.5
    bone("Arm" + s, (x * sh, ay, az), (x * el, ay, az), "Chest")
    bone("Fore" + s, (x * el, ay, az), (x * W * 0.97, ay, az), "Arm" + s)
    bone("Leg" + s, (x * tw * 0.5, 0, hip), (x * tw * 0.5, 0, hip * 0.5), "Hips")
    bone("Foot" + s, (x * tw * 0.5, 0, hip * 0.5), (x * tw * 0.5, 0, 0.02), "Leg" + s)
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
un = sum(1 for v in ob.data.vertices if sum(g.weight for g in v.groups) < 0.5)
how = "bone heat"
if (
    un > len(co) * 0.01
):  # bone heat thất bại (lưới hở): tự tính trọng số theo khoảng cách tới đoạn xương
    how = "khoảng cách"
    ob.vertex_groups.clear()
    B = [(b.name, b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones]
    G = {n: ob.vertex_groups.new(name=n) for n, _, _ in B}
    for v in ob.data.vertices:
        w = []
        for n, a, b in B:
            d = b - a
            t = max(0, min(1, (v.co - a).dot(d) / d.length_squared))
            q = (v.co - a - d * t).length
            if (
                n[:3] in ("Arm", "For")
                and abs(v.co.x) < tw * 0.75
                or n == "Head"
                and v.co.z < az + 0.02
                or n[:3] in ("Leg", "Foo")
                and v.co.z > hip * 1.15
            ):
                q += 1
            if n != "Head" and v.co.z > az + 0.14 and abs(v.co.x) < W * 0.8:
                q += 1
            w.append((1 / (q + 0.012) ** 5, n))
        w = sorted(w, reverse=True)[:4]
        s = sum(x for x, _ in w)
        for x, n in w:
            G[n].add([v.index], x / s, "REPLACE")
print("SKIN", how, "đỉnh chưa gán:", un, "/", len(co))
arm.animation_data_create()
FPS = 24
bpy.context.scene.render.fps = FPS
Y, X, Z = Vector((0, 1, 0)), Vector((1, 0, 0)), Vector((0, 0, 1))
R = lambda ax, d: Quaternion(ax, math.radians(d))


def act(name, sec, f):
    a = bpy.data.actions.new(name)
    arm.animation_data.action = a
    nf = int(sec * FPS)
    for i in range(0, nf + 1, 2):
        P = f(i / nf)
        for pb in arm.pose.bones:
            pb.rotation_mode = "QUATERNION"
            B = pb.bone.matrix_local.to_quaternion()
            pb.rotation_quaternion = B.inverted() @ P.get(pb.name, Quaternion()) @ B
            pb.keyframe_insert("rotation_quaternion", frame=i)
        h = arm.pose.bones["Hips"]
        h.location = (0, P.get("up", 0), 0)
        h.keyframe_insert("location", frame=i)
    t = arm.animation_data.nla_tracks.new()
    t.name = name
    t.strips.new(name, 0, a)
    arm.animation_data.action = None


sn = lambda t, k=1, p=0: math.sin(math.tau * (t * k + p))
act(
    "Idle",
    3,
    lambda t: {
        "up": 0.008 * sn(t),
        "Chest": R(X, 2 * sn(t)),
        "Head": R(Z, 7 * sn(t, 1, 0.2)) @ R(Y, 3 * sn(t)),
        "ArmL": R(Y, 58 + 4 * sn(t)),
        "ArmR": R(Y, -58 - 4 * sn(t)),
        "ForeL": R(Y, 14),
        "ForeR": R(Y, -14),
    },
)
act(
    "Wave",
    2.4,
    lambda t: {
        "up": 0.02 * abs(sn(t, 2)),
        "Head": R(Y, -7 + 4 * sn(t, 2)),
        "Chest": R(Y, -3),
        "ArmL": R(Y, 56),
        "ForeL": R(Y, 14),
        "ArmR": R(Y, 38 + 8 * sn(t, 1)),
        "ForeR": R(Y, 26 + 28 * sn(t, 3)),
    },
)
act(
    "Fly",
    1.6,
    lambda t: {
        "up": 0.006 * sn(t, 2),
        "Chest": R(X, 5 + 2 * sn(t)),
        "Head": R(X, -4) @ R(Z, 5 * sn(t)),
        "ArmL": R(Z, -58) @ R(Y, 22 + 2 * sn(t)),
        "ForeL": R(Z, -24),
        "ArmR": R(Z, 58) @ R(Y, -22 + 2 * sn(t)),
        "ForeR": R(Z, 24),
        "LegL": R(X, -78),
        "LegR": R(X, -78),
    },
)
bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format="GLB",
    export_animations=True,
    export_animation_mode="NLA_TRACKS",
    export_image_format="WEBP",
    export_image_quality=88,
)
print("RA", dst, len(ob.data.polygons), "mặt")
