#!/usr/bin/env blender
"""Build the KarPage Arcade handheld and optionally render milestone-1 masters.

  blender -b -P hardware/arcade-device/build_arcade.py -- --save --preview
  blender -b -P hardware/arcade-device/build_arcade.py -- --save --render
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parent
GEN = ROOT / "generated"
FONTS = ROOT / "fonts"
RENDERS = ROOT / "renders"
BLEND = ROOT / "arcade_device.blend"

# Metres. Handheld portrait, softer than the concept boards.
BODY_W = 0.080
BODY_H = 0.168
BODY_D = 0.0162
CORNER_R = 0.0125
FACE_Y = -BODY_D * 0.5  # front face toward -Y

# Stack maker lockup, from site/stack/style.css .t.maker
# KARPAGE 32px / 860 / stretch 114% / tracking .075em
# LABS    22px / 350 / stretch 108% / tracking .13em / gap 11px
# Repo Archivo-var.woff2 axis is wght 300-800 and has no wdth axis, so
# weight 860 clamps to 800 and stretch is a no-op, matching the live Stack.
KARPAGE_SIZE = 0.0039
LABS_SIZE = KARPAGE_SIZE * (22.0 / 32.0)
LOCKUP_GAP = KARPAGE_SIZE * (11.0 / 32.0)
KARPAGE_TRACK = 0.075
LABS_TRACK = 0.13


def argv_after_dash():
    if "--" in sys.argv:
        return sys.argv[sys.argv.index("--") + 1 :]
    return []


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    return scene


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def select_only(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply_mods(obj):
    select_only(obj)
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)


def shade_smooth(obj, angle=40):
    mesh = obj.data
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle)
    for p in mesh.polygons:
        p.use_smooth = True


def new_mesh_obj(name, mesh):
    obj = bpy.data.objects.new(name, mesh)
    return link(obj)


def cube(name, dims, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def plane_xz(name, size_xz, loc):
    """Front-facing plane (normal -Y) with UVs mapped 0-1 across the face."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=(math.radians(90), 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (size_xz[0], size_xz[1], 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def cyl(name, radius, depth, loc, rot=(0, 0, 0), verts=64):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.object
    obj.name = name
    return obj


def uv_sphere(name, radius, loc, segs=24):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segs, ring_count=segs // 2, radius=radius, location=loc
    )
    obj = bpy.context.object
    obj.name = name
    return obj


def torus(name, major, minor, loc, rot=(0, 0, 0), major_seg=64, minor_seg=16):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.object
    obj.name = name
    return obj


def rounded_box(name, dims, radius, loc=(0, 0, 0), segs=6):
    obj = cube(name, dims, loc)
    bev = obj.modifiers.new("bevel", "BEVEL")
    bev.width = radius
    bev.segments = segs
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(30)
    apply_mods(obj)
    shade_smooth(obj)
    return obj


