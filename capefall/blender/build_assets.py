"""
Capefall asset builder for Blender 5.3.

Generates every original Capefall character (heroes and villains) as a rigged,
animated blocky avatar-style model wearing its own skin, plus the VFX meshes, straight from
src/shared/CharacterLooks.json (the same file the Roblox game reads).

Run either way:
    blender --background --python blender/build_assets.py
    python blender/build_assets.py            (with `pip install bpy==5.3.*`)

Optional arguments (after `--` when run through blender):
    --only VoltKid,Grimjack    build just these characters
    --no-render                skip the preview renders

Output (blender/out/):
    characters/<Id>.fbx    mesh + armature + all animation takes (import into Roblox)
    characters/<Id>.blend  editable source scene
    previews/<Id>.png      rendered portrait (can be used as the hero icon)
    vfx/<Name>.fbx         VFX meshes for ReplicatedStorage.Assets.VFX
    vfx/vfx.blend          VFX meshes with their animated previews
"""
import json
import math
import os
import sys

import bpy  # must be imported before bmesh / mathutils
import bmesh
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
LOOKS = os.path.join(HERE, "..", "src", "shared", "CharacterLooks.json")
OUT = os.path.join(HERE, "out")
FPS = 30

RARITY_RANK = ["Common", "Rare", "SuperRare", "Epic", "Mythic", "Season", "Legendary", "Chaos", "Cosmo"]
BUILD_WIDTH = {"Slim": 0.94, "Normal": 1.0, "Bulk": 1.12}

MAT_PRIMARY, MAT_SECONDARY, MAT_SKIN, MAT_GLOW, MAT_DARK, MAT_HAIR = range(6)


def hex_rgb(value):
    value = value.lstrip("#")
    srgb = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]  # to linear


def make_material(name, rgb, emission=0.0, metallic=0.0, roughness=0.6):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1.0)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission > 0:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


# --------------------------------------------------------------------------
# Mesh building
# --------------------------------------------------------------------------

class MeshBuilder:
    """Builds one mesh out of primitives, each rigidly weighted to a bone."""

    def __init__(self):
        self.bm = bmesh.new()
        self.deform = self.bm.verts.layers.deform.verify()
        self.groups = []

    def _group(self, bone):
        if bone not in self.groups:
            self.groups.append(bone)
        return self.groups.index(bone)

    def add(self, points, faces, bone, mat, smooth=False):
        gi = self._group(bone)
        verts = []
        for p in points:
            v = self.bm.verts.new(p)
            v[self.deform][gi] = 1.0
            verts.append(v)
        made = []
        for f in faces:
            face = self.bm.faces.new([verts[i] for i in f])
            face.material_index = mat
            face.smooth = smooth
            made.append(face)
        bmesh.ops.recalc_face_normals(self.bm, faces=made)
        return verts

    def box(self, center, size, bone, mat, top=1.0, bottom=1.0, rot=None):
        cx, cy, cz = center
        sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
        pts = []
        for z, k in ((-sz, bottom), (sz, top)):
            for x, y in ((-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy)):
                pts.append(Vector((x * k, y * k, z)))
        if rot is not None:
            pts = [rot @ p for p in pts]
        pts = [p + Vector(center) for p in pts]
        faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        return self.add(pts, faces, bone, mat)

    def sphere(self, center, radius, bone, mat, scale=(1, 1, 1), segments=12, rings=8):
        pts, faces = [], []
        for r in range(rings + 1):
            phi = math.pi * r / rings
            for s in range(segments):
                theta = 2 * math.pi * s / segments
                pts.append(Vector((
                    center[0] + radius * scale[0] * math.sin(phi) * math.cos(theta),
                    center[1] + radius * scale[1] * math.sin(phi) * math.sin(theta),
                    center[2] + radius * scale[2] * math.cos(phi),
                )))
        for r in range(rings):
            for s in range(segments):
                a = r * segments + s
                b = r * segments + (s + 1) % segments
                c = (r + 1) * segments + (s + 1) % segments
                d = (r + 1) * segments + s
                if r == 0:
                    faces.append((a, d, c))
                elif r == rings - 1:
                    faces.append((a, d, b))
                else:
                    faces.append((a, b, c, d))
        verts = self.add(pts, faces, bone, mat, smooth=True)
        bmesh.ops.remove_doubles(self.bm, verts=verts, dist=1e-5)

    def cone(self, base, tip, radius, bone, mat, segments=8):
        base, tip = Vector(base), Vector(tip)
        axis = (tip - base).normalized()
        ref = Vector((1, 0, 0)) if abs(axis.x) < 0.9 else Vector((0, 1, 0))
        u = axis.cross(ref).normalized()
        v = axis.cross(u)
        pts = [base + (u * math.cos(2 * math.pi * i / segments) + v * math.sin(2 * math.pi * i / segments)) * radius
               for i in range(segments)]
        pts.append(tip)
        faces = [(i, (i + 1) % segments, segments) for i in range(segments)]
        faces.append(tuple(range(segments)))
        self.add(pts, faces, bone, mat)

    def prism(self, center, radius, height, bone, mat, segments=12, chamfer=0.05):
        """Upright rounded block (the classic avatar head shape)."""
        cx, cy, cz = center
        levels = [(-height / 2, radius - chamfer), (-height / 2 + chamfer, radius), (height / 2 - chamfer, radius), (height / 2, radius - chamfer)]
        if chamfer <= 0:
            levels = [(-height / 2, radius), (height / 2, radius)]
        pts = []
        for z, r in levels:
            for i in range(segments):
                a = 2 * math.pi * (i + 0.5) / segments
                pts.append(Vector((cx + r * math.cos(a), cy + r * math.sin(a), cz + z)))
        faces = []
        for lv in range(len(levels) - 1):
            for i in range(segments):
                n = (i + 1) % segments
                faces.append((lv * segments + i, lv * segments + n, (lv + 1) * segments + n, (lv + 1) * segments + i))
        faces.append(tuple(range(segments)))
        faces.append(tuple((len(levels) - 1) * segments + i for i in range(segments)))
        self.add(pts, faces, bone, mat)

    def torus(self, center, major, minor, bone, mat, segments=20, sides=6):
        pts, faces = [], []
        for i in range(segments):
            a = 2 * math.pi * i / segments
            for j in range(sides):
                b = 2 * math.pi * j / sides
                r = major + minor * math.cos(b)
                pts.append(Vector((center[0] + r * math.cos(a), center[1] + r * math.sin(a), center[2] + minor * math.sin(b))))
        for i in range(segments):
            for j in range(sides):
                a = i * sides + j
                b = ((i + 1) % segments) * sides + j
                c = ((i + 1) % segments) * sides + (j + 1) % sides
                d = i * sides + (j + 1) % sides
                faces.append((a, b, c, d))
        self.add(pts, faces, bone, mat, smooth=True)

    def sheet(self, rows, bone, mat):
        """rows: list of (left_point, right_point) from top to bottom; double sided strip."""
        pts = []
        for left, right in rows:
            pts += [Vector(left), Vector(right)]
        faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(rows) - 1)]
        self.add(pts, faces, bone, mat)

    def finish(self, name, materials):
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in materials:
            mesh.materials.append(m)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        for g in self.groups:
            obj.vertex_groups.new(name=g)
        return obj


