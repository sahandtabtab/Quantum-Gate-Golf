import { expect, test, type Page } from "@playwright/test";
import { evidence, expectedGain, measure, mystery, scoreCase, type Measurement } from "../src/inference";

test("pole states give no information on X or Y and exactly one bit on Z", () => {
  const poles = mystery(0, () => 0);
  const prior = evidence(poles, []).odds;
  expect(prior).toEqual([.5, .5]);
  expect(expectedGain(poles.models, prior, 0, 3)).toBe(0);
  expect(expectedGain(poles.models, prior, 1, 1)).toBe(0);
  expect(expectedGain(poles.models, prior, 2, 3)).toBe(1);
  const data = [measure(poles, [], 2, 1)!];
  expect(evidence(poles, data).odds).toEqual([1, 0]);
  expect(measure(poles, data, 1, 3)).toBeNull();
});

test("the best-supported state earns full credit on an unlucky draw", () => {
  const equator = mystery(2, () => 0); // True source +X, three Y+ outcomes.
  const data = [measure(equator, [], 1, 3, () => .1)!];
  const { odds, canLock } = evidence(equator, data);
  expect(odds).toEqual([.1, .1, .8, 0]);
  expect(canLock).toBe(true);
  expect(scoreCase(equator, data, 2, 1)).toEqual({
    strategy: 100, deduction: 100, supported: true, bonus: 25, points: 225,
  });
  expect(scoreCase(equator, data, equator.source, 1).supported).toBe(false);
});

test("an exact 80% posterior unlocks Eight phases despite floating-point roundoff", () => {
  const level = mystery(4, () => 0);
  const data = [measure(level, [], 0, 1, () => .1)!];
  for (const draw of [.1, .9, .1, .9, .1]) data.push(measure(level, data, 1, 1, () => draw)!);
  expect(evidence(level, data).canLock).toBe(false);
  data.push(measure(level, data, 1, 1, () => .9)!);
  const { odds, remaining, canLock } = evidence(level, data);
  expect(odds[0]).toBeCloseTo(.8, 14);
  expect(remaining).toBe(11);
  expect(canLock).toBe(true);
});

test("batches stop at the remaining budget and blind guesses earn nothing", () => {
  const poles = mystery(0);
  const data: Measurement[] = [measure(poles, [], 0, 3)!];
  expect(evidence(poles, data).canLock).toBe(false);
  data.push(measure(poles, data, 1, 3)!);
  expect(data[1].outcomes).toHaveLength(1);
  expect(evidence(poles, data).remaining).toBe(0);
  expect(measure(poles, data, 2, 1)).toBeNull();
  expect(scoreCase(poles, data, poles.source, 4).points).toBe(0);
});

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });

test("a detective uses evidence, earns a streak and keeps the record on reload", async ({ page }) => {
  await page.goto("/");
  await button(page, "State Detective").click();
  await expect(button(page, /^Lock /)).toBeDisabled();
  await button(page, "Measure X").click();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow", "50");
  await page.keyboard.press("z");
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow", "100");
  const source = await page.getByText("Last Z+", { exact: true }).isVisible() ? "|0⟩" : "|1⟩";
  await button(page, "Select " + source).click();
  await button(page, "Lock " + source).click();
  await expect(page.getByText("+150 points")).toBeVisible();
  await expect(page.getByText("Supported inference")).toBeVisible();
  const rewind = page.getByRole("slider", { name: "Rewind evidence" });
  await rewind.press("ArrowLeft");
  await expect(page.getByLabel("Possible states")).toContainText("50%");
  await expect(page.getByText(/Expected gain on X/)).toContainText("Z offered 1.00 bits");
  await rewind.press("ArrowRight");
  await expect(page.getByLabel("Possible states")).toContainText("100%");
  await expect(page.getByLabel("State Detective score")).toContainText("Score 150");
  await button(page, "Next case").click();
  await expect(button(page, /^Select /)).toHaveCount(3);
  await page.reload();
  await button(page, "State Detective").click();
  await expect(page.getByLabel("State Detective score")).toContainText("Best 150");
});

test("all five cases and a replay fit a phone without horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await button(page, "State Detective").click();
  await button(page, "3").click();
  for (const count of [2, 3, 4, 6, 8]) {
    await expect(button(page, /^Select /)).toHaveCount(count);
    const lock = button(page, /^Lock /);
    for (const axis of "ZXYXYZ") {
      if (await lock.isEnabled()) break;
      await button(page, "Measure " + axis).click();
    }
    await lock.click();
    await expect(page.getByRole("heading", { name: "Updated chances" })).toBeVisible();
    const caption = await page.locator(".caseSphere .legend").boundingBox();
    const table = await page.getByLabel("Possible states").boundingBox();
    expect(caption!.y + caption!.height).toBeLessThanOrEqual(table!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await button(page, count === 8 ? "Play again" : "Next case").click();
  }
  await expect(button(page, /^Select /)).toHaveCount(2);
  await expect(page.getByLabel("State Detective score")).toContainText("Score 0");
});
