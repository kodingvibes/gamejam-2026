import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from propkit import box, cone, cyl, finish, palette, reset, sphere, torus


# Grenade: lanzador corto y gordo con tambor a la vista. La explosion en area se lee en el
# tambor cargado y en la boca ancha.
def main():
    reset()
    mats = palette()
    plate, trim, dark, accent = mats['plate'], mats['trim'], mats['dark'], mats['accent']
    parts = []
    # --- cuerpo grueso --------------------------------------------------
    parts.append(box('receiver', (-0.135, 0.0, 0.0), (0.33, 0.17, 0.235), plate))
    parts.append(box('receiver_top', (-0.16, 0.0, 0.132), (0.22, 0.13, 0.036), trim))
    parts.append(box('receiver_belly', (-0.135, 0.0, -0.128), (0.26, 0.14, 0.026), trim))
    # --- tambor: el cargador que el Arma muestra ------------------------
    # Aro, no cilindro macizo: un disco delante del tambor se comeria la cara emisiva.
    for side in (-1.0, 1.0):
        parts.append(torus('drum_rim%+.0f' % side, (-0.03, side * 0.090, 0.0), 0.100, 0.010, dark, segments=20, axis='Y'))
    parts.append(cyl('drum', (-0.03, 0.0, 0.0), 0.176, 0.104, accent, segments=20, axis='Y'))
    parts.append(cyl('drum_axle', (-0.03, 0.0, 0.0), 0.196, 0.028, trim, segments=12, axis='Y'))
    # --- boca ancha -----------------------------------------------------
    parts.append(cyl('barrel', (0.235, 0.0, 0.012), 0.15, 0.058, dark, segments=18))
    parts.append(cone('muzzle', (0.335, 0.0, 0.012), 0.08, 0.058, 0.085, trim, segments=18))
    parts.append(torus('muzzle_ring', (0.376, 0.0, 0.012), 0.085, 0.011, accent, segments=20))
    parts.append(cyl('muzzle_bore', (0.372, 0.0, 0.012), 0.02, 0.052, dark, segments=18))
    # --- culata corta ---------------------------------------------------
    parts.append(box('stock', (-0.395, 0.0, 0.0), (0.16, 0.14, 0.19), dark))
    parts.append(box('stock_pad', (-0.485, 0.0, 0.0), (0.014, 0.15, 0.21), trim))
    # --- empunadura -----------------------------------------------------
    parts.append(box('grip', (-0.175, 0.0, -0.205), (0.058, 0.06, 0.15), dark, rotation=(0.0, math.radians(-10), 0.0)))
    parts.append(box('guard', (-0.115, 0.0, -0.135), (0.08, 0.03, 0.014), trim, width=0.002))
    finish(parts, 'grenade')

main()