def build_body(look):
    """Returns (MeshBuilder, dims): a blocky, Roblox-avatar-style body (2x2x1 torso,
    1x2x1 limbs, rounded head with a simple face) wearing the character's skin."""
    w = BUILD_WIDTH[look["Build"]]
    acc = set(look["Acc"])
    mb = MeshBuilder()
    S = 0.3  # one "stud"
    tw = 2 * S * w  # torso width
    lw = S * w  # limb width
    sx = tw / 2 + lw / 2  # shoulder x
    hx = lw / 2  # hip x
    front = -S / 2  # y of the front of the body
    head_z, head_r = 1.39, 0.2

    # Torso + skin details (collar, side panels, belt, emblem)
    mb.box((0, 0, 0.99), (tw, S, 0.42), "Chest", MAT_PRIMARY)
    mb.box((0, 0, 0.69), (tw, S, 0.18), "Hips", MAT_PRIMARY)
    mb.box((0, 0, 1.175), (tw * 1.01, S * 1.02, 0.05), "Chest", MAT_SECONDARY)  # collar
    mb.box((0, 0, 0.79), (tw * 1.02, S * 1.04, 0.06), "Hips", MAT_SECONDARY)  # belt
    mb.box((0, front - 0.012, 0.79), (0.09, 0.02, 0.07), "Hips", MAT_GLOW)  # buckle
    for side in (-1, 1):
        mb.box((side * (tw / 2 - 0.04), front - 0.004, 0.99), (0.07, 0.012, 0.32), "Chest", MAT_SECONDARY)
    mb.box((0, front - 0.008, 1.0), (0.15, 0.016, 0.15), "Chest", MAT_GLOW, rot=Matrix.Rotation(math.radians(45), 3, "Y"))
    mb.box((0, front - 0.014, 1.0), (0.08, 0.016, 0.08), "Chest", MAT_SECONDARY, rot=Matrix.Rotation(math.radians(45), 3, "Y"))

    # Head: rounded block with a friendly face
    mb.prism((0, 0, head_z), head_r, 0.36, "Head", MAT_SKIN)
    fy = -head_r - 0.004
    eye_mat = MAT_GLOW if acc & {"Mask", "Hood", "Horns"} else MAT_DARK
    if "Visor" not in acc:
        for side in (-1, 1):
            mb.box((side * 0.07, fy, head_z + 0.045), (0.04, 0.012, 0.07), "Head", eye_mat)
    # Smile: three small blocks forming a curve
    mb.box((0, fy, head_z - 0.075), (0.09, 0.012, 0.022), "Head", MAT_DARK)
    for side in (-1, 1):
        mb.box((side * 0.062, fy, head_z - 0.06), (0.04, 0.012, 0.022), "Head", MAT_DARK, rot=Matrix.Rotation(math.radians(side * -28), 3, "Y"))

    for side, tag in ((-1, "R"), (1, "L")):
        x = side * sx
        mb.box((x, 0, 1.05), (lw, S, 0.3), f"UpperArm.{tag}", MAT_PRIMARY)
        mb.box((x, 0, 1.17), (lw * 1.02, S * 1.02, 0.06), f"UpperArm.{tag}", MAT_SECONDARY)  # shoulder trim
        mb.box((x, 0, 0.94), (lw * 1.03, S * 1.03, 0.04), f"UpperArm.{tag}", MAT_GLOW)  # arm stripe
        mb.box((x, 0, 0.8), (lw, S, 0.2), f"LowerArm.{tag}", MAT_PRIMARY)
        mb.box((x, 0, 0.65), (lw * 1.04, S * 1.04, 0.1), f"Hand.{tag}", MAT_SECONDARY)  # glove
        lx = side * hx
        mb.box((lx, 0, 0.45), (lw * 0.98, S, 0.3), f"UpperLeg.{tag}", MAT_SECONDARY)
        mb.box((lx, 0, 0.31), (lw * 1.01, S * 1.03, 0.035), f"UpperLeg.{tag}", MAT_GLOW)  # knee stripe
        mb.box((lx, 0, 0.21), (lw * 0.98, S, 0.18), f"LowerLeg.{tag}", MAT_SECONDARY)
        mb.box((lx, 0, 0.115), (lw * 1.03, S * 1.04, 0.07), f"LowerLeg.{tag}", MAT_PRIMARY)  # boot cuff
        mb.box((lx, -0.015, 0.04), (lw * 1.0, S * 1.12, 0.08), f"Foot.{tag}", MAT_PRIMARY)

    # ---- hair (blocky, like avatar hair accessories) ----------------------
    hair = look.get("Hair", "None")
    top = head_z + 0.18
    if hair in ("Short", "Spiky", "Long", "Swept"):
        mb.box((0, 0.01, top - 0.02), (0.43, 0.43, 0.1), "Head", MAT_HAIR, top=0.9)
        mb.box((0, head_r + 0.01, head_z + 0.03), (0.42, 0.06, 0.2), "Head", MAT_HAIR)
    if hair == "Spiky":
        for i in range(-2, 3):
            mb.cone((i * 0.08, 0.02 - abs(i) * 0.01, top), (i * 0.11, 0.06, top + 0.17 - abs(i) * 0.02), 0.05, "Head", MAT_HAIR, segments=4)
        mb.cone((0, -0.16, top - 0.02), (0.03, -0.3, top + 0.03), 0.05, "Head", MAT_HAIR, segments=4)
    elif hair == "Mohawk":
        mb.box((0, 0.02, top + 0.06), (0.08, 0.42, 0.2), "Head", MAT_HAIR, top=0.75)
    elif hair == "Long":
        mb.box((0, head_r + 0.02, head_z - 0.22), (0.42, 0.07, 0.56), "Head", MAT_HAIR, bottom=0.85)
        for side in (-1, 1):
            mb.box((side * (head_r + 0.01), 0.07, head_z - 0.08), (0.05, 0.22, 0.4), "Head", MAT_HAIR)
    elif hair == "Swept":
        mb.box((0.05, -0.1, top + 0.03), (0.36, 0.26, 0.09), "Head", MAT_HAIR, rot=Matrix.Rotation(math.radians(14), 3, "X") @ Matrix.Rotation(math.radians(10), 3, "Y"))

    # ---- accessories -----------------------------------------------------
    if "Shoulders" in acc:
        for side, tag in ((-1, "R"), (1, "L")):
            mb.box((side * (sx + 0.01), 0, 1.23), (lw * 1.3, S * 1.3, 0.1), f"UpperArm.{tag}", MAT_SECONDARY, top=0.65)
            mb.box((side * (sx + 0.01), 0, 1.185), (lw * 1.2, S * 1.2, 0.025), f"UpperArm.{tag}", MAT_GLOW)
    if "Visor" in acc:
        mb.box((0, -head_r + 0.02, head_z + 0.045), (0.34, 0.1, 0.07), "Head", MAT_GLOW)
    if "Mask" in acc:
        mb.prism((0, 0, head_z + 0.045), head_r + 0.008, 0.1, "Head", MAT_SECONDARY, chamfer=0.0)
        for side in (-1, 1):
            mb.box((side * 0.07, fy - 0.008, head_z + 0.045), (0.05, 0.012, 0.035), "Head", MAT_GLOW)
    if "Hood" in acc:
        mb.prism((0, 0.03, head_z + 0.03), head_r + 0.035, 0.4, "Head", MAT_SECONDARY)
        mb.box((0, -head_r - 0.012, head_z - 0.005), (0.27, 0.05, 0.25), "Head", MAT_DARK)  # shadowed face opening
        for side in (-1, 1):
            mb.box((side * 0.065, -head_r - 0.04, head_z + 0.04), (0.05, 0.012, 0.03), "Head", MAT_GLOW)
        mb.cone((0, 0.14, top + 0.03), (0, 0.33, head_z + 0.02), 0.08, "Head", MAT_SECONDARY, segments=6)
    if "Horns" in acc:
        for side in (-1, 1):
            mb.cone((side * 0.12, 0, top - 0.02), (side * 0.25, -0.04, top + 0.22), 0.05, "Head", MAT_GLOW)
    if "Halo" in acc:
        mb.torus((0, 0, top + 0.16), 0.16, 0.016, "Head", MAT_GLOW)
    if "Crown" in acc:
        mb.torus((0, 0, top + 0.01), 0.15, 0.022, "Head", MAT_GLOW, segments=12, sides=4)
        for i in range(5):
            a = 2 * math.pi * i / 5 - math.pi / 2
            mb.cone((0.15 * math.cos(a), 0.15 * math.sin(a), top + 0.01), (0.17 * math.cos(a), 0.17 * math.sin(a), top + 0.13), 0.028, "Head", MAT_GLOW, segments=4)
    if "Antenna" in acc:
        mb.cone((-0.09, 0, top - 0.02), (-0.14, 0.02, top + 0.2), 0.014, "Head", MAT_GLOW, segments=5)
        mb.sphere((-0.14, 0.02, top + 0.2), 0.028, "Head", MAT_GLOW, segments=6, rings=4)
    if "Spikes" in acc:
        for i, z in enumerate((1.12, 1.0, 0.88)):
            mb.cone((0, S / 2, z), (0, S / 2 + 0.2 - i * 0.04, z + 0.08), 0.045, "Chest", MAT_GLOW, segments=5)
    if "Cape" in acc:
        half = tw / 2 * 0.92
        mb.box((0, S / 2 - 0.01, 1.18), (tw * 1.04, 0.09, 0.06), "Chest", MAT_SECONDARY)  # collar
        rows = []
        for i in range(6):
            t = i / 5
            rows.append(((-half * (1 + t * 0.35), S / 2 + 0.03 + t * 0.12, 1.18 - t * 0.95), (half * (1 + t * 0.35), S / 2 + 0.03 + t * 0.12, 1.18 - t * 0.95)))
        mb.sheet(rows, "Cape", MAT_SECONDARY)
        mb.sheet([((a[0], a[1] + 0.012, a[2]), (b[0], b[1] + 0.012, b[2])) for a, b in rows], "Cape", MAT_PRIMARY)
    if "Wings" in acc:
        for side, tag in ((-1, "R"), (1, "L")):
            root = Vector((side * 0.08, S / 2 + 0.02, 1.12))
            # Four broad energy feathers fanning out behind the shoulders
            feathers = [(0.66, 0.5), (0.8, 0.24), (0.74, -0.04), (0.56, -0.3)]
            for i, (length, rise) in enumerate(feathers):
                high = root + Vector((0, 0, -i * 0.085))
                low = high + Vector((0, 0, -0.1))
                tip = root + Vector((side * length, 0.07, rise))
                belly = root + Vector((side * length * 0.72, 0.05, rise - 0.2))
                for back in (0.0, 0.01):
                    off = Vector((0, back, 0))
                    mb.add([high + off, low + off, belly + off, tip + off], [(0, 1, 2, 3)], f"Wing.{tag}", MAT_GLOW)

    return mb, {"sx": sx, "hx": hx, "S": S}


