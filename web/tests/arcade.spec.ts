import { expect, test, type Page } from "@playwright/test";
import { INITIAL_STATE, STANDARD_GATES, applyGate, fidelity } from "../src/quantum";
import { question } from "../src/rushLogic";
import { dailyPuzzle, localDay } from "../src/daily";

test("rush offers exactly one correct choice even when gates share an endpoint", () => {
  let start = INITIAL_STATE;
  for (let i = 0; i < 100; i++) {
    const { answer, choices, end } = question(start);
    expect(new Set(choices).size).toBe(4);
    expect(fidelity(start, end)).toBeLessThan(.94);
    expect(choices.filter((gate) => fidelity(applyGate(start, STANDARD_GATES[gate]), end) >= .999)).toEqual([answer]);
    start = end;
  }
});

async function startRush(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto("/");
  await page.getByRole("button", { name: "Gate Rush" }).click();
  await page.getByRole("button", { name: "Start rush" }).click();
  const target = await page.locator(".rushCoords [role=math]").last().getAttribute("aria-label");
  // From north, only H reaches +x. X and Y are equivalent ways to reach south.
  return target?.includes("1, 0, 0") ? /^Run H$/ : /^Run [XY]$/;
}

test("Gate Rush awards a correct answer, ends on time and saves the best score", async ({ page }) => {
  const solution = await startRush(page);
  await page.getByRole("button", { name: solution }).click();
  await expect(page.getByText("Shot 2", { exact: true })).toBeVisible();
  await expect(page.locator(".rushBoard strong").first()).toHaveText("100");
  await page.clock.fastForward(61_000);
  await expect(page.getByRole("heading", { name: "100 points" })).toBeVisible();
  await page.getByRole("button", { name: "Play again" }).click();
  await expect(page.locator(".rushBoard strong").first()).toHaveText("0");
  expect(await page.evaluate(() => localStorage.getItem("qubit-golf-rush-best"))).toBe("100");
});

test("a missed gate pauses the timer and offers an animated explanation", async ({ page }) => {
  const solution = await startRush(page);
  const labels = await page.locator(".rushPanel .gateButton").evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label")!));
  await page.getByRole("button", { name: labels.find((label) => !solution.test(label))!, exact: true }).click();
  const seeWhy = page.getByRole("button", { name: "See why" });
  await expect(seeWhy).toBeVisible();
  const timeLeft = page.locator(".rushBoard strong").nth(1);
  const pausedTime = await timeLeft.innerText();
  await page.clock.fastForward(10_000);
  await seeWhy.click();
  await expect(page.getByRole("heading", { name: "Watch the turn" })).toBeVisible();
  await expect(seeWhy).toBeVisible();
  await expect(timeLeft).toHaveText(pausedTime);
  await page.getByRole("button", { name: "Next shot" }).click();
  await expect(page.getByText("Shot 2", { exact: true })).toBeVisible();
});

test("daily wins persist without unlocking campaign puzzles", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 25, 12));
  await page.goto("/");
  const day = localDay(new Date(2026, 11, 25, 12));
  await page.getByRole("button", { name: "Daily shot" }).click();
  for (const name of dailyPuzzle(day).solution) {
    const gate = STANDARD_GATES[name];
    await page.getByRole("button", { name: gate.symbol + " " + gate.description, exact: true }).click();
  }
  await page.getByRole("button", { name: "RUN", exact: true }).click();
  await expect(page.getByText("1 day streak")).toBeVisible({ timeout: 10000 });
  await page.reload();
  await expect(page.getByRole("button", { name: "Daily shot" })).toContainText("1d");
  await expect(page.locator(".courseHeader")).toContainText("0 / 58 cleared");
});
