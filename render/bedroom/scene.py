"""Builds the home page bedroom and renders it one light at a time.

Run:  /Applications/Blender.app/Contents/MacOS/Blender -b -P render/bedroom/scene.py -- [--preview] [--only pass,pass]
Then: see render/bedroom/README.md for packing the passes into public/room.

Units are metres. The main wall is the plane y = 0, the window wall is x = WX,
z is up. Every light is white here: colour and brightness are set live in the
shader (src/components/room/roomShader.js), which adds the passes together.
"""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = "--preview" in argv
ONLY = argv[argv.index("--only") + 1].split(",") if "--only" in argv else None
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "passes")
os.makedirs(OUT, exist_ok=True)
random.seed(4)

W, H = (1280, 720) if PREVIEW else (2560, 1440)
SAMPLES = 96 if PREVIEW else 700

WX = -1.9                       # window wall
WIN_Y, WIN_Z = (-1.5, -0.3), (1.2, 2.7)
CEIL = 3.2
BEAM = (0.1, 1.88, 1.02)        # projector circle on the wall: x, z, radius
CAM, PITCH, LENS = Vector((0.1, -3.45, 0.68)), 17.0, 20.0

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
C = bpy.context

# ───────── helpers ─────────
def mat(name, color, rough=0.8, metal=0.0, bump=None, sheen=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Sheen Weight"].default_value = sheen
    if bump:
        prev = None
        co = nt.nodes.new("ShaderNodeTexCoord")
        for scale, dist in bump:
            n = nt.nodes.new("ShaderNodeTexNoise")
            n.inputs["Scale"].default_value = scale
            n.inputs["Detail"].default_value = 5
            nt.links.new(co.outputs["Object"], n.inputs["Vector"])
            bp = nt.nodes.new("ShaderNodeBump")
            bp.inputs["Distance"].default_value = dist
            nt.links.new(n.outputs["Fac"], bp.inputs["Height"])
            if prev: nt.links.new(prev.outputs["Normal"], bp.inputs["Normal"])
            prev = bp
        nt.links.new(prev.outputs["Normal"], b.inputs["Normal"])
    return m

def box(name, lo, hi, material, bevel=0.0):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector([(lo[i] + hi[i]) / 2 + v.co[i] * (hi[i] - lo[i]) for i in range(3)])
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); C.collection.objects.link(o)
    o.data.materials.append(material)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 4
        smooth(o)
    return o

def quad(name, pts, material):
    me = bpy.data.meshes.new(name); me.from_pydata(pts, [], [(0, 1, 2, 3)]); me.update()
    o = bpy.data.objects.new(name, me); C.collection.objects.link(o)
    o.data.materials.append(material); return o

def smooth(o):
    for p in o.data.polygons: p.use_smooth = True

def emit(strength):
    m = bpy.data.materials.new("emit"); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission"); e.inputs["Strength"].default_value = strength
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], out.inputs["Surface"]); return m

def bake(o):
    """Freeze a simulated object into a plain mesh."""
    dg = C.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); o.data = me; smooth(o)

# ───────── materials ─────────
plaster = mat("plaster", (0.74, 0.72, 0.69), 0.9, bump=[(3.2, 0.012), (150, 0.0016)])
paint = mat("paint", (0.78, 0.77, 0.75), 0.45)
linen = mat("linen", (0.70, 0.68, 0.65), 0.95, bump=[(900, 0.0005)], sheen=0.35)
linen2 = mat("linen2", (0.60, 0.57, 0.54), 0.95, bump=[(900, 0.0005)], sheen=0.35)
alu = mat("alu", (0.17, 0.17, 0.18), 0.38, 0.85)
keys = mat("keys", (0.018, 0.018, 0.02), 0.5)
glass_black = mat("bezel", (0.006, 0.006, 0.007), 0.12)
wood = mat("wood", (0.30, 0.19, 0.11), 0.6)