# --------------------------------------------------------------------------
# Rig
# --------------------------------------------------------------------------

def build_armature(name, dims, acc):
    sx, hx, S = dims["sx"], dims["hx"], dims["S"]
    arm = bpy.data.armatures.new(name + "_Rig")
    obj = bpy.data.objects.new(name + "_Rig", arm)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(bname, head, tail, parent=None):
        b = arm.edit_bones.new(bname)
        b.head, b.tail = head, tail
        if parent:
            b.parent = arm.edit_bones[parent]
        return b

    bone("Root", (0, 0, 0), (0, 0, 0.2))
    bone("Hips", (0, 0, 0.6), (0, 0, 0.78), "Root")
    bone("Chest", (0, 0, 0.78), (0, 0, 1.2), "Hips")
    bone("Head", (0, 0, 1.2), (0, 0, 1.57), "Chest")
    for side, tag in ((-1, "R"), (1, "L")):
        x = side * sx
        bone(f"UpperArm.{tag}", (x, 0, 1.17), (x, 0, 0.9), "Chest")
        bone(f"LowerArm.{tag}", (x, 0, 0.9), (x, 0, 0.7), f"UpperArm.{tag}")
        bone(f"Hand.{tag}", (x, 0, 0.7), (x, 0, 0.6), f"LowerArm.{tag}")
        lx = side * hx
        bone(f"UpperLeg.{tag}", (lx, 0, 0.6), (lx, 0, 0.3), "Hips")
        bone(f"LowerLeg.{tag}", (lx, 0, 0.3), (lx, 0, 0.08), f"UpperLeg.{tag}")
        bone(f"Foot.{tag}", (lx, 0, 0.08), (lx, -0.1, 0.01), f"LowerLeg.{tag}")
        if "Wings" in acc:
            bone(f"Wing.{tag}", (side * 0.08, S / 2 + 0.02, 1.12), (side * 0.5, S / 2 + 0.06, 1.3), "Chest")
    if "Cape" in acc:
        bone("Cape", (0, S / 2 + 0.03, 1.18), (0, S / 2 + 0.15, 0.3), "Chest")
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


