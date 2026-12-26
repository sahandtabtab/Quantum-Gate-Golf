import { expect, test, type Page } from "@playwright/test";
import { PUZZLES, fidelityExpansionForSequence } from "../src/quantum";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

test("the robust X readout distinguishes a cusp from a smooth zero", () => {
  const puzzle = PUZZLES.find(level => level.id === "robust_x_gate")!;
  const twice = ["X180", "X180"];
  // F = |sin(πε)| has a cusp. Adding a Y flip multiplies it by
  // |sin(πε/2)| and leaves a smooth minimum with coefficient π²/2.
  for (const h of [.001, .0001]) {
    const cusp = fidelityExpansionForSequence(puzzle, twice, h);
    expect(cusp.absoluteLinear).toBeCloseTo(Math.PI, 10);
    expect(cusp.quadratic).toBe(0);
    const smooth = fidelityExpansionForSequence(puzzle, [...twice, "Y180"], h);
    expect(smooth.absoluteLinear).toBeUndefined();
    expect(smooth.quadratic).toBeCloseTo(Math.PI ** 2 / 2, 4);
  }
  const flat = fidelityExpansionForSequence(puzzle, ["X90", "XM90"]);
  expect(flat.absoluteLinear).toBeUndefined();
  expect(flat.quadratic).toBeCloseTo(0, 6);
});

test("robust pulse axes stay legible on narrow wires and tablet layouts", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("quantum-gate-golf-progress-v1", JSON.stringify({
    robust_bit_flip: { solved: true }, robust_tipping_pulse: { solved: true },
  })));
  await page.goto("/");
  await page.getByRole("button", { name: /Open Robust gate design/ }).click();
  await page.getByRole("button", { name: /Start Robust gate design Level 3/ }).click();
  await page.keyboard.press("5");
  await page.keyboard.press("5");
  await expect(page.locator(".details")).toContainText("3.142|ε| + O(ε²)");
  await button(page, "Reset").click();
  for (let i = 0; i < 6; i++) await page.keyboard.press("4");
  const labels = page.getByLabel("Current gate sequence").locator(".pulse span");
  await expect(labels).toHaveCount(6);
  await expect(labels.first()).toHaveText("(π/2)-y");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 390, 961, 1024, 1201, 1366]) {
    await page.setViewportSize({ width, height: 740 });
    const clipped = await labels.evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.clientWidth).length);
    expect(clipped, `Pulse labels clipped at ${width}px`).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

async function saveDraft(page: Page, name: string) {
  await button(page, "Circuit library").click();
  await page.getByLabel("Circuit name").fill(name);
  await button(page, "Save draft").click();
  await expect(page.getByRole("dialog")).toContainText(name);
}

test("a campaign draft survives reload and the pinned path follows review into presentation", async ({ page }) => {
  await page.goto("/");
  await button(page, "Play now").click();
  await button(page, "H Hadamard").click();
  await saveDraft(page, "Diagonal");
  await page.reload();
  await button(page, "Play now").click();
  await button(page, "Circuit library").click();
  await expect(page.getByRole("dialog")).toContainText("Diagonal");
  await button(page, "Load draft").click();
  await expect(button(page, "Gate 1: H")).toBeVisible();
  await expect(button(page, "Replay")).toBeDisabled();
  await button(page, "RUN").click();
  const scrub = page.getByRole("slider", { name: "Scrub last run" });
  await expect(scrub).toBeEnabled({ timeout: 10000 });
  await button(page, "Pin path").click();
  await button(page, "Presentation mode").click();
  await expect(button(page, "Pinned")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Draft quantum circuit")).toBeHidden();
  await scrub.fill("0.5");
  await expect(page.getByLabel("Shot review")).toContainText("90° around");
  await button(page, "Exit presentation").click();
  // Halfway through H, the Bloch x coordinate is 1/2. P(+x) = (1+x)/2.
  await expect(page.getByLabel("Current result")).toContainText("75.00%");
  await button(page, "Pinned").click();
  await expect(button(page, "Pin path")).toHaveAttribute("aria-pressed", "false");
  await button(page, "Next level").click();
  await button(page, "Circuit library").click();
  await expect(page.getByRole("dialog")).toContainText("No saved circuits yet.");
});

test("sandbox comparison keeps the current input while loading restores a signed rotation and its preparation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await button(page, "Start sandbox").click();
  await button(page, "|+y⟩").click();
  await page.getByRole("spinbutton", { name: /angle/ }).fill("-180");
  await button(page, "Add rotation").click();
  await saveDraft(page, "Reverse X");
  await page.reload();
  await button(page, "Start sandbox").click();
  await button(page, "Circuit library").click();
  await button(page, "Compare").click();
  await expect(button(page, "Pinned")).toBeVisible();
  await expect(button(page, "RUN")).toBeDisabled();
  const theta = page.getByRole("spinbutton", { name: /θ/ });
  await expect(theta).toHaveValue("0");
  await button(page, "Circuit library").click();
  await button(page, "Load draft").click();
  await expect(theta).toHaveValue("90");
  await expect(page.getByRole("spinbutton", { name: /φ/ })).toHaveValue("90");
  await button(page, "RUN").click();
  const scrub = page.getByRole("slider", { name: "Scrub last run" });
  await expect(scrub).toBeEnabled({ timeout: 10000 });
  await scrub.fill("0.5");
  await expect(page.getByLabel("Shot review")).toContainText("-90° around +x");
  await expect(page.locator(".details")).toContainText("180.00 deg");
  await button(page, "Reset").click();
  await expect(button(page, "Pinned")).toHaveCount(0);
  await expect(scrub).toHaveCount(0);
});