# ───────── room shell ─────────
wall = quad("wall", [(WX, 0, 0), (3.6, 0, 0), (3.6, 0, CEIL), (WX, 0, CEIL)], plaster)
quad("ceiling", [(WX, 0, CEIL), (3.6, 0, CEIL), (3.6, -5.2, CEIL), (WX, -5.2, CEIL)], paint)
quad("floor", [(WX, 0, 0), (3.6, 0, 0), (3.6, -5.2, 0), (WX, -5.2, 0)], wood)
quad("right", [(3.6, 0, 0), (3.6, -5.2, 0), (3.6, -5.2, CEIL), (3.6, 0, CEIL)], plaster)
quad("back", [(WX, -5.2, 0), (3.6, -5.2, 0), (3.6, -5.2, CEIL), (WX, -5.2, CEIL)], plaster)
(y0, y1), (z0, z1) = WIN_Y, WIN_Z
D = 0.16  # wall thickness at the window
for n, a, b in [("w1", (-5.2, 0), (y0, CEIL)), ("w2", (y1, 0), (0, CEIL)),
                ("w3", (y0, 0), (y1, z0)), ("w4", (y0, z1), (y1, CEIL))]:
    box(n, (WX - D, a[0], a[1]), (WX, b[0], b[1]), plaster)
f = 0.045
for n, lo, hi in [
    ("f1", (y0, z0), (y0 + f, z1)), ("f2", (y1 - f, z0), (y1, z1)),
    ("f3", (y0, z0), (y1, z0 + f)), ("f4", (y0, z1 - f), (y1, z1)),
    ("m1", ((y0 + y1) / 2 - .014, z0), ((y0 + y1) / 2 + .014, z1)),
    ("m2", (y0, 2.06), (y1, 2.088))]:
    box(n, (WX - D + .02, lo[0], lo[1]), (WX - D + .065, hi[0], hi[1]), paint, .004)
box("sill", (WX - .02, y0 - .05, z0 - .035), (WX + .07, y1 + .05, z0), paint, .006)
box("skirt", (WX, -.018, 0), (3.6, 0, .11), paint, .004)

# curtain, gathered at the near side of the window
me = bpy.data.meshes.new("curtain"); vs, fs = [], []
NU, NV = 260, 60
for j in range(NV + 1):
    v = j / NV
    for i in range(NU + 1):
        u = i / NU
        ph = u * math.pi * 2 * 8.5 + noise.noise(Vector((u * 4, v * .7, 2))) * 2.2
        amp = .042 * (.75 + .35 * v)
        vs.append((WX + .1 + math.sin(ph) * amp, -2.12 + u * .66 + math.cos(ph * .5) * .01 + noise.noise(Vector((u * 3, v * 2, 7))) * .02, CEIL - .12 - v * 2.95))
for j in range(NV):
    for i in range(NU):
        a = j * (NU + 1) + i; fs.append((a, a + 1, a + NU + 2, a + NU + 1))
me.from_pydata(vs, [], fs); me.update()
cur = bpy.data.objects.new("curtain", me); C.collection.objects.link(cur)
cur.data.materials.append(linen); smooth(cur)

# ───────── bed ─────────
mattress = box("mattress", (-1.15, -4.6, .14), (2.05, -.06, .47), linen2, .07)
mattress.modifiers.new("c", "COLLISION")

def sim(o, frames, **kw):
    m = o.modifiers.new("cloth", "CLOTH"); s = m.settings
    s.quality = 8
    for k, v in kw.items(): setattr(s, k, v)
    m.point_cache.frame_end = frames
    for fr in range(1, frames + 1): S.frame_set(fr)
    bake(o)

bpy.ops.mesh.primitive_grid_add(x_subdivisions=230, y_subdivisions=280, size=1, location=(.4, -2.36, .56))
duvet = C.object; duvet.name = "duvet"
duvet.scale = (3.7, 4.55, 1); bpy.ops.object.transform_apply(location=False)
for v in duvet.data.vertices:
    v.co.z += .07 * noise.noise(Vector((v.co.x * 1.6, v.co.y * 1.6, 3))) + .02 * noise.noise(Vector((v.co.x * 6, v.co.y * 6, 9)))
duvet.data.materials.append(linen)
sim(duvet, 26 if PREVIEW else 44, mass=.4, shrink_min=-.16, bending_stiffness=1.2, tension_stiffness=12, compression_stiffness=12)
ss = duvet.modifiers.new("s", "SUBSURF"); ss.levels = ss.render_levels = 1