# --------------------------------------------------------------------------
# Animation
#
# Poses are written as XYZ euler degrees in *armature* axes (X: character's
# left, -Y: forward, Z: up), relative to the parent bone. They are converted to
# each bone's local space, so bone roll never matters.
#   upright parts (Chest/Head):   +x leans forward, +z turns the right side forward
#   hanging limbs (arms/legs):    -x swings forward, +x swings back
#   elbows: -x bends,  knees: +x bends,  right arm out: +y,  left arm out: -y
# "Hips.loc" moves the hips (x, y, z) in metres.
# --------------------------------------------------------------------------

def both(bone, rot_r, mirror=True):
    rx, ry, rz = rot_r
    return {f"{bone}.R": (rx, ry, rz), f"{bone}.L": (rx, -ry, -rz) if mirror else (rx, ry, rz)}


def merge(*parts):
    out = {}
    for p in parts:
        out.update(p)
    return out


GUARD = merge(both("UpperArm", (-35, 12, 0)), both("LowerArm", (-105, 0, 0)))
CROUCH = merge(both("UpperLeg", (-55, 6, 0)), both("LowerLeg", (85, 0, 0)), {"Hips.loc": (0, 0, -0.13)})

ANIMATIONS = {
    "Idle": [
        (0, merge(both("UpperArm", (0, 8, 0)), both("LowerArm", (-10, 0, 0)))),
        (30, merge(both("UpperArm", (0, 12, 0)), both("LowerArm", (-16, 0, 0)), {"Chest": (-3, 0, 0), "Head": (2, 0, 0), "Hips.loc": (0, 0, -0.012), "Cape": (4, 0, 0)}, both("Wing", (0, 0, -10)))),
        (60, merge(both("UpperArm", (0, 8, 0)), both("LowerArm", (-10, 0, 0)))),
    ],
    "Run": [
        (0, {"Chest": (14, 0, 8), "Head": (-8, 0, -6), "UpperLeg.R": (-48, 0, 0), "LowerLeg.R": (25, 0, 0), "UpperLeg.L": (32, 0, 0), "LowerLeg.L": (60, 0, 0),
             "UpperArm.L": (-45, 0, 0), "LowerArm.L": (-70, 0, 0), "UpperArm.R": (40, 0, 0), "LowerArm.R": (-55, 0, 0), "Cape": (48, 0, 0), "Hips.loc": (0, 0, 0.02)}),
        (5, {"Chest": (14, 0, 0), "Head": (-8, 0, 0), "UpperLeg.R": (-10, 0, 0), "LowerLeg.R": (30, 0, 0), "UpperLeg.L": (-8, 0, 0), "LowerLeg.L": (70, 0, 0),
             "UpperArm.L": (0, 0, 0), "LowerArm.L": (-60, 0, 0), "UpperArm.R": (0, 0, 0), "LowerArm.R": (-60, 0, 0), "Cape": (55, 0, 0), "Hips.loc": (0, 0, -0.03)}),
        (10, {"Chest": (14, 0, -8), "Head": (-8, 0, 6), "UpperLeg.L": (-48, 0, 0), "LowerLeg.L": (25, 0, 0), "UpperLeg.R": (32, 0, 0), "LowerLeg.R": (60, 0, 0),
              "UpperArm.R": (-45, 0, 0), "LowerArm.R": (-70, 0, 0), "UpperArm.L": (40, 0, 0), "LowerArm.L": (-55, 0, 0), "Cape": (48, 0, 0), "Hips.loc": (0, 0, 0.02)}),
        (15, {"Chest": (14, 0, 0), "Head": (-8, 0, 0), "UpperLeg.L": (-10, 0, 0), "LowerLeg.L": (30, 0, 0), "UpperLeg.R": (-8, 0, 0), "LowerLeg.R": (70, 0, 0),
              "UpperArm.L": (0, 0, 0), "LowerArm.L": (-60, 0, 0), "UpperArm.R": (0, 0, 0), "LowerArm.R": (-60, 0, 0), "Cape": (55, 0, 0), "Hips.loc": (0, 0, -0.03)}),
        (20, "loop"),
    ],
    "Punch": [
        (0, GUARD),
        (3, merge(GUARD, {"Chest": (0, 0, -22), "UpperArm.R": (25, 20, 0), "LowerArm.R": (-120, 0, 0)})),
        (6, merge(GUARD, {"Chest": (10, 0, 30), "Head": (0, 0, -20), "UpperArm.R": (-92, 0, 0), "LowerArm.R": (-4, 0, 0), "UpperLeg.L": (-18, 0, 0), "UpperLeg.R": (14, 0, 0), "Cape": (-10, 0, 0)})),
        (8, merge(GUARD, {"Chest": (10, 0, 28), "Head": (0, 0, -20), "UpperArm.R": (-90, 0, 0), "LowerArm.R": (-8, 0, 0), "UpperLeg.L": (-18, 0, 0), "UpperLeg.R": (14, 0, 0)})),
        (13, GUARD),
    ],
    "Cast": [
        (0, {}),
        (5, {"Chest": (4, 0, 18), "Head": (0, 0, -14), "UpperArm.R": (-96, 0, 0), "LowerArm.R": (-8, 0, 0), "Hand.R": (-40, 0, 0), "UpperArm.L": (25, -18, 0), "LowerArm.L": (-30, 0, 0), "UpperLeg.L": (-14, 0, 0), "UpperLeg.R": (12, 0, 0)}),
        (7, {"Chest": (-2, 0, 14), "Head": (0, 0, -12), "UpperArm.R": (-104, 0, 0), "LowerArm.R": (-22, 0, 0), "Hand.R": (-40, 0, 0), "UpperArm.L": (25, -18, 0), "LowerArm.L": (-30, 0, 0), "UpperLeg.L": (-14, 0, 0), "UpperLeg.R": (12, 0, 0)}),
        (14, {"Chest": (4, 0, 18), "Head": (0, 0, -14), "UpperArm.R": (-96, 0, 0), "LowerArm.R": (-8, 0, 0), "Hand.R": (-40, 0, 0), "UpperArm.L": (25, -18, 0), "LowerArm.L": (-30, 0, 0), "UpperLeg.L": (-14, 0, 0), "UpperLeg.R": (12, 0, 0)}),
        (20, {}),
    ],
    "Slam": [
        (0, {}),
        (8, merge(both("UpperArm", (-172, 8, 0)), both("LowerArm", (-12, 0, 0)), {"Chest": (-14, 0, 0), "Head": (-12, 0, 0), "Hips.loc": (0, 0, 0.08), "Cape": (-10, 0, 0)})),
        (12, merge(CROUCH, both("UpperArm", (-48, 10, 0)), both("LowerArm", (-18, 0, 0)), {"Chest": (38, 0, 0), "Head": (-20, 0, 0), "Cape": (40, 0, 0)})),
        (19, merge(CROUCH, both("UpperArm", (-44, 10, 0)), both("LowerArm", (-22, 0, 0)), {"Chest": (36, 0, 0), "Head": (-20, 0, 0), "Cape": (20, 0, 0)})),
        (26, {}),
    ],
    "Dash": [
        (0, {}),
        (4, merge(both("UpperArm", (62, 14, 0)), both("LowerArm", (-12, 0, 0)), {"Chest": (42, 0, 0), "Head": (-30, 0, 0), "UpperLeg.R": (-58, 0, 0), "LowerLeg.R": (70, 0, 0), "UpperLeg.L": (34, 0, 0), "LowerLeg.L": (18, 0, 0), "Cape": (70, 0, 0), "Hips.loc": (0, 0, -0.08)}, both("Wing", (0, 0, 25)))),
        (10, merge(both("UpperArm", (66, 14, 0)), both("LowerArm", (-12, 0, 0)), {"Chest": (40, 0, 0), "Head": (-30, 0, 0), "UpperLeg.R": (-54, 0, 0), "LowerLeg.R": (66, 0, 0), "UpperLeg.L": (36, 0, 0), "LowerLeg.L": (18, 0, 0), "Cape": (76, 0, 0), "Hips.loc": (0, 0, -0.08)}, both("Wing", (0, 0, 25)))),
        (15, {}),
    ],
    "Channel": [
        (0, {}),
        (8, merge(both("UpperArm", (-25, 112, 0)), both("LowerArm", (-35, 0, 0)), {"Chest": (-10, 0, 0), "Head": (-16, 0, 0), "Hips.loc": (0, 0, 0.03), "Cape": (14, 0, 0)}, both("Wing", (0, 0, -22)))),
        (16, merge(both("UpperArm", (-25, 122, 0)), both("LowerArm", (-28, 0, 0)), {"Chest": (-13, 0, 0), "Head": (-18, 0, 0), "Hips.loc": (0, 0, 0.06), "Cape": (22, 0, 0)}, both("Wing", (0, 0, -30)))),
        (24, merge(both("UpperArm", (-25, 112, 0)), both("LowerArm", (-35, 0, 0)), {"Chest": (-10, 0, 0), "Head": (-16, 0, 0), "Hips.loc": (0, 0, 0.03), "Cape": (14, 0, 0)}, both("Wing", (0, 0, -22)))),
        (32, {}),
    ],
    "Ultimate": [
        (0, {}),
        (9, merge(CROUCH, both("UpperArm", (-40, 20, 0)), both("LowerArm", (-115, 0, 0)), {"Chest": (30, 0, 0), "Head": (10, 0, 0), "Cape": (10, 0, 0)})),
        (17, merge(CROUCH, both("UpperArm", (-46, 26, 0)), both("LowerArm", (-120, 0, 0)), {"Chest": (34, 0, 0), "Head": (12, 0, 0), "Hips.loc": (0, 0, -0.15), "Cape": (6, 0, 0)})),
        (22, merge(both("UpperArm", (-20, 128, 0)), both("LowerArm", (-10, 0, 0)), both("UpperLeg", (-8, 14, 0)), both("LowerLeg", (16, 0, 0)), {"Chest": (-22, 0, 0), "Head": (-26, 0, 0), "Hips.loc": (0, 0, "float"), "Cape": (55, 0, 0)}, both("Wing", (0, 0, -38)))),
        (36, merge(both("UpperArm", (-20, 120, 0)), both("LowerArm", (-14, 0, 0)), both("UpperLeg", (-8, 14, 0)), both("LowerLeg", (20, 0, 0)), {"Chest": (-18, 0, 0), "Head": (-24, 0, 0), "Hips.loc": (0, 0, "float"), "Cape": (45, 0, 0)}, both("Wing", (0, 0, -30)))),
        (46, {}),
    ],
    "Hit": [
        (0, {}),
        (3, merge(both("UpperArm", (10, 34, 0)), {"Chest": (-26, 0, -8), "Head": (-20, 0, 0), "UpperLeg.R": (-16, 0, 0), "Hips.loc": (0, 0.05, -0.03)})),
        (11, {}),
    ],
    "Victory": [
        (0, {}),
        (9, {"UpperArm.R": (-176, 6, 0), "LowerArm.R": (-12, 0, 0), "UpperArm.L": (0, -34, 0), "LowerArm.L": (-78, 0, 0), "Chest": (-7, 0, 0), "Head": (-12, 0, 0), "Hips.loc": (0, 0, 0.02), "Cape": (16, 0, 0)}),
        (30, {"UpperArm.R": (-170, 10, 0), "LowerArm.R": (-18, 0, 0), "UpperArm.L": (0, -34, 0), "LowerArm.L": (-78, 0, 0), "Chest": (-5, 0, 0), "Head": (-10, 0, 0), "Cape": (10, 0, 0)}),
        (40, {}),
    ],
}


