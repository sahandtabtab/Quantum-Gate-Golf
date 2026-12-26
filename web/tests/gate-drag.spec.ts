import { expect, test, type Locator, type Page } from "@playwright/test";

async function start(page: Page, keys: string) {
  await page.addInitScript(() => localStorage.setItem("qubit-golf-options", '{"sound":false,"speed":2}'));
  await page.goto("/");
  await page.getByRole("button", { name: "Start sandbox" }).click();
  for (const key of keys) await page.keyboard.press(key);
  const wire = page.getByLabel("Current gate sequence");
  await page.evaluate(() => document.fonts.ready);
  await wire.scrollIntoViewIfNeeded();
  return wire.getByRole("button");
}

async function center(button: Locator) {
  const box = (await button.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("the grabbed tile follows the pointer, moves its neighbors and commits one edit", async ({ page }) => {
  const gates = await start(page, "1424");
  await expect(page.getByRole("button", { name: /^Move .* (left|right)$/ })).toHaveCount(0);
  const from = await center(gates.nth(1)), to = await center(gates.last());
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y - 27, { steps: 7 });
  const lifted = page.locator("[data-carried]");
  await expect(lifted).toHaveAccessibleName("Gate 2: H");
  const position = await center(lifted);
  expect(Math.abs(position.x - to.x)).toBeLessThan(3);
  expect(Math.abs(position.y - (to.y - 27))).toBeLessThan(7);
  await expect(gates).toHaveText(["X", "Y", "H", "H"]);
  await expect.poll(async () => Math.abs((await center(gates.nth(1))).x - from.x)).toBeLessThan(2);
  await page.mouse.move(from.x - 46, to.y);
  await expect(gates).toHaveText(["H", "X", "Y", "H"]);
  await page.mouse.up();
  await expect(lifted).toHaveCount(0);
  await expect(gates.first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(gates).toHaveText(["X", "H", "Y", "H"]);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(gates).toHaveText(["H", "X", "Y", "H"]);
});

test("a click selects, Escape and dropping away cancel, and keyboard moves retain focus", async ({page}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const gates = await start(page, "124");
  await gates.first().click();
  await expect(gates.first()).toHaveAttribute("aria-pressed", "true");
  const a = await center(gates.last()), b = await center(gates.first());
  for (const escape of [true, false]) {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y);
    await expect(gates.first()).toHaveText("H");
    if (escape) await page.keyboard.press("Escape");
    else await page.mouse.move(b.x, b.y - 140);
    await page.mouse.up();
    await expect(gates).toHaveText(["X", "Y", "H"]);
    await expect(gates.first()).toHaveAttribute("aria-pressed", "true");
  }
  await gates.first().press("Alt+ArrowRight");
  await expect(gates).toHaveText(["Y", "X", "H"]);
  await expect(gates.nth(1)).toBeFocused();
  await page.keyboard.press("Alt+ArrowLeft");
  await expect(gates.first()).toBeFocused();
  await expect(gates).toHaveText(["X", "Y", "H"]);
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });
  test("drag across wire pages and cancel a second gesture without touching history", async ({page}) => {
    const gates = await start(page, "12345678123456784");
    const previous = page.getByRole("button", { name: "Previous gates" });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", point?: {x:number; y:number}) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });
    const top = await page.evaluate(() => scrollY);
    await touch("touchStart", await center(gates.first()));
    await touch("touchMove", await center(previous));
    await expect(gates).toHaveCount(8);
    await touch("touchEnd");
    await expect(gates.last()).toHaveAccessibleName("Gate 16: H");
    await expect(gates.last()).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-carried]")).toHaveCount(0);
    // Read the next contact point after the tile has landed on this page.
    await gates.last().evaluate(async node => {
      await Promise.all(node.getAnimations().map(animation => animation.finished));
    });
    await touch("touchStart", await center(gates.last()));
    await touch("touchMove", await center(gates.first()));
    await expect(gates.first()).toHaveAccessibleName("Gate 16: H");
    await touch("touchCancel");
    await expect(gates.first()).toHaveAccessibleName("Gate 9: X");
    expect(await page.evaluate(() => scrollY)).toBe(top);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(gates).toHaveCount(1);
    await expect(gates.first()).toHaveAccessibleName("Gate 17: H");
  });
});