def pillow(name, loc, rot, size, material, seed):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=70, y_segments=50, size=.5)
    top = bm.verts[:]
    geo = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])
    low = [g for g in geo["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.reverse_faces(bm, faces=[g for g in geo["geom"] if isinstance(g, bmesh.types.BMFace)])
    for v in low: v.co.z -= .02
    for v in top: v.co.z += .02
    for v in bm.verts:
        edge = max(abs(v.co.x), abs(v.co.y))
        if edge > .4999: v.co.z = 0
        v.co.x *= size[0]; v.co.y *= size[1]
        v.co.z += .004 * noise.noise(Vector((v.co.x * 9, v.co.y * 9, seed)))
    # weld only the rim, so the two sheets are sewn like a real cover
    rim = [v for v in bm.verts if v.is_boundary]
    bmesh.ops.remove_doubles(bm, verts=rim, dist=.0045)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); C.collection.objects.link(o)
    o.data.materials.append(material); C.view_layer.objects.active = o
    g = S.use_gravity; S.use_gravity = False
    mattress.hide_viewport = True
    sim(o, 34, use_pressure=True, uniform_pressure_force=4.2, mass=.3, shrink_min=-.03, bending_stiffness=.4, tension_stiffness=15, compression_stiffness=15)
    S.use_gravity = g
    # settle: flatten a little and slump
    for v in o.data.vertices:
        v.co.z *= .8
        v.co.z += .05 * noise.noise(Vector((v.co.x * 2.4, v.co.y * 2.4, seed + 5)))
    o.location = loc; o.rotation_euler = [math.radians(a) for a in rot]
    s2 = o.modifiers.new("s", "SUBSURF"); s2.levels = s2.render_levels = 1
    return o

pillow("p1", (1.32, -2.05, .70), (24, -14, -24), (.86, .60), linen, 1)
pillow("p2", (1.45, -.52, .76), (58, 4, -6), (.92, .62), linen2, 2)
pillow("p3", (-.95, -.50, .70), (50, -6, 10), (.86, .58), linen, 3)

# ───────── laptop ─────────
LAP = bpy.data.objects.new("lap", None); C.collection.objects.link(LAP)
LW, LD, LT = .355, .248, .012
parts = [box("base", (-LW / 2, -LD, 0), (LW / 2, 0, LT), alu, .005)]
parts.append(box("well", (-LW * .43, -LD * .56, LT - .0004), (LW * .43, -LD * .08, LT + .0003), keys))
kw = LW * .84 / 14
for r in range(5):
    for c in range(14):
        if r == 4 and 4 <= c <= 8:
            if c > 4: continue
            w = kw * 5
        else: w = kw
        x = -LW * .42 + c * kw; y = -LD * .10 - r * LD * .088
        parts.append(box("k", (x + .0011, y - LD * .088 + .0011, LT), (x + w - .0011, y - .0011, LT + .0016), keys, .0006))
parts.append(box("pad", (-.062, -LD * .95, LT), (.062, -LD * .61, LT + .0004), alu, .0002))
LID = bpy.data.objects.new("lid", None); C.collection.objects.link(LID)
LID.parent = LAP; LID.location = (0, 0, LT); LID.rotation_euler = (math.radians(-17), 0, 0)
LH = .235
lid = [box("lidb", (-LW / 2, -.002, 0), (LW / 2, .004, LH), alu, .003),
       box("bezel", (-LW / 2 + .003, -.0026, .003), (LW / 2 - .003, -.0018, LH - .003), glass_black, .0003)]
b0, b1, b2, b3 = -LW / 2 + .009, LW / 2 - .009, .012, LH - .009
screen_local = [(b0, -.0032, b2), (b1, -.0032, b2), (b1, -.0032, b3), (b0, -.0032, b3)]
screen = quad("screen", screen_local, glass_black)
for p in lid + [screen]: p.parent = LID
for p in parts: p.parent = LAP
LAP.location = (.44, -2.42, .565); LAP.rotation_euler = (math.radians(2), math.radians(-2), math.radians(9))
C.view_layer.update()
# rest it on the duvet
dg = C.evaluated_depsgraph_get(); hi = -9
for sx in (-.17, 0, .17):
    for sy in (-.24, -.12, 0):
        p = LAP.matrix_world @ Vector((sx, sy, 0))
        ok, loc, *_ = S.ray_cast(dg, Vector((p.x, p.y, .5 + 1)), Vector((0, 0, -1)))
        h = duvet.closest_point_on_mesh(duvet.matrix_world.inverted() @ p)
        hi = max(hi, (duvet.matrix_world @ h[1]).z)
LAP.location.z = hi - .006
C.view_layer.update()

# ───────── camera ─────────
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); C.collection.objects.link(cam)
cam.data.lens = LENS; cam.data.sensor_width = 36; cam.location = CAM; cam.data.clip_start = .01
cam.rotation_euler = (math.radians(90 + PITCH), 0, 0); S.camera = cam
corners = [list(LID.matrix_world @ Vector(p)) for p in screen_local]
json.dump({"cam": list(CAM), "pitch": PITCH, "tanX": 18 / LENS, "aspect": W / H, "beam": BEAM,
           "windowX": WX - D + .04, "windowY": WIN_Y, "windowZ": WIN_Z, "ceiling": CEIL, "screen": corners},
          open(os.path.join(OUT, "camera.json"), "w"), indent=1)

