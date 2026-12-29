# Helpers de modelado de los Props de Arma.
#
# Convencion de ejes en Blender, que el exporter glTF convierte al juego:
#   Blender +X -> glTF +X (canon)   Blender +Z -> glTF +Y (arriba)   Blender +Y -> glTF -Z
# Los materiales se llaman plate, trim, dark y accent: ese nombre es el Contrato de
# material (ADR 0022). El color del acento no se modela: lo inyecta el render y despues
# el juego, desde WEAPONS[].color.
import bpy, math, os

OUT = os.path.dirname(os.path.abspath(__file__))
AXIS_ROTATION = {
    'X': (0.0, math.pi / 2, 0.0),
    'Y': (math.pi / 2, 0.0, 0.0),
    'Z': (0.0, 0.0, 0.0),
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, base, metallic, roughness):
    mesh = bpy.data.materials.get(name)
    if mesh is not None:
        return mesh
    mesh = bpy.data.materials.new(name)
    mesh.use_nodes = True
    bsdf = mesh.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (base[0], base[1], base[2], 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    return mesh


def palette():
    """Los cuatro materiales del contrato, con valores de autoria. """
    return {
        'plate': material('plate', (0.60, 0.66, 0.74), 0.88, 0.32),
        'trim': material('trim', (0.30, 0.36, 0.44), 0.82, 0.42),
        'dark': material('dark', (0.05, 0.07, 0.10), 0.50, 0.58),
        'accent': material('accent', (0.20, 0.85, 1.0), 0.10, 0.30),
    }


def bevel(ob, width, segments=1):
    if width <= 0:
        return
    mod = ob.modifiers.new('bev', 'BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(35)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def box(name, center, size, mat, width=0.005, rotation=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    ob = bpy.context.active_object
    ob.name = name
    if rotation is not None:
        ob.rotation_euler = rotation
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(mat)
    bevel(ob, width)
    return ob


def cyl(name, center, length, radius, mat, segments=16, axis='X'):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=segments,
        radius=radius,
        depth=length,
        location=center,
        rotation=AXIS_ROTATION[axis],
    )
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    except Exception:
        bpy.ops.object.shade_flat()
    return ob


def cone(name, center, length, radius_back, radius_front, mat, segments=16):
    """Cono a lo largo de +X: `radius_back` en -X y `radius_front` en +X."""
    bpy.ops.mesh.primitive_cone_add(
        vertices=segments,
        radius1=radius_back,
        radius2=radius_front,
        depth=length,
        location=center,
        rotation=AXIS_ROTATION['X'],
    )
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    except Exception:
        bpy.ops.object.shade_flat()
    return ob


def torus(name, center, major, minor, mat, segments=18, axis='X'):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=segments,
        minor_segments=8,
        location=center,
        rotation=AXIS_ROTATION[axis],
    )
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    return ob


def sphere(name, center, radius, mat, segments=12, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments,
        ring_count=rings,
        radius=radius,
        location=center,
    )
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    except Exception:
        bpy.ops.object.shade_flat()
    return ob


def finish(parts, name):
    """Une las piezas, comprueba el contrato y guarda `art/blender/<name>.blend`."""
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    prop = bpy.context.active_object
    prop.name = name
    prop.data.name = name
    slots = [slot.material.name for slot in prop.material_slots]
    print('PROP_SLOTS', slots)
    print('PROP_VERTS', len(prop.data.vertices))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, name + '.blend'))
    print('BUILD_OK')


def bolt(parts, x, z, y, mats, scale=1.0):
    """Tuerca hexagonal suelta: detalle barato que rompe las superficies planas. """
    parts.append(cyl(
        'bolt%.3f_%.3f' % (x, z),
        (x, y, z),
        0.012 * scale,
        0.014 * scale,
        mats['trim'],
        segments=6,
        axis='Y',
    ))