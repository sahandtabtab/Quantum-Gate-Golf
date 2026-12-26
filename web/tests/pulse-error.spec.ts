import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const panel = (page: Page) => page.getByRole("dialog", { name: "Pulse error" });
const progress = (page: Page) => page.evaluate(() => localStorage.getItem("quantum-gate-golf-progress-v1"));

async function openLevel(page: Page, level: number) {
  await page.addInitScript(level => {
    localStorage.setItem("qubit-golf-options", '{"speed":2,"extended":true,"sound":false}');
    const clear = { solved: true, bestGates: 3, bestScore: 1200, xpAwarded: 185, xpSpent: 0 };
    const earlier = ["robust_bit_flip", "robust_tipping_pulse"].slice(0, level - 1);
    localStorage.setItem("quantum-gate-golf-progress-v1", JSON.stringify(Object.fromEntries(earlier.map(id => [id, clear]))));
  }, level);
  await page.goto("/");
  await button(page, "Open Robust gate design levels").click();
  await button(page, new RegExp("Start Robust gate design Level " + level)).click();
}

async function run(page: Page, pulses: string[]) {
  for (const pulse of pulses) await page.locator(`.gateButton[title^="${pulse}"]`).click();
  await button(page, "RUN").click();
  await expect(button(page, "Replay")).toBeEnabled({ timeout: 10000 });
}

test("a pinned bit flip and the last run share an error sweep independent of the draft and playhead", async ({ page }) => {
  await openLevel(page, 1);
  const explore = button(page, "Explore pulse error");
  await expect(explore).toHaveCount(0);
  await run(page, ["x-axis π pulse"]);
  await button(page, "Pin path").click();
  await button(page, "Undo").click();
  await run(page, ["y-axis π/2", "x-axis π pulse", "y-axis π/2"]);
  await expect(page.locator(".coach")).toContainText("also meets the target");
  const playhead = page.getByRole("slider", { name: "Scrub last run" });
  await playhead.fill("1.5");
  await button(page, "Undo").click();
  const before = await progress(page);
  await explore.press("Enter");
  const view = panel(page);
  const slider = view.getByRole("slider");
  const cells = view.locator("tbody td");
  // At the target, a single π pulse has fidelity cos²(πε/2).
  // The three-pulse circuit has fidelity 1 − sin⁴(πε/2).
  await expect(cells).toHaveText(["99.940%", "55 / 81", "97.553%", "11 / 81"]);
  await expect(view.locator(".firstPulse")).toContainText("99° around +y");
  const canvas = view.locator("canvas");
  const shot = await canvas.screenshot();
  await slider.hover();
  await expect(cells).toHaveText(["100.000%", "55 / 81", "100.000%", "11 / 81"]);
  await page.mouse.move(0, 0);
  await expect(slider).toHaveValue("0.1");
  await slider.press("Home");
  await expect(slider).toHaveValue("-0.2");
  await expect(cells).toHaveText(["99.088%", "55 / 81", "90.451%", "11 / 81"]);
  await expect(view.locator(".firstPulse")).toContainText("72° around +y");
  await expect.poll(async () => (await canvas.screenshot()).equals(shot)).toBe(false);
  await slider.press("End");
  await expect(view.locator(".firstPulse")).toContainText("108° around +y");
  await page.keyboard.press("Escape");
  await expect(explore).toBeFocused();
  await expect(playhead).toHaveValue("1.5");
  await expect(page.locator(".wireGate")).toHaveCount(2);
  await expect(button(page, "Pinned")).toBeVisible();
  expect(await progress(page)).toBe(before);
  await button(page, "Reset").click();
  await expect(explore).toHaveCount(0);
});

test("a tipping pulse that relies on overrotation keeps its score when ideal pulses miss", async ({ page }) => {
  await openLevel(page, 2);
  // 405° around y becomes 445.5° at the scored error, close to a 90° tip.
  await run(page, ["y-axis π/4", "y-axis π/2", "y-axis π/2", "y-axis π pulse"]);
  await expect(page.locator(".coach")).toContainText("drops to 85.36%");
  const before = await progress(page);
  await button(page, "Explore pulse error").click();
  const view = panel(page);
  await expect(view.locator("tbody td")).toHaveText(["99.846%", "5 / 81"]);
  await button(page, "Ideal").click();
  await expect(view.locator("tbody td")).toHaveText(["85.355%", "5 / 81"]);
  await view.getByRole("slider").fill("-0.1");
  await expect(view.locator("tbody td")).toHaveText(["53.923%", "5 / 81"]);
  await button(page, "Scored").click();
  await expect(view.locator("tbody td")).toHaveText(["99.846%", "5 / 81"]);
  await button(page, "Close pulse error").click();
  await expect(button(page, "Next level")).toBeVisible();
  await expect(page.getByLabel("Current result")).toContainText("99.85%");
  expect(await progress(page)).toBe(before);
});

test.describe("phone pulse errors", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("taps hold the error and both paths update after graphics loss without changing the main probe", async ({ page }) => {
    await openLevel(page, 3);
    await run(page, ["x-axis π pulse"]);
    await button(page, "Pin path").tap();
    await button(page, "Undo").tap();
    await run(page, ["x-axis π/2", "y-axis π/2", "x-axis π/2", "negative y-axis π/2", "x-axis π/2", "y-axis π/2"]);
    const mainProbe = button(page, "Show target for |+y⟩ probe");
    await mainProbe.tap();
    await button(page, "Explore pulse error").tap();
    const view = panel(page);
    const slider = view.getByRole("slider");
    const cells = view.locator("tbody td");
    const fits = () => view.evaluate(d => d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight);
    await expect.poll(fits).toBe(true);
    await expect(view.locator(".probeGuide")).toContainText("99.975% probe match");
    await button(page, "|0⟩").tap();
    await expect(view.locator(".probeGuide")).toContainText("99.969% probe match");
    await expect(cells).toHaveText(["99.977%", "69 / 81", "98.769%", "17 / 81"]);
    await view.locator("canvas").dispatchEvent("webglcontextlost");
    const trails = view.locator(".fallbackTrail");
    await expect(trails).toHaveCount(2);
    const paths = () => trails.evaluateAll(lines => lines.map(l => l.getAttribute("points")));
    const scored = await paths();
    await slider.tap();
    await expect(slider).toHaveValue("0");
    await expect(cells).toHaveText(["100.000%", "69 / 81", "100.000%", "17 / 81"]);
    const ideal = await paths();
    expect(ideal[0]).not.toBe(scored[0]);
    expect(ideal[1]).not.toBe(scored[1]);
    await page.setViewportSize({ width: 568, height: 320 });
    await expect.poll(fits).toBe(true);
    await expect(slider).toHaveValue("0");
    await button(page, "Scored").tap();
    await expect.poll(paths).toEqual(scored);
    await button(page, "Close pulse error").tap();
    await expect(mainProbe).toHaveAttribute("aria-pressed", "true");
  });
});