def boolean_diff(target, cutter, name="cut"):
    mod = target.modifiers.new(name, "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.object = cutter
    apply_mods(target)
    cutter.hide_set(True)
    cutter.hide_render = True


def set_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def load_img(path: Path, colorspace="sRGB"):
    img = bpy.data.images.load(str(path))
    img.colorspace_settings.name = colorspace
    return img


def principled(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, nt, bsdf, out


def make_materials():
    mats = {}

    # Brushed aluminum face
    mat, nt, bsdf, out = principled("MAT_Aluminum")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(GEN / "brushed_aluminum.png")
    rough = nt.nodes.new("ShaderNodeTexImage")
    rough.image = load_img(GEN / "brushed_roughness.png", "Non-Color")
    mapping = nt.nodes.new("ShaderNodeMapping")
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping.inputs["Scale"].default_value = (4.5, 4.5, 4.5)
    nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], rough.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(rough.outputs["Color"], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Anisotropic"].default_value = 0.72
    bsdf.inputs["Specular IOR Level"].default_value = 0.55
    mats["alu"] = mat

    mat, nt, bsdf, out = principled("MAT_AluminumDark")
    bsdf.inputs["Base Color"].default_value = (0.22, 0.23, 0.24, 1)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.38
    mats["alu_dark"] = mat

    mat, nt, bsdf, out = principled("MAT_Bumper")
    bsdf.inputs["Base Color"].default_value = (0.86, 0.84, 0.78, 1)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.48
    bsdf.inputs["Specular IOR Level"].default_value = 0.35
    mats["bumper"] = mat

    mat, nt, bsdf, out = principled("MAT_Key")
    bsdf.inputs["Base Color"].default_value = (0.012, 0.012, 0.013, 1)
    bsdf.inputs["Metallic"].default_value = 0.72
    bsdf.inputs["Roughness"].default_value = 0.38
    mats["key"] = mat

    mat, nt, bsdf, out = principled("MAT_KeyLegend")
    bsdf.inputs["Base Color"].default_value = (0.55, 0.56, 0.57, 1)
    bsdf.inputs["Metallic"].default_value = 0.2
    bsdf.inputs["Roughness"].default_value = 0.45
    mats["legend"] = mat

    mat, nt, bsdf, out = principled("MAT_Engrave")
    bsdf.inputs["Base Color"].default_value = (0.012, 0.012, 0.013, 1)
    bsdf.inputs["Metallic"].default_value = 0.15
    bsdf.inputs["Roughness"].default_value = 0.62
    mats["engrave"] = mat

    mat, nt, bsdf, out = principled("MAT_Glass")
    bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.02
    bsdf.inputs["Transmission Weight"].default_value = 1.0
    bsdf.inputs["IOR"].default_value = 1.52
    bsdf.inputs["Alpha"].default_value = 1.0
    mats["glass"] = mat

    mat, nt, bsdf, out = principled("MAT_SmokedGlass")
    bsdf.inputs["Base Color"].default_value = (0.18, 0.20, 0.20, 1)
    bsdf.inputs["Roughness"].default_value = 0.04
    bsdf.inputs["Transmission Weight"].default_value = 1.0
    bsdf.inputs["IOR"].default_value = 1.5
    bsdf.inputs["Alpha"].default_value = 1.0
    mats["smoke"] = mat

    mat, nt, bsdf, out = principled("MAT_Screen")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(GEN / "screen_placeholder.png")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 3.4
    nt.links.new(tex.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    # keep principled unused
    mats["screen"] = mat

    mat, nt, bsdf, out = principled("MAT_VFD")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(GEN / "vfd.png")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 6.0
    nt.links.new(tex.outputs["Color"], emit.inputs["Color"])
    mix = nt.nodes.new("ShaderNodeMixShader")
    bsdf.inputs["Base Color"].default_value = (0.02, 0.015, 0.01, 1)
    bsdf.inputs["Roughness"].default_value = 0.25
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 5.5
    mats["vfd"] = mat

    mat, nt, bsdf, out = principled("MAT_PCB")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(GEN / "pcb.png")
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.15
    bsdf.inputs["Roughness"].default_value = 0.62
    mats["pcb"] = mat

    mat, nt, bsdf, out = principled("MAT_Heatspreader")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(GEN / "heatspreader.png")
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.92
    bsdf.inputs["Roughness"].default_value = 0.34
    mats["spreader"] = mat

    mat, nt, bsdf, out = principled("MAT_JadeEmit")
    bsdf.inputs["Base Color"].default_value = (0.15, 0.85, 0.55, 1)
    bsdf.inputs["Emission Color"].default_value = (0.25, 1.0, 0.62, 1)
    bsdf.inputs["Emission Strength"].default_value = 8.0
    bsdf.inputs["Roughness"].default_value = 0.2
    mats["jade"] = mat

    mat, nt, bsdf, out = principled("MAT_JadeGlass")
    bsdf.inputs["Base Color"].default_value = (0.35, 0.85, 0.62, 1)
    bsdf.inputs["Roughness"].default_value = 0.06
    bsdf.inputs["Transmission Weight"].default_value = 0.85
    bsdf.inputs["IOR"].default_value = 1.45
    bsdf.inputs["Emission Color"].default_value = (0.2, 0.95, 0.58, 1)
    bsdf.inputs["Emission Strength"].default_value = 2.4
    mats["jade_glass"] = mat

    mat, nt, bsdf, out = principled("MAT_Hazard")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(GEN / "hazard.png")
    mapping = nt.nodes.new("ShaderNodeMapping")
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping.inputs["Scale"].default_value = (3.2, 1.0, 1.0)
    nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.55
    bsdf.inputs["Metallic"].default_value = 0.05
    mats["hazard"] = mat

    mat, nt, bsdf, out = principled("MAT_Bolt")
    # Heat-tint gradient: gold -> blue -> purple
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.72, 0.52, 0.18, 1)
    e1 = ramp.color_ramp.elements.new(0.45)
    e1.color = (0.22, 0.38, 0.72, 1)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.48, 0.22, 0.62, 1)
    nt.links.new(coord.outputs["Object"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.28
    mats["bolt"] = mat

    mat, nt, bsdf, out = principled("MAT_LED_R")
    bsdf.inputs["Base Color"].default_value = (0.4, 0.02, 0.02, 1)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.08, 0.05, 1)
    bsdf.inputs["Emission Strength"].default_value = 12.0
    mats["led_r"] = mat

    mat, nt, bsdf, out = principled("MAT_LED_A")
    bsdf.inputs["Base Color"].default_value = (0.4, 0.22, 0.02, 1)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.55, 0.08, 1)
    bsdf.inputs["Emission Strength"].default_value = 10.0
    mats["led_a"] = mat

    mat, nt, bsdf, out = principled("MAT_LED_G")
    bsdf.inputs["Base Color"].default_value = (0.02, 0.3, 0.08, 1)
    bsdf.inputs["Emission Color"].default_value = (0.15, 1.0, 0.28, 1)
    bsdf.inputs["Emission Strength"].default_value = 9.0
    mats["led_g"] = mat

    mat, nt, bsdf, out = principled("MAT_LED_Jade")
    bsdf.inputs["Base Color"].default_value = (0.05, 0.25, 0.14, 1)
    bsdf.inputs["Emission Color"].default_value = (0.2, 1.0, 0.55, 1)
    bsdf.inputs["Emission Strength"].default_value = 14.0
    mats["led_jade"] = mat

    mat, nt, bsdf, out = principled("MAT_Well")
    bsdf.inputs["Base Color"].default_value = (0.04, 0.04, 0.042, 1)
    bsdf.inputs["Metallic"].default_value = 0.4
    bsdf.inputs["Roughness"].default_value = 0.5
    mats["well"] = mat

    mat, nt, bsdf, out = principled("MAT_FanPlastic")
    bsdf.inputs["Base Color"].default_value = (0.08, 0.085, 0.09, 1)
    bsdf.inputs["Metallic"].default_value = 0.15
    bsdf.inputs["Roughness"].default_value = 0.4
    mats["blade"] = mat

    mat, nt, bsdf, out = principled("MAT_World")
    bsdf.inputs["Base Color"].default_value = (0.012, 0.012, 0.013, 1)
    bsdf.inputs["Roughness"].default_value = 0.92
    mats["world"] = mat

    return mats


def add_uv(obj):
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def make_text(name, body, font_path, size, tracking, loc, mat):
    curve = bpy.data.curves.new(name + "_curve", "FONT")
    curve.body = body
    curve.font = bpy.data.fonts.load(str(font_path))
    curve.size = size
    curve.extrude = size * 0.045
    curve.bevel_depth = size * 0.012
    curve.bevel_resolution = 2
    # Blender character spacing is a multiplier; CSS tracking is extra em.
    curve.space_character = 1.0 + tracking
    obj = bpy.data.objects.new(name, curve)
    link(obj)
    obj.location = loc
    # Font faces +Z by default; rotate onto the front plate (facing -Y).
    obj.rotation_euler = Euler((math.radians(90), 0, 0), "XYZ")
    set_mat(obj, mat)
    return obj


def convert_text(obj):
    select_only(obj)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.object


def build_device(mats):
    # --- chassis ---
    body = rounded_box("BODY", (BODY_W, BODY_D, BODY_H), CORNER_R, segs=8)
    set_mat(body, mats["alu"])
    add_uv(body)

    # Faceplate slightly proud, slimmer corner so bumpers read
    plate = rounded_box(
        "FACEPLATE",
        (BODY_W - 0.004, 0.0016, BODY_H - 0.004),
        CORNER_R - 0.002,
        loc=(0, FACE_Y - 0.0007, 0),
        segs=6,
    )
    set_mat(plate, mats["alu"])
    add_uv(plate)

    # Off-white bumper corners
    bumper_r = 0.011
    inset_x = BODY_W * 0.5 - 0.007
    inset_z = BODY_H * 0.5 - 0.007
    for i, (sx, sz) in enumerate(((-1, 1), (1, 1), (-1, -1), (1, -1))):
        b = rounded_box(
            f"BUMPER_{i}",
            (0.018, BODY_D + 0.0024, 0.018),
            bumper_r,
            loc=(sx * inset_x, 0, sz * inset_z),
            segs=7,
        )
        set_mat(b, mats["bumper"])

    # Heat-tint Torx bolts on bumpers
    bolt_xy = [
        (-inset_x, inset_z),
        (inset_x, inset_z),
        (-inset_x, -inset_z),
        (inset_x, -inset_z),
    ]
    for i, (x, z) in enumerate(bolt_xy):
        head = cyl(
            f"BOLT_{i}",
            0.0023,
            0.0011,
            (x, FACE_Y - 0.0016, z),
            rot=(math.radians(90), 0, 0),
            verts=24,
        )
        set_mat(head, mats["bolt"])
        shade_smooth(head)
        # Torx recess
        for k in range(6):
            ang = k * math.pi / 3
            slot = cube(
                f"TORX_{i}_{k}",
                (0.00045, 0.0007, 0.0015),
                loc=(
                    x + math.cos(ang) * 0.0007,
                    FACE_Y - 0.00215,
                    z + math.sin(ang) * 0.0007,
                ),
                rot=(0, ang, 0),
            )
            set_mat(slot, mats["alu_dark"])

    # --- slim top plate lockup (Stack Archivo) ---
    plate_top = BODY_H * 0.5
    plate_z = plate_top - 0.0072
    # Place lockup to the right of the fan pod, vertically centered on the slim plate
    karp = make_text(
        "PLATE_KARPAGE",
        "KARPAGE",
        FONTS / "Archivo-wght800.ttf",
        KARPAGE_SIZE,
        KARPAGE_TRACK,
        loc=(-0.010, FACE_Y - 0.00215, plate_z),
        mat=mats["engrave"],
    )
    karp = convert_text(karp)
    # Measure KARPAGE width after conversion
    bpy.context.view_layer.update()
    bbox = [karp.matrix_world @ Vector(c) for c in karp.bound_box]
    karp_max_x = max(v.x for v in bbox)
    labs = make_text(
        "PLATE_LABS",
        "LABS",
        FONTS / "Archivo-wght350.ttf",
        LABS_SIZE,
        LABS_TRACK,
        loc=(karp_max_x + LOCKUP_GAP, FACE_Y - 0.00215, plate_z),
        mat=mats["engrave"],
    )
    labs = convert_text(labs)

    # --- screen recess ---
    screen_w, screen_h = 0.058, 0.070
    screen_z = 0.018
    screen_cut = rounded_box(
        "CUT_SCREEN",
        (screen_w + 0.003, 0.006, screen_h + 0.003),
        0.0032,
        loc=(0.004, FACE_Y, screen_z),
        segs=4,
    )
    boolean_diff(plate, screen_cut, "screen")
    boolean_diff(body, screen_cut, "screen_body")

    well = rounded_box(
        "SCREEN_WELL",
        (screen_w + 0.0024, 0.0012, screen_h + 0.0024),
        0.003,
        loc=(0.004, FACE_Y + 0.0011, screen_z),
        segs=4,
    )
    set_mat(well, mats["well"])

    screen = plane_xz(
        "SCREEN_EMIT",
        (screen_w, screen_h),
        loc=(0.004, FACE_Y - 0.00005, screen_z),
    )
    set_mat(screen, mats["screen"])

    glass = rounded_box(
        "SCREEN_GLASS",
        (screen_w + 0.0016, 0.0007, screen_h + 0.0016),
        0.0028,
        loc=(0.004, FACE_Y - 0.00055, screen_z),
        segs=4,
    )
    set_mat(glass, mats["glass"])

    # --- keys ---
    key_z = -0.038
    key_s = 0.0165
    key_gap = 0.0195
    key_xs = [-key_gap, 0.0, key_gap]
    key_names = ["BACK", "PLAY", "NEXT"]
    for i, (x, label) in enumerate(zip(key_xs, key_names)):
        cut = rounded_box(
            f"CUT_KEY_{label}",
            (key_s + 0.0024, 0.005, key_s + 0.0024),
            0.0026,
            loc=(x + 0.004, FACE_Y, key_z),
            segs=4,
        )
        boolean_diff(plate, cut, f"key{i}")
        well = rounded_box(
            f"KEYWELL_{label}",
            (key_s + 0.0018, 0.001, key_s + 0.0018),
            0.0024,
            loc=(x + 0.004, FACE_Y + 0.0009, key_z),
            segs=3,
        )
        set_mat(well, mats["well"])
        cap = rounded_box(
            f"KEY_{label}",
            (key_s, 0.0026, key_s),
            0.0022,
            loc=(x + 0.004, FACE_Y - 0.0024, key_z),
            segs=4,
        )
        set_mat(cap, mats["key"])
        # pressed duplicate, hidden
        pressed = rounded_box(
            f"KEY_{label}_PRESSED",
            (key_s, 0.0026, key_s),
            0.0022,
            loc=(x + 0.004, FACE_Y - 0.0008, key_z),
            segs=4,
        )
        set_mat(pressed, mats["key"])
        pressed.hide_set(True)
        pressed.hide_render = True

        # legends sit on the proud key face
        key_face_y = FACE_Y - 0.00385
        if label == "BACK":
            tri = make_triangle(f"LEGEND_{label}", 0.0034, (x + 0.004, key_face_y, key_z + 0.0016), pointing="left")
        elif label == "PLAY":
            tri = make_triangle(f"LEGEND_{label}", 0.0034, (x + 0.004, key_face_y, key_z + 0.0016), pointing="right")
            led = uv_sphere("LED_PLAY", 0.00055, (x + 0.0092, key_face_y, key_z - 0.0046), segs=12)
            set_mat(led, mats["led_jade"])
        else:
            tri = make_triangle(f"LEGEND_{label}", 0.0034, (x + 0.004, key_face_y, key_z + 0.0016), pointing="right")
        set_mat(tri, mats["legend"])
        lab = make_text(
            f"KEYLABEL_{label}",
            label,
            FONTS / "Archivo-wght350.ttf",
            0.0017,
            0.08,
            loc=(x + 0.0006, key_face_y, key_z - 0.0048),
            mat=mats["legend"],
        )
        convert_text(lab)

    # --- bottom windows ---
    win_w, win_h = 0.028, 0.024
    win_z = -0.066
    left_x, right_x = -0.012, 0.020
    for name, x in (("VFD", left_x), ("BOARD", right_x)):
        cut = rounded_box(
            f"CUT_{name}",
            (win_w + 0.002, 0.0055, win_h + 0.002),
            0.0024,
            loc=(x, FACE_Y, win_z),
            segs=3,
        )
        boolean_diff(plate, cut, name.lower())
        boolean_diff(body, cut, name.lower() + "_body")

    vfd = plane_xz("VFD_EMIT", (win_w - 0.001, win_h - 0.001), loc=(left_x, FACE_Y + 0.0007, win_z))
    set_mat(vfd, mats["vfd"])
    vfd_glass = rounded_box(
        "VFD_GLASS",
        (win_w, 0.0006, win_h),
        0.002,
        loc=(left_x, FACE_Y - 0.0001, win_z),
        segs=3,
    )
    set_mat(vfd_glass, mats["glass"])

    pcb = plane_xz("PCB", (win_w - 0.0006, win_h - 0.0006), loc=(right_x, FACE_Y + 0.0014, win_z))
    set_mat(pcb, mats["pcb"])
    spreader = cube("HEATSPREADER", (0.009, 0.0007, 0.009), loc=(right_x, FACE_Y + 0.0009, win_z))
    set_mat(spreader, mats["spreader"])
    smoke = rounded_box(
        "BOARD_GLASS",
        (win_w, 0.0006, win_h),
        0.002,
        loc=(right_x, FACE_Y - 0.0001, win_z),
        segs=3,
    )
    set_mat(smoke, mats["smoke"])

    # Tiny pin-head SMD LEDs, sequence red / amber / green / green
    led_y = FACE_Y + 0.00055
    led_z = win_z + win_h * 0.5 - 0.0032
    led_mats = [mats["led_r"], mats["led_a"], mats["led_g"], mats["led_g"]]
    for i, m in enumerate(led_mats):
        led = uv_sphere(f"SMD_LED_{i}", 0.00038, (right_x - 0.009 + i * 0.0026, led_y, led_z), segs=10)
        set_mat(led, m)

    # --- hazard band ---
    haz = cube(
        "HAZARD",
        (BODY_W - 0.022, 0.0012, 0.0052),
        loc=(0.002, FACE_Y - 0.00115, -BODY_H * 0.5 + 0.0062),
    )
    set_mat(haz, mats["hazard"])
    add_uv(haz)

    # --- coolant channel, left side ---
    cool_x = -BODY_W * 0.5 + 0.0065
    cool_z = -0.006
    cool_h = 0.078
    slot = rounded_box(
        "CUT_COOLANT",
        (0.0072, 0.008, cool_h),
        0.0032,
        loc=(cool_x, FACE_Y + 0.001, cool_z),
        segs=5,
    )
    boolean_diff(plate, slot, "cool")
    boolean_diff(body, slot, "cool_body")
    tube = cyl(
        "COOLANT_GLASS",
        0.0025,
        cool_h - 0.006,
        (cool_x, FACE_Y + 0.0004, cool_z),
        rot=(0, 0, 0),
        verts=32,
    )
    set_mat(tube, mats["jade_glass"])
    shade_smooth(tube)
    core = cyl(
        "COOLANT_CORE",
        0.00115,
        cool_h - 0.010,
        (cool_x, FACE_Y + 0.0004, cool_z),
        verts=24,
    )
    set_mat(core, mats["jade"])
    for i, zoff in enumerate((-cool_h * 0.5 + 0.002, cool_h * 0.5 - 0.002)):
        cap = cyl(
            f"COOLANT_CAP_{i}",
            0.0031,
            0.0022,
            (cool_x, FACE_Y + 0.0004, cool_z + zoff),
            verts=24,
        )
        set_mat(cap, mats["alu_dark"])

    # --- fan pod, top-left, breathing room ---
    pod_x = -BODY_W * 0.5 - 0.004
    pod_z = BODY_H * 0.5 - 0.022
    pod = rounded_box(
        "FAN_POD",
        (0.030, 0.014, 0.034),
        0.008,
        loc=(pod_x, -0.001, pod_z),
        segs=6,
    )
    set_mat(pod, mats["alu"])
    add_uv(pod)

    # worn hazard on pod
    pod_haz = cube(
        "FAN_POD_HAZARD",
        (0.0042, 0.001, 0.018),
        loc=(pod_x + 0.0125, FACE_Y - 0.0072, pod_z),
    )
    set_mat(pod_haz, mats["hazard"])
    add_uv(pod_haz)

    fan_y = FACE_Y - 0.0065
    housing = cyl(
        "FAN_HOUSING",
        0.0142,
        0.006,
        (pod_x, fan_y, pod_z),
        rot=(math.radians(90), 0, 0),
        verts=64,
    )
    set_mat(housing, mats["alu"])
    shade_smooth(housing)

    jade_ring = torus(
        "FAN_JADE_RING",
        0.0134,
        0.00045,
        (pod_x, fan_y - 0.0032, pod_z),
        rot=(math.radians(90), 0, 0),
    )
    set_mat(jade_ring, mats["jade"])

    # rotor empty for later animation
    rotor = bpy.data.objects.new("FAN_ROTOR", None)
    rotor.empty_display_type = "PLAIN_AXES"
    rotor.location = (pod_x, fan_y - 0.001, pod_z)
    link(rotor)

    hub = cyl(
        "FAN_HUB",
        0.0034,
        0.0024,
        (pod_x, fan_y - 0.0012, pod_z),
        rot=(math.radians(90), 0, 0),
        verts=32,
    )
    set_mat(hub, mats["alu"])
    hub.parent = rotor

    for i in range(7):
        ang = i * (2 * math.pi / 7)
        blade = cube(
            f"FAN_BLADE_{i}",
            (0.0092, 0.00055, 0.0034),
            loc=(
                pod_x + math.cos(ang) * 0.0072,
                fan_y - 0.001,
                pod_z + math.sin(ang) * 0.0072,
            ),
        )
        blade.rotation_euler = Euler((math.radians(18), 0, ang), "XYZ")
        set_mat(blade, mats["blade"])
        blade.parent = rotor

    # one-piece radial guard
    guard_ring = torus(
        "FAN_GUARD_RING",
        0.0140,
        0.0007,
        (pod_x, fan_y - 0.0036, pod_z),
        rot=(math.radians(90), 0, 0),
    )
    set_mat(guard_ring, mats["alu"])
    for i in range(12):
        ang = i * (2 * math.pi / 12)
        spoke = cube(
            f"FAN_SPOKE_{i}",
            (0.0122, 0.00055, 0.0007),
            loc=(
                pod_x + math.cos(ang) * 0.0070,
                fan_y - 0.0036,
                pod_z + math.sin(ang) * 0.0070,
            ),
        )
        spoke.rotation_euler = Euler((0, 0, ang), "XYZ")
        set_mat(spoke, mats["alu"])

    # idle fan pose
    rotor.rotation_euler = Euler((0, math.radians(12), 0), "XYZ")

    return {
        "screen": screen,
        "plate": plate,
        "body": body,
    }


def make_triangle(name, size, loc, pointing="right"):
    mesh = bpy.data.meshes.new(name + "_mesh")
    s = size
    if pointing == "right":
        verts = [(-s * 0.45, 0, -s * 0.55), (-s * 0.45, 0, s * 0.55), (s * 0.6, 0, 0)]
    else:
        verts = [(s * 0.45, 0, -s * 0.55), (s * 0.45, 0, s * 0.55), (-s * 0.6, 0, 0)]
    mesh.from_pydata(verts, [], [(0, 1, 2)])
    mesh.update()
    obj = new_mesh_obj(name, mesh)
    obj.location = loc
    # mesh is in XZ; already facing -Y? verts y=0, object loc includes y.
    return obj


def setup_world_and_lights(mats):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("STUDIO")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.028, 0.029, 0.031, 1)
    bg.inputs["Strength"].default_value = 0.35

    # Ground
    ground = cube("GROUND", (1.2, 1.2, 0.002), loc=(0, 0.04, -BODY_H * 0.5 - 0.002))
    set_mat(ground, mats["world"])

    def area(name, loc, rot, size, power, color):
        light = bpy.data.lights.new(name, "AREA")
        light.shape = "RECTANGLE"
        light.size = size[0]
        light.size_y = size[1]
        light.energy = power
        light.color = color
        obj = bpy.data.objects.new(name, light)
        obj.location = loc
        obj.rotation_euler = Euler(rot, "XYZ")
        link(obj)
        return obj

    # One studio rig
    area("KEY", (-0.18, -0.28, 0.22), (math.radians(55), 0, math.radians(-28)), (0.28, 0.18), 28, (1.0, 0.98, 0.94))
    area("FILL", (0.22, -0.24, 0.08), (math.radians(70), 0, math.radians(32)), (0.32, 0.22), 10, (0.82, 0.88, 1.0))
    area("RIM", (0.05, 0.22, 0.16), (math.radians(120), 0, math.radians(180)), (0.22, 0.12), 16, (0.95, 0.97, 1.0))
    area("KICK", (-0.05, -0.18, -0.16), (math.radians(20), 0, 0), (0.18, 0.10), 5, (1.0, 0.96, 0.9))


