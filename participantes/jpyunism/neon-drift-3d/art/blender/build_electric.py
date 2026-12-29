import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from propkit import box, cone, cyl, finish, palette, reset, sphere, torus


# Electric: bobina y horquilla de tres puntas. El rayo en cono sale de las puntas, asi que
# el prop las muestra separadas y enfrentadas al enemigo.
def main():
    reset()
    mats = palette()
    plate, trim, dark, accent = mats['plate'], mats['trim'], mats['dark'], mats['accent']
    parts = []
    # --- culata y cuerpo ------------------------------------------------
    parts.append(box('stock', (-0.44, 0.0, 0.0), (0.18, 0.10, 0.14), dark))
    parts.append(box('stock_pad', (-0.536, 0.0, 0.0), (0.014, 0.11, 0.16), trim))
    parts.append(box('receiver', (-0.145, 0.0, 0.0), (0.30, 0.128, 0.175), plate))
    parts.append(box('receiver_top', (-0.165, 0.0, 0.104), (0.21, 0.10, 0.03), trim))
    parts.append(box('accent_panel', (-0.21, 0.0, 0.124), (0.10, 0.058, 0.014), accent))
    # --- bobina: tres anillos sobre el nucleo ---------------------------
    parts.append(cyl('core', (0.115, 0.0, 0.0), 0.24, 0.040, dark, segments=16))
    for index in range(3):
        parts.append(torus('coil%d' % index, (0.06 + index * 0.062, 0.0, 0.0), 0.072, 0.012, trim, segments=18))
    parts.append(torus('coil_core', (0.19, 0.0, 0.0), 0.038, 0.016, accent, segments=16))
    # --- horquilla: tres puntas en triangulo ----------------------------
    for index in range(3):
        angle = math.radians(90.0 + index * 120.0)
        y = math.cos(angle) * 0.070
        z = math.sin(angle) * 0.070
        parts.append(cyl('prong%d' % index, (0.30, y, z), 0.26, 0.0105, plate, segments=10))
        parts.append(box('prong_base%d' % index, (0.175, y, z), (0.03, 0.026, 0.026), trim, width=0.002))
        parts.append(sphere('tip%d' % index, (0.437, y, z), 0.025, accent, segments=10, rings=6))
    # --- empunadura -----------------------------------------------------
    parts.append(box('grip', (-0.205, 0.0, -0.148), (0.05, 0.05, 0.14), dark, rotation=(0.0, math.radians(-12), 0.0)))
    parts.append(box('guard', (-0.135, 0.0, -0.085), (0.085, 0.026, 0.012), trim, width=0.002))
    finish(parts, 'electric')

main()
