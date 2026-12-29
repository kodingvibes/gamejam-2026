import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from propkit import box, cone, cyl, finish, palette, reset, sphere, torus


# Flame: tobera que se abre y tanques gemelos a la vista. El chorro corto que deja zona de
# fuego se lee en la boca ancha y en el combustible encima.
def main():
    reset()
    mats = palette()
    plate, trim, dark, accent = mats['plate'], mats['trim'], mats['dark'], mats['accent']
    parts = []
    # --- culata y cuerpo ------------------------------------------------
    parts.append(box('stock', (-0.455, 0.0, 0.0), (0.18, 0.115, 0.155), dark))
    parts.append(box('stock_pad', (-0.551, 0.0, 0.0), (0.014, 0.125, 0.175), trim))
    parts.append(box('receiver', (-0.155, 0.0, 0.0), (0.32, 0.145, 0.195), plate))
    parts.append(box('receiver_top', (-0.175, 0.0, 0.118), (0.24, 0.115, 0.032), trim))
    # --- tobera que se abre hacia la boca -------------------------------
    parts.append(cyl('nozzle_base', (0.115, 0.0, 0.005), 0.08, 0.075, dark, segments=18))
    parts.append(cone('nozzle', (0.265, 0.0, 0.005), 0.22, 0.058, 0.098, trim, segments=18))
    parts.append(torus('nozzle_ring', (0.372, 0.0, 0.005), 0.098, 0.011, accent, segments=20))
    parts.append(cyl('nozzle_bore', (0.368, 0.0, 0.005), 0.02, 0.072, dark, segments=18))
    parts.append(sphere('pilot', (0.32, 0.0, 0.005), 0.022, accent, segments=10, rings=6))
    # --- tanques gemelos de combustible ---------------------------------
    for side in (-1.0, 1.0):
        parts.append(cyl('tank%+.0f' % side, (-0.13, side * 0.048, 0.175), 0.32, 0.040, accent, segments=14))
        parts.append(cyl('tank_cap%+.0f' % side, (-0.30, side * 0.048, 0.175), 0.02, 0.046, trim, segments=14))
    parts.append(box('tank_cradle', (-0.13, 0.0, 0.148), (0.26, 0.135, 0.022), trim, width=0.002))
    # --- empunadura -----------------------------------------------------
    parts.append(box('grip', (-0.225, 0.0, -0.16), (0.05, 0.052, 0.15), dark, rotation=(0.0, math.radians(-14), 0.0)))
    parts.append(box('guard', (-0.155, 0.0, -0.09), (0.085, 0.026, 0.012), trim, width=0.002))
    finish(parts, 'flame')

main()
