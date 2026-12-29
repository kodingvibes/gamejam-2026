# Exporta un prop de Arma desde su .blend: GLB, PNG del icono y manifiesto con los hashes.
#
# Un solo comando emite los dos artefactos (ADR 0022): si el GLB y el PNG no salen juntos,
# un modelo nuevo puede convivir con un icono viejo sin que nadie lo note.
#
#   blender -b -P art/blender/export.py -- --id plasma --color 40e0ff --icon 256
#
# Falla si un material no cae en un rol del Contrato de material, si falta alguno o si el
# prop no se puede normalizar: el error tiene que romper la exportacion, no el juego.
import bpy, hashlib, json, math, os, sys
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ROLES = ('plate', 'trim', 'dark', 'accent')


def args():
    argv = sys.argv
    rest = argv[argv.index('--') + 1:] if '--' in argv else []
    parsed = {'id': None, 'color': None, 'icon': '256', 'preview': None}
    index = 0
    while index < len(rest):
        key = rest[index].lstrip('-')
        if key in parsed and index + 1 < len(rest):
            parsed[key] = rest[index + 1]
            index += 2
            continue
        raise SystemExit('argumento desconocido: ' + rest[index])
    if parsed['id'] is None or parsed['color'] is None:
        raise SystemExit('faltan --id y --color')
    return parsed