def apply_pose(rig, pose, float_height):
    for pb in rig.pose.bones:
        rest = pb.bone.matrix_local.to_3x3()
        rx, ry, rz = pose.get(pb.name, (0, 0, 0))
        world = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), "XYZ").to_matrix()
        quat = (rest.inverted() @ world @ rest).to_quaternion()
        if quat.dot(pb.rotation_quaternion) < 0:
            quat.negate()
        pb.rotation_quaternion = quat
        loc = pose.get(pb.name + ".loc", (0, 0, 0))
        loc = Vector([float_height if c == "float" else c for c in loc])
        pb.location = rest.inverted() @ loc


def build_animations(rig, look):
    # Mythic and above hover during their ultimate
    float_height = 0.32 if RARITY_RANK.index(look["Rarity"]) >= RARITY_RANK.index("Mythic") else 0.1
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    rig.animation_data_create()
    actions = []
    for anim_name, keys in ANIMATIONS.items():
        action = bpy.data.actions.new(anim_name)
        action.use_fake_user = True
        rig.animation_data.action = action
        for pb in rig.pose.bones:
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.location = (0, 0, 0)
        for frame, pose in keys:
            if pose == "loop":
                pose = keys[0][1]
            apply_pose(rig, pose, float_height)
            for pb in rig.pose.bones:
                pb.keyframe_insert("rotation_quaternion", frame=frame)
                if pb.name == "Hips":
                    pb.keyframe_insert("location", frame=frame)
        action.frame_range = (keys[0][0], keys[-1][0])
        actions.append(action)
    return actions


