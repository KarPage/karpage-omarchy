# KarPage Arcade countertop cabinet. Original hardware for this product only.
# Renders the desk and phone plates, button sprites, and a layout map for hit targets.
import json
import math
import os
import sys
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

OUT = "/agent/repos/karpage-omarchy/site/arcade/plates"
MAP = "/tmp/arcade-layout.json"
os.makedirs(OUT, exist_ok=True)
FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
FONT_MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf"

LAYOUT = {}


def reset(samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = samples
    scene.eevee.use_ssr = True
    scene.eevee.use_ssr_refraction = True
    scene.eevee.use_gtao = True
    scene.eevee.gtao_distance = 0.18
    scene.eevee.gtao_factor = 1.15
    scene.eevee.use_bloom = True
    scene.eevee.bloom_intensity = 0.045
    scene.eevee.bloom_threshold = 0.85
    scene.eevee.bloom_radius = 4.2
    scene.eevee.use_soft_shadows = True
    scene.eevee.shadow_cube_size = "1024"
    scene.eevee.shadow_cascade_size = "2048"
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "Medium Contrast"
    scene.view_settings.exposure = -0.18
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.018, 0.02, 0.019, 1)
    bg.inputs[1].default_value = 0.18
    return scene


def mat(name, color, rough=0.45, metal=0.0, emit=None, emit_str=0.0, alpha=1.0, trans=0.0, ior=1.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if "Alpha" in p.inputs:
        p.inputs["Alpha"].default_value = alpha
    if trans and "Transmission Weight" in p.inputs:
        p.inputs["Transmission Weight"].default_value = trans
    elif trans and "Transmission" in p.inputs:
        p.inputs["Transmission"].default_value = trans
    if "IOR" in p.inputs:
        p.inputs["IOR"].default_value = ior
    if emit is not None:
        key = "Emission Color" if "Emission Color" in p.inputs else "Emission"
        if key in p.inputs:
            p.inputs[key].default_value = (*emit, 1)
        if "Emission Strength" in p.inputs:
            p.inputs["Emission Strength"].default_value = emit_str
    if alpha < 1 or trans:
        m.blend_method = "BLEND"
        m.shadow_method = "NONE"
        m.use_screen_refraction = bool(trans)
    return m


def crt_mat(powered, screen_key):
    if screen_key:
        return mat("crt_key", (0.0, 1.0, 0.0), rough=1, metal=0, emit=(0.0, 1.0, 0.0), emit_str=8)
    m = bpy.data.materials.new("crt")
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    base = (0.012, 0.016, 0.014) if powered else (0.006, 0.007, 0.007)
    p.inputs["Base Color"].default_value = (*base, 1)
    p.inputs["Roughness"].default_value = 0.78
    p.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in p.inputs:
        p.inputs["Specular IOR Level"].default_value = 0.18
    elif "Specular" in p.inputs:
        p.inputs["Specular"].default_value = 0.18
    emit = (0.03, 0.07, 0.05) if powered else (0.008, 0.01, 0.009)
    key = "Emission Color" if "Emission Color" in p.inputs else "Emission"
    p.inputs[key].default_value = (*emit, 1)
    p.inputs["Emission Strength"].default_value = 0.22 if powered else 0.04
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 220.0
    wave.inputs["Distortion"].default_value = 0.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.38
    ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1)
    ramp.color_ramp.elements[1].position = 0.62
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["Factor"].default_value = 0.55 if powered else 0.42
    mix.inputs["A"].default_value = (*base, 1)
    mix.inputs["B"].default_value = (0.0, 0.0, 0.0, 1)
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
    return m


def add_cube(name, loc, scale, material, bevel=0.0, segs=4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.object
    ob.name = name
    ob.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = ob.modifiers.new("bev", "BEVEL")
        mod.width = bevel
        mod.segments = segs
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(30)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier="bev")
    ob.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    if hasattr(ob.data, "use_auto_smooth"):
        ob.data.use_auto_smooth = True
        ob.data.auto_smooth_angle = math.radians(40)
    return ob


