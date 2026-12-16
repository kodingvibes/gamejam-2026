import { test, expect } from "@playwright/test";

test.describe("Neon Drift — touch input controls", () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

  test("three simultaneous touches (left stick, right stick, DRIFT) do not cause console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");

    const canvas = page.locator("canvas");
    await expect(canvas).toBeAttached({ timeout: 10000 });
    await page.waitForTimeout(1500);

    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    const leftX = box!.x + 120;
    const leftY = box!.y + box!.height - 120;
    const rightX = box!.x + box!.width - 120;
    const rightY = box!.y + box!.height - 120;
    const driftX = box!.x + box!.width - 60;
    const driftY = box!.y + box!.height - 200;

    await page.evaluate(
      ({ leftX, leftY, rightX, rightY, driftX, driftY }) => {
        const canvas = document.querySelector("canvas")!;

        canvas.dispatchEvent(
          new PointerEvent("pointerdown", {
            pointerId: 1,
            clientX: leftX,
            clientY: leftY,
            bubbles: true,
          }),
        );
        canvas.dispatchEvent(
          new PointerEvent("pointerdown", {
            pointerId: 2,
            clientX: rightX,
            clientY: rightY,
            bubbles: true,
          }),
        );
        canvas.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerId: 2,
            clientX: rightX + 35,
            clientY: rightY,
            bubbles: true,
          }),
        );
        canvas.dispatchEvent(
          new PointerEvent("pointerdown", {
            pointerId: 3,
            clientX: driftX,
            clientY: driftY,
            bubbles: true,
          }),
        );
      },
      { leftX, leftY, rightX, rightY, driftX, driftY },
    );

    await page.waitForTimeout(500);

    await page.evaluate(() => {
      const canvas = document.querySelector("canvas")!;
      for (const id of [1, 2, 3]) {
        canvas.dispatchEvent(
          new PointerEvent("pointerup", {
            pointerId: id,
            bubbles: true,
          }),
        );
      }
    });

    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });
});