def make_camera(name, loc, look_at, lens):
    cam = bpy.data.cameras.new(name)
    cam.lens = lens
    cam.clip_start = 0.01
    cam.clip_end = 10
    obj = bpy.data.objects.new(name, cam)
    link(obj)
    obj.location = loc
    direction = Vector(look_at) - Vector(loc)
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return obj


def setup_cameras():
    # A) phone master: long lens, ~3.5 deg off-axis, not orthographic
    # Device faces -Y. Camera sits on -Y, yawed 3.5 deg, slight downward tilt.
    yaw = math.radians(3.5)
    pitch = math.radians(1.6)
    dist = 0.62
    loc_a = (
        math.sin(yaw) * dist - 0.006,
        -math.cos(yaw) * dist,
        math.sin(pitch) * dist,
    )
    cam_a = make_camera("CAM_PHONE", loc_a, (-0.006, 0.0, 0.0), lens=85)

    # B) desktop hero: ref-v12 3/4 angle
    yaw_b = math.radians(26)
    pitch_b = math.radians(7)
    dist_b = 0.58
    loc_b = (
        math.sin(yaw_b) * dist_b,
        -math.cos(yaw_b) * dist_b,
        math.sin(pitch_b) * dist_b,
    )
    cam_b = make_camera("CAM_HERO", loc_b, (-0.004, 0.0, 0.0), lens=70)
    return cam_a, cam_b


