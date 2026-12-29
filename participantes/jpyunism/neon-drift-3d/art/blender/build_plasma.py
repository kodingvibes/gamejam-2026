import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from propkit import box, cone, cyl, finish, palette, reset, sphere, torus


# Plasma: un canon recto y equilibrado. Celdas de energia a la vista de costado y boca
# emisiva, porque el Arma se reconoce por su silueta y por su color.
def main():
    reset()
    mats = palette()
    plate, trim, dark, accent = mats['plate'], mats['trim'], mats['dark'], mats['accent']
    parts = []
    # --- culata ---------------------------------------------------------
    parts.append(box('stock', (-0.43, 0.0, -0.016), (0.18, 0.076, 0.088), dark))
    parts.append(box('stock_pad', (-0.528, 0.0, -0.016), (0.014, 0.088, 0.10), trim))
    parts.append(box('stock_bridge', (-0.336, 0.0, 0.0), (0.05, 0.094, 0.11), trim))
    parts.append(box('stock_rib', (-0.40, 0.0, 0.058), (0.13, 0.044, 0.018), trim, width=0.003))
    # --- cuerpo en dos alturas: el escalon es lo que da silueta ---------
    parts.append(box('receiver', (-0.13, 0.0, -0.006), (0.37, 0.118, 0.088), plate))
    parts.append(box('receiver_top', (-0.15, 0.0, 0.058), (0.30, 0.098, 0.048), plate))
    parts.append(box('receiver_belly', (-0.15, 0.0, -0.062), (0.28, 0.078, 0.026), trim))
    parts.append(box('spine', (-0.20, 0.0, 0.092), (0.22, 0.062, 0.024), trim, width=0.004))
    parts.append(box('spine_strip', (-0.20, 0.0, 0.104), (0.16, 0.020, 0.010), accent))
    # --- celdas de energia: ranura luminosa a la vista de costado -------
    for side in (-1.0, 1.0):
        parts.append(box('cell_frame%+.0f' % side, (-0.07, side * 0.060, 0.012), (0.235, 0.010, 0.062), dark, width=0.003))
        parts.append(box('cell%+.0f' % side, (-0.07, side * 0.0655, 0.012), (0.205, 0.006, 0.040), accent, width=0.002))
    # --- canon ---------------------------------------------------------
    parts.append(cyl('barrel', (0.175, 0.0, 0.012), 0.24, 0.028, plate))
    parts.append(cyl('shroud', (0.115, 0.0, 0.012), 0.16, 0.045, trim))
    parts.append(cyl('shroud_back', (0.048, 0.0, 0.012), 0.02, 0.052, dark))
    parts.append(cyl('muzzle_body', (0.325, 0.0, 0.012), 0.06, 0.038, dark))
    parts.append(torus('muzzle_ring', (0.352, 0.0, 0.012), 0.044, 0.010, accent))
    parts.append(cyl('muzzle_core', (0.356, 0.0, 0.012), 0.022, 0.026, accent, segments=14))
    parts.append(cyl('conduit', (0.13, 0.0, -0.038), 0.20, 0.012, trim, segments=14))
    # --- aletas bajas sobre el shroud -----------------------------------
    for index in range(3):
        x = 0.075 + index * 0.038
        parts.append(box('fin%d' % index, (x, 0.0, 0.048), (0.010, 0.086, 0.028), trim, width=0.002))
    # --- empunadura inclinada -------------------------------------------
    parts.append(box('grip', (-0.21, 0.0, -0.150), (0.052, 0.05, 0.16), dark, rotation=(0.0, math.radians(-18), 0.0)))
    parts.append(box('guard', (-0.135, 0.0, -0.086), (0.095, 0.026, 0.012), trim, width=0.002))
    finish(parts, 'plasma')

main()