def sha256(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as handle:
        for chunk in iter(lambda: handle.read(65536), b''):
            digest.update(chunk)
    return digest.hexdigest()


def rel(path):
    return os.path.relpath(path, ROOT).replace(os.sep, '/')


def check_contract(prop):
    names = [slot.material.name if slot.material else None for slot in prop.material_slots]
    missing = [role for role in ROLES if role not in names]
    unknown = [name for name in names if name not in ROLES]
    if missing:
        raise SystemExit('faltan materiales del contrato: ' + ', '.join(missing))
    if unknown:
        raise SystemExit('materiales fuera del contrato: ' + ', '.join(str(n) for n in unknown))
    return sorted(set(names))


def normalize(prop, target_length):
    bpy.ops.object.select_all(action='DESELECT')
    prop.select_set(True)
    bpy.context.view_layer.objects.active = prop
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    coords = [vertex.co for vertex in prop.data.vertices]
    low = Vector((min(c.x for c in coords), min(c.y for c in coords), min(c.z for c in coords)))
    high = Vector((max(c.x for c in coords), max(c.y for c in coords), max(c.z for c in coords)))
    center = (low + high) / 2.0
    scale = target_length / (high.x - low.x)
    prop.data.transform(Matrix.Translation(-center))
    prop.data.transform(Matrix.Scale(scale, 4))
    prop.data.update()
    coords = [vertex.co for vertex in prop.data.vertices]
    low = Vector((min(c.x for c in coords), min(c.y for c in coords), min(c.z for c in coords)))
    high = Vector((max(c.x for c in coords), max(c.y for c in coords), max(c.z for c in coords)))
    return (high - low), scale


def emission(color, strength):
    return (color[0], color[1], color[2], 1.0)


def setup_render(color, icon, transparent, radius):
    scene = bpy.context.scene
    engines = [item.identifier for item in scene.render.bl_rna.properties['engine'].enum_items]
    for candidate in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'CYCLES'):
        if candidate in engines:
            scene.render.engine = candidate
            break
    if scene.render.engine == 'CYCLES':
        scene.cycles.samples = 64
        scene.cycles.use_denoising = True
    scene.render.resolution_x = icon
    scene.render.resolution_y = icon
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0.0

    # Camara en coordenadas de juego (0.55, 0.42, 1.75) mirando al origen: es la misma que
    # usa WEAPON_ART para la captura, asi el icono muestra el mismo costado que el Pedestal.
    # Direccion fija -de costado y por encima, el mismo lado que el Pedestal- y distancia
    # calculada desde la esfera del prop: asi el icono encuadra solo, sin numeros por Arma.
    camera_data = bpy.data.cameras.new('icon_camera')
    camera_data.angle = math.radians(30.0)
    camera = bpy.data.objects.new('icon_camera', camera_data)
    aim = Vector((0.0, 0.0, 0.02))
    view = Vector((0.55, -1.75, 0.42)) - aim
    distance = radius / math.sin(math.radians(15.0)) * 1.06
    camera.location = aim + view.normalized() * distance
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.rotation_euler = (aim - camera.location).to_track_quat('-Z', 'Y').to_euler()

    world = bpy.data.worlds.new('icon_world')
    world.use_nodes = True
    background = world.node_tree.nodes['Background']
    background.inputs['Color'].default_value = (0.03, 0.05, 0.07, 1.0)
    background.inputs['Strength'].default_value = 0.55
    scene.world = world

    key_data = bpy.data.lights.new('key', 'AREA')
    key_data.energy = 115
    key_data.size = 2.0
    key_data.color = (1.0, 1.0, 1.0)
    key = bpy.data.objects.new('key', key_data)
    key.location = (-1.4, -2.4, 2.2)
    key.rotation_euler = (Vector((0, 0, 0)) - key.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(key)

    fill_data = bpy.data.lights.new('fill', 'POINT')
    fill_data.energy = 9
    # Relleno apenas teñido: con el color puro del Arma el metal entero se tinta y la
    # silueta pierde el gris que la hace leer como casco.
    fill_data.color = (0.5 + color[0] * 0.5, 0.5 + color[1] * 0.5, 0.5 + color[2] * 0.5)
    fill_data.shadow_soft_size = 0.8
    fill = bpy.data.objects.new('fill', fill_data)
    fill.location = (-1.2, -1.4, -0.6)
    scene.collection.objects.link(fill)

    rim_data = bpy.data.lights.new('rim', 'AREA')
    rim_data.energy = 46
    rim_data.size = 1.6
    rim_data.color = (0.55, 0.85, 1.0)
    rim = bpy.data.objects.new('rim', rim_data)
    rim.location = (0.9, 1.8, 1.1)
    rim.rotation_euler = (Vector((0, 0, 0)) - rim.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(rim)


def light_accent(color, strength):
    accent = bpy.data.materials.get('accent')
    if accent is None or not accent.use_nodes:
        raise SystemExit('el material accent no tiene nodos')
    bsdf = accent.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Emission Color'].default_value = emission(color, strength)
    bsdf.inputs['Emission Strength'].default_value = strength
    bsdf.inputs['Base Color'].default_value = (
        color[0] * 0.5,
        color[1] * 0.5,
        color[2] * 0.5,
        1.0,
    )


def main():
    options = args()
    weapon = options['id']
    icon = int(options['icon'])
    hex_color = options['color'].lstrip('#')
    color = tuple(int(hex_color[index:index + 2], 16) / 255.0 for index in (0, 2, 4))

    blend = os.path.join(ROOT, 'art', 'blender', weapon + '.blend')
    if not os.path.exists(blend):
        raise SystemExit('no existe el .blend: ' + rel(blend))
    bpy.ops.wm.open_mainfile(filepath=blend)

    prop = bpy.data.objects.get(weapon)
    if prop is None:
        meshes = [ob for ob in bpy.data.objects if ob.type == 'MESH']
        if len(meshes) != 1:
            raise SystemExit('no hay un objeto ' + weapon + ' ni un unico mesh')
        prop = meshes[0]

    roles = check_contract(prop)
    size, scale = normalize(prop, 1.0)

    glb_dir = os.path.join(ROOT, 'public', 'models', 'armas')
    os.makedirs(glb_dir, exist_ok=True)
    glb = os.path.join(glb_dir, weapon + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=glb,
        export_format='GLB',
        export_apply=True,
        export_materials='EXPORT',
        # El prop se pinta con materiales del juego, no con texturas: los UVs solo suman
        # bytes y vertices partidos por lado de costura.
        export_texcoords=False,
        export_cameras=False,
        export_lights=False,
    )

    radius = 0.5 * math.sqrt(size.x ** 2 + size.y ** 2 + size.z ** 2)
    light_accent(color, 1.15)
    setup_render(color, icon, True, radius)
    png = os.path.join(glb_dir, weapon + '.png')
    bpy.context.scene.render.filepath = png
    bpy.ops.render.render(write_still=True)

    if options['preview'] is not None:
        bpy.context.scene.render.film_transparent = False
        bpy.context.scene.render.filepath = options['preview']
        bpy.ops.render.render(write_still=True)

    manifest_path = os.path.join(glb_dir, 'manifest.json')
    manifest = {}
    if os.path.exists(manifest_path):
        with open(manifest_path, 'r', encoding='utf-8') as handle:
            manifest = json.load(handle)
    manifest.setdefault('armas', {})
    manifest['armas'][weapon] = {
        'blend': rel(blend),
        'blendSha256': sha256(blend),
        'glb': rel(glb),
        'glbSha256': sha256(glb),
        'png': rel(png),
        'pngSha256': sha256(png),
        'icon': icon,
        'largo': round(size.x, 4),
        'materiales': roles,
        'color': '#' + hex_color,
        'blender': bpy.app.version_string,
    }
    with open(manifest_path, 'w', encoding='utf-8') as handle:
        json.dump(manifest, handle, indent=2, sort_keys=True)
        handle.write('\n')

    print('EXPORT_OK', weapon, rel(glb), rel(png))
    print('EXPORT_SIZE', round(size.x, 4), round(size.y, 4), round(size.z, 4), 'escala', round(scale, 4))


main()