import { LEVEL_UP, OVERDRIVE } from "../core/Constants";

export interface ShotPatternDispatch {
  angle: number;
  damageScale: number;
  isExtraCopy: boolean;
}

/**
 * Dispatches one primary shot or a 3-way Overdrive spread, optionally adding
 * symmetric ±8° side shots from Split Prism at 65% base damage.
 */
export function fireShotPattern(
  fire: (angle: number, damageScale: number, isExtraCopy: boolean) => void,
  aimAngle: number,
  tripleShotActive: boolean,
  splitPrism: boolean = false,
): void {
  const spread = OVERDRIVE.TRIPLE_SPREAD_RAD;
  const primaryAngles = tripleShotActive
    ? [aimAngle - spread, aimAngle, aimAngle + spread]
    : [aimAngle];
  const prismRad = (LEVEL_UP.SPLIT_PRISM_SPREAD_DEG * Math.PI) / 180;

  primaryAngles.forEach((angle, idx) => {
    const isTripleSide = tripleShotActive && idx !== 1;
    fire(angle, 1, isTripleSide);
    if (splitPrism) {
      fire(angle - prismRad, LEVEL_UP.SPLIT_PRISM_SIDE_DAMAGE_RATIO, true);
      fire(angle + prismRad, LEVEL_UP.SPLIT_PRISM_SIDE_DAMAGE_RATIO, true);
    }
  });
}