def add_cyl(name, loc, radius, depth, material, rot=(0, 0, 0), verts=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    ob = bpy.context.object
    ob.name = name
    ob.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return ob


def add_sphere(name, loc, radius, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=radius, location=loc)
    ob = bpy.context.object
    ob.name = name
    ob.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return ob


def text_obj(name, body, loc, size, material, extrude, font_path, rot=(math.radians(90), 0, 0)):
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = body
    curve.size = size
    curve.extrude = extrude
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.font = bpy.data.fonts.load(font_path)
    ob = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    ob.data.materials.append(material)
    return ob


def boolean_cut(target, cutter):
    mod = target.modifiers.new("cut", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.object = cutter
    bpy.context.view_layer.objects.active = target
    target.select_set(True)
    bpy.ops.object.modifier_apply(modifier="cut")
    bpy.data.objects.remove(cutter, do_unlink=True)


def lights(powered=False):
    bpy.ops.object.light_add(type="AREA", location=(0.55, -1.15, 1.15))
    key = bpy.context.object
    key.data.energy = 42
    key.data.size = 1.15
    key.data.color = (1.0, 0.97, 0.92)
    key.rotation_euler = (math.radians(50), 0, math.radians(18))
    bpy.ops.object.light_add(type="AREA", location=(-0.85, -0.7, 0.7))
    fill = bpy.context.object
    fill.data.energy = 16
    fill.data.size = 1.5
    fill.data.color = (0.86, 0.92, 0.9)
    bpy.ops.object.light_add(type="AREA", location=(0.05, 0.65, 0.8))
    rim = bpy.context.object
    rim.data.energy = 10
    rim.data.size = 1.0
    rim.data.color = (0.75, 0.82, 0.8)
    if powered:
        bpy.ops.object.light_add(type="AREA", location=(0.0, -0.12, 0.66))
        mq = bpy.context.object
        mq.data.energy = 8
        mq.data.size = 0.45
        mq.data.color = (1.0, 0.72, 0.38)
        mq.location = (0.0, -0.12, 0.80)
        mq.rotation_euler = (math.radians(80), 0, 0)


def setup_camera(scene, loc, target, lens):
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.object
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    cam.data.clip_start = 0.02
    scene.camera = cam
    return cam


def bent_screen(name, y, sx, sz, z, material, bulge):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=48, y_subdivisions=32, size=1, location=(0, y, z))
    ob = bpy.context.object
    ob.name = name
    ob.rotation_euler = (math.radians(90), 0, 0)
    ob.scale = (sx, sz, 1)
    bpy.ops.object.transform_apply(rotation=True, scale=True)
    mesh = ob.data
    for v in mesh.vertices:
        nx = v.co.x / max(sx * 0.5, 0.001)
        nz = (v.co.z - z) / max(sz * 0.5, 0.001)
        v.co.y -= bulge * (1.0 - min(1.0, nx * nx * 0.78 + nz * nz * 0.78))
    mesh.update()
    ob.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return ob


def mark(name, loc):
    LAYOUT[name] = [round(loc[0], 4), round(loc[1], 4), round(loc[2], 4)]


def build(powered=False, screen_key=False, phone=False):
    LAYOUT.clear()
    paint = mat("paint", (0.045, 0.048, 0.05), rough=0.42, metal=0.18)
    paint_dark = mat("paint_dark", (0.028, 0.03, 0.032), rough=0.46, metal=0.16)
    cheek = mat("cheek", (0.07, 0.074, 0.076), rough=0.32, metal=0.72)
    alu = mat("alu", (0.42, 0.44, 0.45), rough=0.28, metal=0.92)
    alu_dark = mat("alu_dark", (0.16, 0.17, 0.175), rough=0.34, metal=0.86)
    black = mat("black", (0.012, 0.013, 0.014), rough=0.55, metal=0.08)
    well = mat("well", (0.018, 0.02, 0.02), rough=0.5, metal=0.35)
    rubber = mat("rubber", (0.025, 0.025, 0.026), rough=0.88, metal=0.0)
    counter = mat("counter", (0.03, 0.028, 0.026), rough=0.62, metal=0.04)
    ink = mat("ink", (0.08, 0.05, 0.02), rough=0.48, metal=0.04)
    engrave = mat("engrave", (0.78, 0.79, 0.76), rough=0.38, metal=0.35)
    plate = mat("plate", (0.22, 0.23, 0.235), rough=0.3, metal=0.82)
    mq_box = mat("mq_box", (0.04, 0.038, 0.034), rough=0.4, metal=0.2)
    mq_face = mat(
        "mq_face", (0.55, 0.38, 0.16), rough=0.28, metal=0.02,
        emit=(1.0, 0.78, 0.38), emit_str=8.5 if powered else 0.85,
    )
    mq_glow = mat(
        "mq_glow", (0.9, 0.55, 0.18), rough=0.4, metal=0.0,
        emit=(1.0, 0.68, 0.28), emit_str=10.0 if powered else 1.1,
    )
    # EEVEE draws a transmissive pane as a milky sheet. Curved glass is a CSS overlay on the live CRT.
    glass = None
    ball = mat("ball", (0.62, 0.08, 0.07), rough=0.18, metal=0.08)
    shaft = mat("shaft", (0.55, 0.56, 0.58), rough=0.22, metal=0.92)
    led_off = mat("led_off", (0.05, 0.03, 0.02), rough=0.35, metal=0.1)
    led_on = mat("led_on", (0.45, 0.08, 0.04), rough=0.2, metal=0.04, emit=(1.0, 0.16, 0.05), emit_str=6)
    jade = mat("jade", (0.05, 0.2, 0.13), rough=0.22, metal=0.05, emit=(0.22, 0.85, 0.55), emit_str=1.4 if powered else 0.12)
    cart = mat("cart", (0.1, 0.105, 0.11), rough=0.38, metal=0.22)
    gold = mat("gold", (0.62, 0.48, 0.18), rough=0.28, metal=0.85)
    screw = mat("screw", (0.28, 0.29, 0.3), rough=0.3, metal=0.9)
    crt = crt_mat(powered, screen_key)

    add_cube("counter", (0, -0.08, -0.03), (1.55, 1.35, 0.06), counter, 0.006)
    for x in (-0.36, 0.36):
        for y in (-0.16, 0.18):
            add_cyl("foot", (x, y, 0.01), 0.022, 0.02, rubber)

    body = add_cube("body", (0, 0.05, 0.415), (0.90, 0.44, 0.70), paint, 0.014, 5)
    add_cube("cheekL", (-0.462, 0.05, 0.415), (0.028, 0.45, 0.68), cheek, 0.004)
    add_cube("cheekR", (0.462, 0.05, 0.415), (0.028, 0.45, 0.68), cheek, 0.004)
    add_cube("trimL", (-0.448, -0.175, 0.415), (0.006, 0.01, 0.64), alu, 0.001)
    add_cube("trimR", (0.448, -0.175, 0.415), (0.006, 0.01, 0.64), alu, 0.001)
    add_cube("jadeL", (-0.462, -0.178, 0.415), (0.005, 0.008, 0.62), jade, 0.001)
    add_cube("jadeR", (0.462, -0.178, 0.415), (0.005, 0.008, 0.62), jade, 0.001)

    # marquee lightbox
    add_cube("mqbox", (0, 0.02, 0.812), (0.82, 0.22, 0.092), mq_box, 0.006)
    add_cube("mqglow", (0, -0.078, 0.812), (0.74, 0.014, 0.062), mq_glow, 0.001)
    add_cube("mqface", (0, -0.090, 0.812), (0.74, 0.008, 0.064), mq_face, 0.001)
    text_obj("mq", "KARPAGE ARCADE", (0, -0.098, 0.812), 0.034, ink, 0.0008, FONT_BOLD)
    add_cube("mqframeT", (0, -0.086, 0.852), (0.80, 0.012, 0.01), alu_dark, 0.001)
    add_cube("mqframeB", (0, -0.086, 0.772), (0.80, 0.012, 0.01), alu_dark, 0.001)
    add_cube("mqframeL", (-0.392, -0.086, 0.812), (0.012, 0.012, 0.09), alu_dark, 0.001)
    add_cube("mqframeR", (0.392, -0.086, 0.812), (0.012, 0.012, 0.09), alu_dark, 0.001)

    # recessed 4:3 CRT well. NES and Game Boy fill this glass.
    cutter = add_cube("crtcut", (0, -0.12, 0.505), (0.50, 0.18, 0.38), black, 0.0)
    boolean_cut(body, cutter)
    add_cube("wellback", (0, -0.08, 0.505), (0.48, 0.02, 0.36), black, 0.002)
    add_cube("bzT", (0, -0.188, 0.700), (0.58, 0.04, 0.028), alu_dark, 0.003)
    add_cube("bzB", (0, -0.188, 0.310), (0.58, 0.04, 0.028), alu_dark, 0.003)
    add_cube("bzL", (-0.276, -0.188, 0.505), (0.028, 0.04, 0.418), alu_dark, 0.003)
    add_cube("bzR", (0.276, -0.188, 0.505), (0.028, 0.04, 0.418), alu_dark, 0.003)
    add_cube("bzTi", (0, -0.198, 0.682), (0.52, 0.016, 0.012), black, 0.001)
    add_cube("bzBi", (0, -0.198, 0.328), (0.52, 0.016, 0.012), black, 0.001)
    add_cube("bzLi", (-0.242, -0.198, 0.505), (0.012, 0.016, 0.366), black, 0.001)
    add_cube("bzRi", (0.242, -0.198, 0.505), (0.012, 0.016, 0.366), black, 0.001)

    bent_screen("crt", -0.168, 0.456, 0.342, 0.505, crt, 0.028)
    mark("crt", (0.0, -0.20, 0.505))
    mark("crt_tl", (-0.228, -0.20, 0.676))
    mark("crt_br", (0.228, -0.20, 0.334))

    # nameplate and cartridge slot
    add_cube("plate", (0, -0.198, 0.272), (0.36, 0.012, 0.034), plate, 0.0015)
    text_obj("karpage", "KARPAGE", (-0.055, -0.208, 0.273), 0.024, mat("engrave2", (0.72, 0.73, 0.7), 0.35, 0.55), 0.001, FONT_BOLD)
    text_obj("labs", "LABS", (0.112, -0.209, 0.272), 0.018, mat("labsink", (0.55, 0.56, 0.54), 0.35, 0.4), 0.0004, FONT_REG)

    slot_cut = add_cube("slotcut", (0.0, -0.15, 0.226), (0.17, 0.16, 0.038), black, 0.0)
    boolean_cut(body, slot_cut)
    add_cube("slotT", (0.0, -0.208, 0.250), (0.22, 0.016, 0.01), alu, 0.001)
    add_cube("slotB", (0.0, -0.208, 0.202), (0.22, 0.016, 0.01), alu, 0.001)
    add_cube("slotL", (-0.105, -0.208, 0.226), (0.01, 0.016, 0.058), alu, 0.001)
    add_cube("slotR", (0.105, -0.208, 0.226), (0.01, 0.016, 0.058), alu, 0.001)
    add_cube("slotin", (0.0, -0.168, 0.226), (0.18, 0.07, 0.032), black, 0.001)
    add_cube("slotpins", (0.0, -0.188, 0.218), (0.14, 0.006, 0.008), gold, 0.0004)
    mark("slot", (0.0, -0.20, 0.226))

    add_cyl("ledp", (-0.36, -0.198, 0.268), 0.008, 0.01, jade if powered else led_off, rot=(math.radians(90), 0, 0), verts=20)
    add_cyl("leda", (0.36, -0.198, 0.268), 0.008, 0.01, led_on if powered else led_off, rot=(math.radians(90), 0, 0), verts=20)
    mark("led_power", (-0.36, -0.20, 0.268))
    mark("led_play", (0.36, -0.20, 0.268))

    for x, z in ((-0.40, 0.72), (0.40, 0.72), (-0.40, 0.12), (0.40, 0.12)):
        add_cyl("screw", (x, -0.175, z), 0.007, 0.008, screw, rot=(math.radians(90), 0, 0), verts=16)

    btn_metal = mat("svc", (0.46, 0.47, 0.48), rough=0.24, metal=0.78)
    # service fascia on the cabinet face, between the cartridge slot and the deck
    add_cube("fascia", (0, -0.198, 0.178), (0.82, 0.03, 0.07), paint_dark, 0.003)
    service = [
        ("power", "POWER", -0.352),
        ("coin", "COIN", -0.264),
        ("start", "START", -0.176),
        ("pause", "PAUSE", -0.088),
        ("save", "SAVE", 0.00),
        ("load", "LOAD", 0.088),
        ("eject", "EJECT", 0.176),
        ("mute", "MUTE", 0.264),
        ("rom", "ROM", 0.352),
    ]
    for key, label, x in service:
        add_cyl("well_" + key, (x, -0.216, 0.174), 0.018, 0.012, well, rot=(math.radians(90), 0, 0), verts=28)
        add_cyl("svc_" + key, (x, -0.228, 0.174), 0.014, 0.016, btn_metal, rot=(math.radians(90), 0, 0), verts=28)
        text_obj("lab_" + key, label, (x, -0.216, 0.204), 0.0135, engrave, 0.0005, FONT_BOLD)
        mark(key, (x, -0.23, 0.174))

    # control deck sits below the service fascia so the rows stay separate
    add_cube("deck", (0, -0.42, 0.100), (0.86, 0.46, 0.044), paint, 0.006)
    add_cube("decklip", (0, -0.652, 0.100), (0.86, 0.016, 0.046), alu_dark, 0.002)
    add_cube("deckseam", (0, -0.195, 0.122), (0.84, 0.008, 0.008), black, 0.001)

    add_cyl("joybase", (-0.32, -0.52, 0.130), 0.042, 0.016, well, verts=32)
    add_cyl("joyshaft", (-0.32, -0.52, 0.158), 0.008, 0.040, shaft)
    add_sphere("joyball", (-0.32, -0.52, 0.186), 0.026, ball)
    mark("stick", (-0.32, -0.52, 0.186))
    mark("up", (-0.32, -0.52, 0.222))
    mark("down", (-0.32, -0.52, 0.150))
    mark("left", (-0.37, -0.52, 0.186))
    mark("right", (-0.27, -0.52, 0.186))

    colors = [
        ("b", (0.62, 0.09, 0.07), "B", (0.92, 0.86, 0.8)),
        ("a", (0.78, 0.76, 0.7), "A", (0.12, 0.1, 0.08)),
        ("select", (0.72, 0.52, 0.1), "SEL", (0.12, 0.08, 0.02)),
        ("startbtn", (0.1, 0.28, 0.5), "STA", (0.9, 0.93, 0.96)),
    ]
    spots = [(0.18, -0.40), (0.29, -0.40), (0.18, -0.52), (0.29, -0.52)]
    for i, ((x, y), (key, col, label, inkc)) in enumerate(zip(spots, colors)):
        add_cyl("wellb%d" % i, (x, y, 0.128), 0.034, 0.01, well)
        add_cyl("btn%d" % i, (x, y, 0.144), 0.027, 0.02, mat("bcol%d" % i, col, 0.22, 0.04))
        text_obj("ablab%d" % i, label, (x, y - 0.040, 0.127), 0.016, engrave, 0.0005, FONT_BOLD, rot=(0, 0, 0))
        mark(key if key != "startbtn" else "startbtn", (x, y, 0.152))

    knobm = mat("knobm", (0.16, 0.17, 0.175), rough=0.26, metal=0.82)
    ptr = mat("ptr", (0.72, 0.73, 0.7), rough=0.22, metal=0.9)
    add_cyl("kvol", (-0.385, -0.50, 0.148), 0.03, 0.034, knobm)
    add_cyl("kbri", (0.385, -0.50, 0.148), 0.03, 0.034, knobm)
    add_cube("pvol", (-0.385, -0.50, 0.168), (0.006, 0.022, 0.006), ptr, 0.0)
    add_cube("pbri", (0.385, -0.50, 0.168), (0.006, 0.022, 0.006), ptr, 0.0)
    text_obj("vollab", "VOL", (-0.385, -0.555, 0.127), 0.016, engrave, 0.0004, FONT_BOLD, rot=(0, 0, 0))
    text_obj("brilab", "BRI", (0.385, -0.555, 0.127), 0.016, engrave, 0.0004, FONT_BOLD, rot=(0, 0, 0))
    mark("vol", (-0.385, -0.50, 0.148))
    mark("bri", (0.385, -0.50, 0.148))

    # cartridge shelf
    add_cube("shelfback", (0, -0.50, 0.055), (0.80, 0.02, 0.08), paint_dark, 0.002)
    add_cube("shelffloor", (0, -0.64, 0.022), (0.80, 0.30, 0.012), paint_dark, 0.002)
    add_cube("shelflip", (0, -0.785, 0.034), (0.80, 0.012, 0.03), alu_dark, 0.0015)
    labels = [
        (0.55, 0.18, 0.12), (0.15, 0.28, 0.42), (0.62, 0.48, 0.1),
        (0.12, 0.32, 0.18), (0.45, 0.12, 0.1), (0.18, 0.18, 0.4),
        (0.5, 0.42, 0.12), (0.2, 0.14, 0.12), (0.12, 0.28, 0.16),
    ]
    for i in range(9):
        x = -0.32 + i * 0.08
        add_cube("cart%d" % i, (x, -0.68, 0.058), (0.058, 0.028, 0.058), cart, 0.0015)
        lab = mat("clab%d" % i, labels[i], 0.55, 0.0)
        add_cube("clab%d" % i, (x, -0.696, 0.062), (0.046, 0.004, 0.034), lab, 0.0003)

    add_cube("base", (0, -0.28, -0.002), (0.98, 0.78, 0.04), paint_dark, 0.005)
    for i, x in enumerate((-0.07, 0.0, 0.07)):
        add_cyl("slotw%d" % i, (x, -0.50, 0.128), 0.022, 0.01, well)
        add_cyl("slotb%d" % i, (x, -0.50, 0.142), 0.016, 0.016, btn_metal)
        text_obj("slotl%d" % i, str(i + 1), (x, -0.545, 0.127), 0.016, engrave, 0.0004, FONT_BOLD, rot=(0, 0, 0))
        mark("slot%d" % (i + 1), (x, -0.50, 0.144))


def project_layout(scene, cam, w, h):
    out = {}
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    cam_eval = cam.evaluated_get(depsgraph)
    for name, loc in LAYOUT.items():
        co = world_to_camera_view(scene, cam_eval, Vector(loc))
        out[name] = {
            "x": round(co.x * 100, 2),
            "y": round((1.0 - co.y) * 100, 2),
            "in": bool(0 <= co.x <= 1 and 0 <= co.y <= 1 and co.z > 0),
        }
    return out


def render(path, w, h, cam_loc, target, lens):
    scene = bpy.context.scene
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.filepath = path
    cam = setup_camera(scene, cam_loc, target, lens)
    bpy.context.view_layer.update()
    bpy.ops.render.render(write_still=True)
    print("wrote", path)
    return cam


def sprites():
    scene = reset(32)
    scene.render.film_transparent = True
    bpy.ops.object.light_add(type="AREA", location=(0.2, -0.3, 0.35))
    bpy.context.object.data.energy = 70
    bpy.context.object.data.size = 0.45
    colors = {
        "b": (0.62, 0.09, 0.07),
        "a": (0.78, 0.76, 0.7),
        "sel": (0.72, 0.52, 0.1),
        "sta": (0.1, 0.28, 0.5),
        "svc": (0.18, 0.185, 0.19),
    }
    for key, col in colors.items():
        for pressed, suffix in ((False, "up"), (True, "press")):
            scene = reset(32)
            scene.render.film_transparent = True
            bpy.ops.object.light_add(type="AREA", location=(0.2, -0.3, 0.35))
            bpy.context.object.data.energy = 70
            bpy.context.object.data.size = 0.45
            dark = mat("well", (0.04, 0.042, 0.044), rough=0.5, metal=0.4)
            btn = mat("btn", col, rough=0.22, metal=0.08 if key == "svc" else 0.04)
            add_cyl("well", (0, 0, 0), 0.09, 0.028, dark)
            add_cyl("btn", (0, 0, 0.012 - (0.01 if pressed else 0)), 0.072, 0.032, btn)
            render(os.path.join(OUT, "btn-%s-%s.png" % (key, suffix)), 256, 256, (0.0, -0.28, 0.2), (0, 0, 0.02), 50)

    scene = reset(32)
    scene.render.film_transparent = True
    bpy.ops.object.light_add(type="AREA", location=(0.2, -0.3, 0.35))
    bpy.context.object.data.energy = 80
    knobm = mat("knobm", (0.18, 0.19, 0.2), rough=0.26, metal=0.82)
    alu = mat("ptr", (0.72, 0.73, 0.7), rough=0.22, metal=0.9)
    add_cyl("knob", (0, 0, 0), 0.08, 0.055, knobm, rot=(math.radians(90), 0, 0))
    add_cube("ptr", (0, -0.032, 0.04), (0.008, 0.008, 0.036), alu, 0.001)
    render(os.path.join(OUT, "knob.png"), 256, 256, (0.0, -0.32, 0.12), (0, 0, 0.01), 50)


def main():
    maps = {}
    desk_cam = (0.0, -2.46, 0.54)
    desk_target = (0.0, -0.30, 0.28)
    phone_cam = (0.0, -2.28, 0.56)
    phone_target = (0.0, -0.28, 0.28)

    scene = reset(); lights(False); build(False)
    cam = render(os.path.join(OUT, "cab-desk.png"), 1600, 1200, desk_cam, desk_target, 40)
    maps["desk"] = project_layout(scene, cam, 1600, 1200)

    scene = reset(); lights(True); build(True)
    render(os.path.join(OUT, "cab-desk-on.png"), 1600, 1200, desk_cam, desk_target, 40)

    scene = reset(); lights(False); build(False, screen_key=True)
    render(os.path.join(OUT, "cab-key.png"), 1600, 1200, desk_cam, desk_target, 40)

    scene = reset(); lights(False); build(False, phone=True)
    cam = render(os.path.join(OUT, "cab-phone.png"), 900, 1100, phone_cam, phone_target, 38)
    maps["phone"] = project_layout(scene, cam, 900, 1100)

    scene = reset(); lights(True); build(True, phone=True)
    render(os.path.join(OUT, "cab-phone-on.png"), 900, 1100, phone_cam, phone_target, 38)

    if "--plates" not in sys.argv:
        sprites()
    with open(MAP, "w") as f:
        json.dump(maps, f, indent=2)
    print("LAYOUT", MAP)
    print("ALL RENDERS DONE")


if __name__ == "__main__":
    main()
