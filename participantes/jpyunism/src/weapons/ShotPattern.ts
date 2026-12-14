import { LEVEL_UP } from "../core/Constants";

/** Dispatches one normal shot, or a symmetric three-shot spread while active. */
export function fireShotPattern(
  fire: (angle: number) => void,
  aimAngle: number,
  tripleShotActive: boolean,
): void {
  if (!tripleShotActive) {
    fire(aimAngle);
    return;
  }
  fire(aimAngle - LEVEL_UP.TRIPLE_SHOT_SPREAD_RAD);
  fire(aimAngle);
  fire(aimAngle + LEVEL_UP.TRIPLE_SHOT_SPREAD_RAD);
}
