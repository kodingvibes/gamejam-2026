import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from propkit import box, cone, cyl, finish, palette, reset, sphere, torus


# Pulse: tres canones apilados. El Arma dispara tres perlas por tiro, asi que el prop tiene
# que mostrar tres bocas desde cualquier lado.
def main():
    reset()
    mats = palette()
    plate, trim, dark, accent = mats['plate'], mats['trim'], mats['dark'], mats['accent']
    parts = []
    # --- culata ---------------------------------------------------------
    parts.append(box('stock', (-0.455, 0.0, 0.0), (0.19, 0.088, 0.135), dark))
    parts.append(box('stock_pad', (-0.556, 0.0, 0.0), (0.014, 0.10, 0.155), trim))
    parts.append(box('stock_bridge', (-0.335, 0.0, 0.012), (0.06, 0.104, 0.19), trim))
    # --- cuerpo ---------------------------------------------------------
    parts.append(box('receiver', (-0.155, 0.0, 0.005), (0.32, 0.112, 0.205), plate))
    parts.append(box('receiver_top', (-0.185, 0.0, 0.118), (0.22, 0.088, 0.028), trim))
    parts.append(box('cap', (-0.295, 0.0, 0.132), (0.09, 0.048, 0.014), accent))
    # --- tres canones apilados en vertical ------------------------------
    for index, z in enumerate((0.076, 0.0, -0.076)):
        parts.append(box('barrel_block%d' % index, (0.045, 0.0, z), (0.10, 0.072, 0.060), trim, width=0.004))
        parts.append(cyl('barrel%d' % index, (0.30, 0.0, z), 0.40, 0.0165, plate, segments=14))
        parts.append(cyl('muzzle%d' % index, (0.505, 0.0, z), 0.028, 0.023, accent, segments=14))
    # --- ventilas del receptor ------------------------------------------
    for index in range(3):
        parts.append(box('vent%d' % index, (-0.02 - index * 0.045, 0.0, 0.118), (0.014, 0.096, 0.018), dark, width=0.002))
    # --- empunadura -----------------------------------------------------
    parts.append(box('grip', (-0.215, 0.0, -0.155), (0.05, 0.05, 0.15), dark, rotation=(0.0, math.radians(-15), 0.0)))
    parts.append(box('guard', (-0.145, 0.0, -0.088), (0.085, 0.026, 0.012), trim, width=0.002))
    finish(parts, 'pulse')

main()