# ───────── lights: camera-invisible emitters, one per pass ─────────
def area(name, loc, rot, sx, sy, power):
    l = bpy.data.lights.new(name, "AREA"); l.shape = "RECTANGLE"; l.size = sx; l.size_y = sy; l.energy = power
    o = bpy.data.objects.new(name, l); C.collection.objects.link(o)
    o.location = loc; o.rotation_euler = [math.radians(a) for a in rot]; o.visible_camera = False; o.visible_glossy = False
    return o
cy, cz = (y0 + y1) / 2, (z0 + z1) / 2
sky = area("sky", (WX - D - .02, cy, cz), (0, -90, 0), z1 - z0, y1 - y0, 60)
spot = area("beam", (BEAM[0], -.004, BEAM[1]), (-90, 0, 0), BEAM[2] * 2, BEAM[2] * 2, 40); spot.data.shape = "DISK"
patch = area("sun", (.15, -.004, 1.55), (-90, 0, 0), 2.5, 1.4, 40)
glow = area("screen_light", (0, 0, 0), (0, 0, 0), .33, .2, 1.2)
glow.matrix_world = LID.matrix_world
glow.parent = LID; glow.matrix_parent_inverse.identity(); glow.location = (0, -.005, LH / 2); glow.rotation_euler = (math.radians(-90), 0, 0)
# raking light, used only to read the plaster's relief
rake_l = area("rake_l", (-4.4, -1.9, 2.5), (0, 0, 0), .3, .3, 400)
rake_b = area("rake_b", (.3, -.9, .9), (0, 0, 0), .15, .15, 60)
for o in (rake_l, rake_b):
    o.rotation_euler = (Vector((.1, 0, 1.8)) - o.location).to_track_quat("-Z", "Y").to_euler()
lights = {"sky": [sky], "beam": [spot], "sun": [patch], "screen": [glow]}

# ───────── render ─────────
S.render.engine = "CYCLES"
try:
    p = C.preferences.addons["cycles"].preferences; p.compute_device_type = "METAL"; p.get_devices()
    for d in p.devices: d.use = d.type == "METAL"
    S.cycles.device = "GPU"
except Exception as e: print("CPU render:", e)
S.world = bpy.data.worlds.new("w"); S.world.use_nodes = True
S.world.node_tree.nodes["Background"].inputs[1].default_value = 0
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, H, 100
S.view_settings.view_transform = "Raw" if "Raw" in [i.identifier for i in S.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
S.render.image_settings.file_format = "OPEN_EXR"; S.render.image_settings.color_depth = "32"
S.cycles.max_bounces = 8; S.cycles.diffuse_bounces = 6; S.cycles.use_denoising = True
S.cycles.sample_clamp_indirect = 4

every = [sky, spot, patch, glow, rake_l, rake_b]
def render(name, on, samples=SAMPLES):
    if ONLY and name not in ONLY: return
    for l in every: l.hide_render = l not in on
    S.cycles.samples = samples
    S.render.filepath = os.path.join(OUT, name + ".exr")
    bpy.ops.render.render(write_still=True); print("PASS", name, flush=True)

for n, on in lights.items(): render(n, on)

# relief: raking light on the wall only, direct light only
others = [o for o in S.objects if o.type == "MESH" and o is not wall]
for o in others: o.hide_render = True
S.cycles.max_bounces = 0
render("relief_l", [rake_l], SAMPLES // 2); render("relief_b", [rake_b], SAMPLES // 2)

# masks: main wall white / window opening / everything else black
for o in others: o.hide_render = False
black, white = emit(0), emit(1)
for o in S.objects:
    if o.type == "MESH":
        o.data.materials.clear(); o.data.materials.append(white if o is wall else black)
S.cycles.use_denoising = False
render("mask_wall", [], 64)
wall.data.materials[0] = black
S.world.node_tree.nodes["Background"].inputs[1].default_value = 1
S.world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
render("mask_window", [], 64)