def configure_cycles(samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "Medium Contrast"


def render_cam(cam, path: Path, res, samples):
    scene = bpy.context.scene
    configure_cycles(samples)
    scene.camera = cam
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    print("RENDERED", path)


def export_screen_rect(screen):
    bpy.context.view_layer.update()
    corners = [screen.matrix_world @ Vector(c) for c in screen.bound_box]
    xs = [c.x for c in corners]
    ys = [c.y for c in corners]
    zs = [c.z for c in corners]
    data = {
        "object": screen.name,
        "world_m": {
            "min": [min(xs), min(ys), min(zs)],
            "max": [max(xs), max(ys), max(zs)],
        },
        "note": "Live UI is overlaid later on SCREEN_EMIT. Front faces -Y.",
    }
    path = ROOT / "screen_rect.json"
    path.write_text(json.dumps(data, indent=2) + "\n")
    print("WROTE", path)


def main():
    args = argv_after_dash()
    GEN.mkdir(parents=True, exist_ok=True)
    RENDERS.mkdir(parents=True, exist_ok=True)
    clear_scene()
    mats = make_materials()
    built = build_device(mats)
    setup_world_and_lights(mats)
    cam_a, cam_b = setup_cameras()
    export_screen_rect(built["screen"])

    if "--save" in args or not args:
        bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
        print("SAVED", BLEND)

    if "--preview" in args:
        render_cam(cam_a, RENDERS / "wip_A_phone_preview.png", (390, 844), 24)
        render_cam(cam_b, RENDERS / "wip_B_hero_preview.png", (960, 540), 24)
    if "--render" in args:
        render_cam(cam_a, RENDERS / "wip_A_phone_1170x2532.png", (1170, 2532), 48)
        # 390-wide plate
        render_cam(cam_a, RENDERS / "wip_A_phone_390.png", (390, 844), 32)
        render_cam(cam_b, RENDERS / "wip_B_hero_2560x1440.png", (2560, 1440), 48)


if __name__ == "__main__":
    main()