# --------------------------------------------------------------------------
# Preview render
# --------------------------------------------------------------------------

def setup_render(look, path):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.filepath = path
    scene.render.image_settings.file_format = "PNG"
    scene.render.fps = FPS

    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    glow = hex_rgb(look["Glow"])
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.02 + glow[0] * 0.05, 0.02 + glow[1] * 0.05, 0.035 + glow[2] * 0.05, 1)
    bg.inputs[1].default_value = 1.0
    scene.world = world

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = 70
    cam = bpy.data.objects.new("Camera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (1.5, -4.2, 1.35)
    target = Vector((0, 0, 0.88))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    def light(kind, location, energy, color=(1, 1, 1), size=2.0):
        data = bpy.data.lights.new(kind, kind)
        data.energy = energy
        data.color = color
        if kind == "AREA":
            data.size = size
        obj = bpy.data.objects.new(kind + "Light", data)
        obj.location = location
        obj.rotation_euler = (target - Vector(location)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(obj)

    light("AREA", (2.5, -3.5, 3.2), 420)
    light("AREA", (-3.0, -1.5, 1.6), 160, color=glow)
    light("AREA", (0.0, 3.0, 2.6), 380, color=glow)  # rim

    floor = bpy.data.meshes.new("Floor")
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=48, radius=1.1)
    bm.to_mesh(floor)
    bm.free()
    floor.materials.append(make_material("Floor", [c * 0.25 for c in glow], roughness=0.35))
    floor_obj = bpy.data.objects.new("PreviewFloor", floor)
    scene.collection.objects.link(floor_obj)
    return [cam, floor_obj]


# --------------------------------------------------------------------------
# Character pipeline
# --------------------------------------------------------------------------

def build_character(look, render=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    name = look["Id"]

    primary, secondary, glow, skin = (hex_rgb(look[k]) for k in ("Primary", "Secondary", "Glow", "Skin"))
    metal = 0.75 if look["Element"] in ("Metal",) else 0.1
    materials = [
        make_material(name + "_Primary", primary, metallic=metal, roughness=0.5),
        make_material(name + "_Secondary", secondary, metallic=metal * 0.6, roughness=0.55),
        make_material(name + "_Skin", skin, roughness=0.7),
        make_material(name + "_Glow", glow, emission=4.0),
        make_material(name + "_Dark", (0.01, 0.01, 0.015), roughness=0.4),
        make_material(name + "_Hair", hex_rgb(look.get("HairColor", "#333333")), roughness=0.65),
    ]

    mb, dims = build_body(look)
    mesh_obj = mb.finish(name, materials)
    rig = build_armature(name, dims, set(look["Acc"]))

    mesh_obj.parent = rig
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = rig

    actions = build_animations(rig, look)

    char_dir = os.path.join(OUT, "characters")
    os.makedirs(char_dir, exist_ok=True)

    if render:
        extras = setup_render(look, os.path.join(OUT, "previews", name + ".png"))
        # Hero shot: the peak of the Channel pose
        rig.animation_data.action = bpy.data.actions["Channel"]
        scene.frame_set(16)
        bpy.ops.render.render(write_still=True)
        for obj in extras:
            bpy.data.objects.remove(obj)
        for obj in [o for o in scene.objects if o.type == "LIGHT"]:
            bpy.data.objects.remove(obj)

    rig.animation_data.action = bpy.data.actions["Idle"]
    scene.frame_start, scene.frame_end = 0, 60
    scene.frame_set(0)

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(char_dir, name + ".blend"), compress=True)
    bpy.ops.export_scene.fbx(
        filepath=os.path.join(char_dir, name + ".fbx"),
        object_types={"ARMATURE", "MESH"},
        add_leaf_bones=False,
        bake_anim=True,
        bake_anim_use_all_actions=True,
        bake_anim_use_nla_strips=False,
        bake_anim_use_all_bones=True,
        bake_anim_simplify_factor=1.0,
        mesh_smooth_type="FACE",
    )
    return len(mesh_obj.data.polygons), len(actions)


# --------------------------------------------------------------------------
# VFX meshes
#
# Built so that after FBX export (Blender Z-up -> Roblox Y-up) they line up with
# the primitive shapes the game uses: Ring/Beam run along X, Spikes point up.
# --------------------------------------------------------------------------

def vfx_object(name, bm, material):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def vfx_ring():
    bm = bmesh.new()
    seg, sides = 32, 6
    grid = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        ring = []
        for j in range(sides):
            b = 2 * math.pi * j / sides
            r = 0.44 + 0.06 * math.cos(b)
            # axis along X
            ring.append(bm.verts.new((0.5 * 0.4 * math.sin(b), r * math.cos(a), r * math.sin(a))))
        grid.append(ring)
    for i in range(seg):
        for j in range(sides):
            bm.faces.new((grid[i][j], grid[(i + 1) % seg][j], grid[(i + 1) % seg][(j + 1) % sides], grid[i][(j + 1) % sides]))
    return bm


def vfx_orb():
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.5)
    for i, v in enumerate(bm.verts):
        v.co *= 1.0 if i % 3 else 0.82  # faceted, crystalline energy ball
    return bm


