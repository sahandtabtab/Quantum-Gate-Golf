import { expect, test, type Page } from "@playwright/test";
import { readChallenge } from "../src/challenge";
import { dailyPuzzle } from "../src/daily";
import { PUZZLES, customRotationGateName, evaluatePuzzle, fidelityTrace, gateRotation } from "../src/quantum";

const level = (id: string) => PUZZLES.find(p => p.id === id)!;

test("fidelity curves follow RUN at boundaries and throughout each physical turn", () => {
  const shared = readChallenge("#shot-v1=3,s,0,1,0,1,0,0")!;
  for (const puzzle of [...PUZZLES, dailyPuzzle(20000), shared]) {
    const gates = puzzle === shared ? ["TDG", "T", "X"] : puzzle.solution;
    // Only robust puzzles should apply the error.
    const { points, peak } = fidelityTrace(puzzle, gates, .1);
    expect(points.filter(p => Number.isInteger(p.step)).map(p => p.step)).toEqual(gates.map((_, i) => i).concat(gates.length));
    let largestError = 0;
    for (const { step, fidelity } of points) {
      const i = Math.floor(step);
      const prefix = gates.slice(0, i);
      if (step > i) {
        const { axis, angle } = gateRotation(gates[i]);
        prefix.push(customRotationGateName(axis, angle * (step - i) * 180 / Math.PI));
      }
      const simulated = evaluatePuzzle(puzzle, prefix, .1).fidelity;
      largestError = Math.max(largestError, Math.abs(simulated - fidelity));
    }
    expect(largestError, puzzle.id).toBeLessThan(1e-8);
    expect(peak.fidelity).toBeCloseTo(Math.max(...points.map(p => p.fidelity)), 10);
  }
});

test("peaks include negative turns, noisy overshoot and flat shots, and trace overlap keeps its cusp", () => {
  const reverse = fidelityTrace(level("minus_magic_t"), ["H", "SDG"], 0);
  expect(reverse.peak.step).toBeCloseTo(1.5, 12);
  expect(reverse.peak.fidelity).toBeCloseTo(1, 12);
  const flat = fidelityTrace(level("plus_x"), ["X"], 0);
  expect(flat.points.every(p => Math.abs(p.fidelity - .5) < 1e-12)).toBe(true);
  for (const id of ["robust_bit_flip", "robust_x_gate"]) {
    const { points, peak } = fidelityTrace(level(id), ["X180"], .1);
    expect(peak.step).toBeCloseTo(10 / 11, 12);
    expect(peak.fidelity).toBeCloseTo(1, 12);
    expect(points.at(-1)!.fidelity).toBeCloseTo(Math.cos(Math.PI / 20) ** (id === "robust_x_gate" ? 1 : 2), 12);
  }
  // A +180° Z turn passes 180° away from the −60° target at two thirds.
  const target = readChallenge("#shot-v1=1,u,0,0,-1,60")!;
  const { points } = fidelityTrace(target, ["Z"], 0);
  const trough = points.reduce((a, b) => a.fidelity < b.fidelity ? a : b);
  expect(trough.step).toBeCloseTo(2 / 3, 12);
  expect(trough.fidelity).toBeCloseTo(0, 12);
  expect(points.at(-1)!.fidelity).toBeCloseTo(.5, 12);
});

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const progress = (page: Page) => page.evaluate(() => localStorage.getItem("quantum-gate-golf-progress-v1"));
const slider = (page: Page) => page.getByRole("slider", { name: "Scrub last run" });