def vfx_beam():
    bm = bmesh.new()
    seg = 10
    left = bm.verts.new((-0.5, 0, 0))
    right = bm.verts.new((0.5, 0, 0))
    rings = []
    for x, r in ((-0.42, 0.5), (0.0, 0.42), (0.42, 0.5)):
        rings.append([bm.verts.new((x, r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg))) for i in range(seg)])
    for i in range(seg):
        n = (i + 1) % seg
        bm.faces.new((left, rings[0][i], rings[0][n]))
        bm.faces.new((rings[0][i], rings[1][i], rings[1][n], rings[0][n]))
        bm.faces.new((rings[1][i], rings[2][i], rings[2][n], rings[1][n]))
        bm.faces.new((rings[2][i], right, rings[2][n]))
    return bm


def vfx_spikes():
    bm = bmesh.new()
    seg = 5
    base = [bm.verts.new((0.5 * math.cos(2 * math.pi * i / seg), 0.5 * math.sin(2 * math.pi * i / seg), -0.5)) for i in range(seg)]
    mid = [bm.verts.new((0.32 * math.cos(2 * math.pi * (i + 0.5) / seg), 0.32 * math.sin(2 * math.pi * (i + 0.5) / seg), -0.05)) for i in range(seg)]
    tip = bm.verts.new((0.06, 0.0, 0.5))
    bm.faces.new(base)
    for i in range(seg):
        n = (i + 1) % seg
        bm.faces.new((base[i], base[n], mid[i]))
        bm.faces.new((base[n], mid[n], mid[i]))
        bm.faces.new((mid[i], mid[n], tip))
    return bm