test("review explains a mid-gate hit without scoring it or following draft edits", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("qubit-golf-options", '{"speed":0.5,"sound":false}');
    localStorage.setItem("quantum-gate-golf-progress-v1", JSON.stringify({
      plus_x: { solved: true, bestGates: 1, bestScore: 1200, xpAwarded: 115, xpSpent: 0 },
    }));
  });
  await page.goto("/");
  await button(page, "Open State-to-state transfer levels").click();
  await button(page, /Start State-to-state transfer Level 2:/).click();
  const before = await progress(page);
  const peak = button(page, "Show peak fidelity");
  const curve = page.locator(".fidelityCurve");
  const review = page.getByLabel("Shot review");
  await button(page, "H Hadamard").click();
  await button(page, "Z Phase flip").click();
  await expect(review).toHaveCount(0);
  await button(page, "RUN").click();
  await page.keyboard.press("p");
  await slider(page).fill("1.5");
  await expect(review).toContainText("100.00%");
  await expect(peak).toHaveCount(0);
  await expect(curve).toHaveCount(0);
  await button(page, "Next step").click();
  await button(page, "Finish run").click();
  await expect(curve).toBeVisible();
  await expect(page.locator(".coach")).toContainText("Gate 2 reached 100% fidelity at 90° around +z");
  await expect(page.locator(".coach")).toContainText("180° turn ended at 50%");
  await expect(page.getByText("Try again", { exact: true })).toBeVisible();
  await peak.click();
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "Gate 2, 50 percent complete, Fidelity 100.00%");
  await expect(page.getByLabel("Current result").locator("b")).toHaveText(["100.00%", "0.0°", "500"]);
  await expect(button(page, "Next level")).toHaveCount(0);
  await button(page, "Return to finish").click();
  await expect(slider(page)).toHaveValue("2");
  await slider(page).press("ArrowLeft");
  await expect(slider(page)).toHaveValue("1.99");
  await button(page, "S Quarter phase").click();
  await peak.click();
  await expect(review).toContainText("Z 90° around +z");
  await expect(page.locator(".wireGate")).toHaveText(["H", "S"]);
  expect(await progress(page)).toBe(before);
  await button(page, "RUN").click();
  await expect(curve).toHaveCount(0);
  await expect(button(page, "Next level")).toBeVisible({ timeout: 10000 });
  await expect(button(page, "Replay")).toBeEnabled();
  await expect(peak).toHaveCount(0);
  await expect(curve).toBeVisible();
  await button(page, "Reset").click();
  await expect(curve).toHaveCount(0);
});

test.describe("phone fidelity review", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("jump to the exact noisy peak keeps the gate metric when changing probes or losing WebGL", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("qubit-golf-options", '{"speed":2,"sound":false}');
      const cleared = { solved: true, bestGates: 3, bestScore: 1200, xpAwarded: 185, xpSpent: 0 };
      localStorage.setItem("quantum-gate-golf-progress-v1", JSON.stringify({ robust_bit_flip: cleared, robust_tipping_pulse: cleared }));
    });
    await page.goto("/");
    await button(page, "Open Robust gate design levels").tap();
    await button(page, /Start Robust gate design Level 3:/).tap();
    const before = await progress(page);
    await page.evaluate(() => document.fonts.ready);
    const target = (await page.locator(".objective .unitarySpec").boundingBox())!;
    const error = (await page.locator(".objective .robustError").boundingBox())!;
    expect(target.y + target.height).toBeLessThanOrEqual(error.y);
    await button(page, "Show target for |0⟩ probe").tap();
    await page.locator('.gateButton[title^="x-axis π pulse"]').tap();
    await button(page, "RUN").tap();
    const peak = button(page, "Show peak fidelity");
    await expect(peak).toBeVisible({ timeout: 9000 });
    await expect(page.locator(".reviewValue small")).toHaveText("Gate fidelity");
    await expect(page.locator(".reviewValue strong")).toHaveText("98.77%");
    await expect(page.locator(".probeGuide")).toContainText("97.6% match");
    expect(await peak.evaluate(b => b.scrollWidth <= b.clientWidth)).toBe(true);
    expect((await slider(page).boundingBox())!.width).toBeGreaterThan(130);
    await peak.tap();
    await expect(page.locator(".stage")).toBeInViewport({ ratio: .99 });
    await expect(slider(page)).toBeInViewport({ ratio: .99 });
    expect(Number(await slider(page).inputValue())).toBeCloseTo(10 / 11, 10);
    await expect(page.getByLabel("Shot review")).toContainText("180° around +x");
    await expect(page.locator(".reviewValue")).toContainText("100.00%");
    await expect(page.locator(".probeGuide")).toContainText("100.0% match");
    await page.locator(".sceneMount canvas").dispatchEvent("webglcontextlost");
    await expect(page.locator(".fallbackTrail")).toHaveCount(1);
    await button(page, "Show target for |+x⟩ probe").tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.setViewportSize({ width: 568, height: 320 });
    await button(page, "Return to finish").tap();
    await expect(page.locator(".stage")).toBeInViewport({ ratio: .99 });
    await expect(slider(page)).toBeInViewport({ ratio: .99 });
    await expect(page.locator(".probeGuide")).toContainText("100.0% match");
    await expect(page.locator(".reviewValue")).toContainText("98.77%");
    await expect(page.getByLabel("Shot review")).toContainText("198° around +x");
    await slider(page).tap();
    expect(Number(await slider(page).inputValue())).toBeCloseTo(.5, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(568);
    expect(await progress(page)).toBe(before);
  });
});