def vfx_slash():
    # Crescent lying flat (Roblox XZ plane): thick in the middle, sharp at both ends
    bm = bmesh.new()
    steps = 14
    outer, inner, top, bottom = [], [], [], []
    for i in range(steps + 1):
        t = i / steps
        a = math.radians(-70 + 140 * t)
        thick = math.sin(math.pi * t)
        ro, ri = 0.5, 0.5 - 0.22 * thick
        outer.append(bm.verts.new((ro * math.sin(a), -(ro * math.cos(a) - 0.3), 0)))
        inner.append(bm.verts.new((ri * math.sin(a), -(ri * math.cos(a) - 0.3), 0)))
        rm = (ro + ri) / 2
        top.append(bm.verts.new((rm * math.sin(a), -(rm * math.cos(a) - 0.3), 0.5 * thick)))
        bottom.append(bm.verts.new((rm * math.sin(a), -(rm * math.cos(a) - 0.3), -0.5 * thick)))
    for i in range(steps):
        for a, b in ((outer, top), (top, inner), (inner, bottom), (bottom, outer)):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return bm


def vfx_bolt():
    bm = bmesh.new()
    points = [(-0.5, 0.0), (-0.3, 0.28), (-0.12, -0.2), (0.06, 0.24), (0.24, -0.3), (0.5, 0.0)]
    rings = []
    for i, (x, y) in enumerate(points):
        w = 0.0 if i in (0, len(points) - 1) else 0.1
        rings.append([bm.verts.new((x, y + w, 0)), bm.verts.new((x, y, w * 2)), bm.verts.new((x, y - w, 0)), bm.verts.new((x, y, -w * 2))])
    for i in range(len(rings) - 1):
        for j in range(4):
            n = (j + 1) % 4
            bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][n], rings[i][n]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return bm


def vfx_shield():
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.5)
    # Inset every face a little so the dome reads as hex-like energy plates
    bmesh.ops.inset_individual(bm, faces=bm.faces[:], thickness=0.012, depth=-0.012)
    return bm


def vfx_tornado():
    bm = bmesh.new()
    seg, levels = 12, 9
    rings = []
    for lv in range(levels + 1):
        t = lv / levels
        r = 0.08 + 0.42 * t ** 1.4
        twist = t * math.pi * 1.5
        off = 0.05 * math.sin(t * math.pi * 3)
        rings.append([bm.verts.new((off + r * math.cos(2 * math.pi * i / seg + twist) * (1 + 0.15 * (i % 2)),
                                    r * math.sin(2 * math.pi * i / seg + twist) * (1 + 0.15 * (i % 2)), -0.5 + t)) for i in range(seg)])
    for lv in range(levels):
        for i in range(seg):
            n = (i + 1) % seg
            bm.faces.new((rings[lv][i], rings[lv][n], rings[lv + 1][n], rings[lv + 1][i]))
    return bm


VFX = {
    # name: (builder, colour, animation keys [(frame, scale, spin_degrees)], spin axis index)
    "Ring": (vfx_ring, "#7DF9FF", [(0, 0.1, 0), (14, 1.6, 90)], 0),
    "Orb": (vfx_orb, "#FFD23F", [(0, 0.3, 0), (8, 1.2, 120), (16, 0.9, 240), (24, 1.2, 360)], 2),
    "Beam": (vfx_beam, "#FFFFFF", [(0, 0.2, 0), (4, 1.2, 60), (16, 0.05, 240)], 0),
    "Spikes": (vfx_spikes, "#D9A066", [(0, 0.05, 0), (5, 1.25, 0), (8, 1.0, 0), (20, 0.9, 0)], 2),
    "Slash": (vfx_slash, "#FF4FD8", [(0, 0.5, -70), (6, 1.3, 70)], 2),
    "Bolt": (vfx_bolt, "#FFF275", [(0, 0.6, 0), (2, 1.2, 40), (4, 0.8, -30), (6, 1.3, 20), (10, 0.1, 0)], 0),
    "Shield": (vfx_shield, "#C9F2FF", [(0, 0.2, 0), (8, 1.1, 30), (40, 1.0, 180), (48, 0.2, 210)], 2),
    "Tornado": (vfx_tornado, "#B8FFE0", [(0, 0.3, 0), (30, 1.2, 1080)], 2),
}


def build_vfx():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    vfx_dir = os.path.join(OUT, "vfx")
    os.makedirs(vfx_dir, exist_ok=True)
    objects = []
    for index, (name, (builder, color, keys, axis)) in enumerate(VFX.items()):
        material = make_material(name + "_Energy", hex_rgb(color), emission=6.0)
        obj = vfx_object(name, builder(), material)
        objects.append(obj)
        # Export the clean, un-animated mesh at the origin
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.fbx(filepath=os.path.join(vfx_dir, name + ".fbx"), use_selection=True, object_types={"MESH"}, bake_anim=False, mesh_smooth_type="FACE")
        # Then lay it out in a row and animate it for the .blend showcase
        obj.location = ((index - (len(VFX) - 1) / 2) * 1.6, 0, 0.6)
        obj.rotation_mode = "XYZ"
        for frame, scale, spin in keys:
            obj.scale = (scale, scale, scale)
            rot = [0.0, 0.0, 0.0]
            rot[axis] = math.radians(spin)
            obj.rotation_euler = rot
            obj.keyframe_insert("scale", frame=frame)
            obj.keyframe_insert("rotation_euler", frame=frame)
        if obj.animation_data and obj.animation_data.action:
            obj.animation_data.action.name = name + "_Play"
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 0, 48
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(vfx_dir, "vfx.blend"), compress=True)
    return len(objects)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    only = None
    render = "--no-render" not in argv
    if "--only" in argv:
        only = set(argv[argv.index("--only") + 1].split(","))
    with open(LOOKS, encoding="utf-8") as f:
        looks = json.load(f)
    print(f"Blender {bpy.app.version_string} - building Capefall assets into {OUT}")
    for look in looks:
        if only and look["Id"] not in only:
            continue
        polys, anims = build_character(look, render=render)
        print(f"  {look['Id']:<18} {look['Category']:<8} {look['Rarity']:<10} {polys:>5} faces, {anims} animations")
    if not only:
        print(f"  {build_vfx()} VFX meshes")
    print("Done.")


if __name__ == "__main__":
    main()
