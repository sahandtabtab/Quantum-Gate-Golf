import { expect, test, type Page } from "@playwright/test";
import { PROBE_INPUTS, compareCircuits, customRotationGateName, gateFidelityForSequence, stateFromBloch } from "../src/quantum";

test("state overlap and trace overlap distinguish identical outputs from identical rotations", () => {
  const [north, x, y] = PROBE_INPUTS;
  const different = compareCircuits(["X", "Z"], ["X"]);
  expect(different.probe(north).stateMatch).toBeCloseTo(1, 12);
  expect(different.probe(x).stateMatch).toBeCloseTo(0, 12);
  expect(different.probe(y).stateMatch).toBeCloseTo(0, 12);
  expect(different.gateMatch).toBeCloseTo(0, 12);

  // An extra 360° spin reverses both amplitudes and preserves all matches.
  const spin = customRotationGateName([1, -2, 3], -360);
  const same = compareCircuits(["H", "T", spin], ["H", "T"]);
  expect(same.gateMatch).toBeCloseTo(1, 12);
  expect(same.probe(stateFromBloch(1.2, -.4)).stateMatch).toBeCloseTo(1, 12);
});

test("both paths overshoot, while the campaign target stays ideal", () => {
  const pair = compareCircuits(["X90"], ["X180"], .1);
  const halfDifference = (198 - 99) * Math.PI / 360;
  expect(pair.gateMatch).toBeCloseTo(Math.cos(halfDifference), 12);
  expect(pair.probe(PROBE_INPUTS[0]).stateMatch).toBeCloseTo(Math.cos(halfDifference) ** 2, 12);
  expect(gateFidelityForSequence(["X90"], ["X180"], .1)).toBeCloseTo(Math.cos((180 - 99) * Math.PI / 360), 12);
});

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const inspector = (page: Page) => page.getByRole("dialog", { name: "Compare paths" });
const progress = (page: Page) => page.evaluate(() => localStorage.getItem("quantum-gate-golf-progress-v1"));

async function open(page: Page, speed = 2, url = "/") {
  await page.addInitScript(speed => localStorage.setItem("qubit-golf-options", JSON.stringify({ sound: false, speed })), speed);
  await page.goto(url);
}

async function run(page: Page) {
  await button(page, "RUN").click();
  await expect(button(page, "Replay")).toBeEnabled({ timeout: 9000 });
}

test("X and X Z agree at the pole but disagree on the equator, even after editing the draft", async ({ page }) => {
  await open(page);
  await button(page, "Start sandbox").click();
  await button(page, "X Bit flip").click();
  await run(page);
  const compare = button(page, "Compare paths");
  await expect(compare).toHaveCount(0);
  await button(page, "Pin path").click();
  await button(page, "Z Phase flip").click();
  await expect(compare.locator("b")).toHaveText(["100%", "100%"]);
  await run(page);
  await button(page, "T Eighth phase").click();
  await expect(compare.locator("b")).toHaveText(["100%", "0%"]);
  const before = await progress(page);
  await compare.press("Enter");
  const panel = inspector(page);
  await expect(panel).toContainText("Try |+x⟩");
  await expect(panel.locator(".pathOutput b")).toHaveText(["|1⟩", "|1⟩"]);
  await panel.getByRole("button", { name: /\|\+x⟩/ }).click();
  await expect(panel.locator(".pathOutput b")).toHaveText(["|+x⟩", "|−x⟩"]);
  await expect(panel).toContainText("orthogonal");
  const slider = panel.getByRole("slider");
  await slider.fill("1.5");
  await expect(panel.locator("strong")).toHaveText("70.7%");
  await expect(panel.locator(".switches small")).toHaveText(["100%", "50%", "50%"]);
  await expect(panel.locator(".pathOutput b")).toHaveText(["|+x⟩", "|+y⟩"]);
  await panel.getByRole("button", { name: "Previous step" }).click();
  await expect(panel).toContainText("every input up to global phase");
  await page.keyboard.press("Escape");
  await expect(compare).toBeFocused();
  await expect(page.getByRole("slider")).toHaveValue("2");
  await expect(page.locator(".wireGate")).toHaveText(["X", "Z", "T"]);
  await expect(page.getByRole("spinbutton", { name: /θ/ })).toHaveValue("0");
  expect(await progress(page)).toBe(before);
  await button(page, "Pinned").click();
  await expect(compare).toHaveCount(0);
});

test("a private scrub preserves a paused noisy shot and never awards XP", async ({ page }) => {
  await open(page, .5);
  await button(page, "Open Robust gate design levels").click();
  await button(page, /Start Robust gate design Level 1/).click();
  const before = await progress(page);
  for (const key of ["2", "5", "2"]) await page.keyboard.press(key);
  await button(page, "RUN").click();
  await button(page, "Pause run").click();
  await page.getByRole("slider").fill("2.5");
  await button(page, "Pin path").click();
  await button(page, "Compare paths").click();
  const panel = inspector(page);
  await expect(panel.getByRole("slider")).toHaveValue("2.5");
  await expect(panel.locator("strong")).toHaveText("90.8%");
  await expect(panel).toContainText("49.5° around +y");
  await panel.getByRole("slider").fill("3");
  await expect(panel.locator("strong")).toHaveText("100%");
  await page.keyboard.press("p");
  await button(page, "Close comparison").click();
  await expect(page.getByRole("slider")).toHaveValue("2.5");
  await expect(button(page, "Resume run")).toBeVisible();
  await expect(button(page, "Next level")).toHaveCount(0);
  expect(await progress(page)).toBe(before);
  await button(page, "Next step").click();
  await button(page, "Finish run").click();
  await expect(button(page, "Next level")).toBeVisible();
  await expect(page.getByLabel("Current result")).toContainText("99.94%");
});

test.describe("phone comparisons", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("a 32-gate library pin uses the current preparation and keeps the full signed sweep", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("qubit-golf-circuits:sandbox", JSON.stringify([{
      name: "Full wire", gates: Array(32).fill("Z"), start: { mode: "single", theta: "0", phi: "0" },
    }])));
    await open(page);
    await button(page, "Start sandbox").tap();
    const theta = page.getByRole("spinbutton", { name: /θ/ });
    await theta.fill("60");
    await page.getByRole("spinbutton", { name: /angle/ }).fill("-360");
    await button(page, "Add rotation").tap();
    await button(page, "Circuit library").tap();
    await button(page, "Compare").tap();
    await expect(button(page, "Compare paths")).toHaveCount(0);
    await run(page);
    await button(page, "Compare paths").tap();
    const panel = inspector(page);
    await expect(panel).toContainText("32 gates");
    await expect(panel).toContainText("every input up to global phase");
    await expect(panel.locator('[aria-pressed="true"]')).toContainText("Start");
    await panel.getByRole("slider").fill("0.5");
    await expect(panel).toContainText("-180° around +x");
    await expect(panel.locator(".switches small")).toHaveText(["0%", "100%", "0%", "75%"]);
    await expect(panel.locator(".pathOutput b")).toHaveText(["(0.87, 0, 0.5)", "(0.87, 0, -0.5)"]);
    await expect(panel.getByRole("slider")).toBeInViewport({ ratio: 1 });
    expect(await panel.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
    await button(page, "Close comparison").tap();
    await expect(theta).toHaveValue("60");
    await expect(page.getByRole("slider")).toHaveValue("1");
  });

  test("a selected probe follows the pin through presentation, rotation and WebGL loss", async ({ page }) => {
    await open(page, 2, "/Quantum-Gate-Golf/#shot-v1=3,u,1,0,0,180");
    await button(page, "X Bit flip").tap();
    await run(page);
    await button(page, "Pin path").tap();
    await button(page, "Z Phase flip").tap();
    await run(page);
    const focus = button(page, "Show target for |+x⟩ probe");
    await focus.tap();
    await button(page, "Presentation mode").tap();
    await button(page, "Compare paths").tap();
    const panel = inspector(page);
    const selected = panel.locator('[aria-pressed="true"]');
    await expect(selected).toContainText("|+x⟩");
    await panel.locator("canvas").dispatchEvent("webglcontextlost");
    await expect(panel.locator(".fallbackTrail")).toHaveCount(2);
    const ring = panel.locator(".fallbackMarker circle").first();
    const tip = panel.locator(".fallbackArrow circle");
    expect(Number(await ring.getAttribute("cx"))).toBeGreaterThan(0);
    expect(Number(await tip.getAttribute("cx"))).toBeLessThan(0);
    await panel.getByRole("button", { name: /\|0⟩/ }).tap();
    await expect(selected).toContainText("100%");
    expect(await tip.getAttribute("cy")).toBe(await ring.getAttribute("cy"));
    for (const [width, height] of [[320, 568], [568, 320], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
      const slider = panel.getByRole("slider");
      const position = await slider.boundingBox();
      await slider.fill("1.5");
      await expect(slider).toBeInViewport({ ratio: 1 });
      expect((await slider.boundingBox())!.y).toBeCloseTo(position!.y, 0);
      await slider.fill("2");
    }
    await button(page, "Close comparison").tap();
    await expect(focus).toHaveAttribute("aria-pressed", "true");
    await button(page, "Exit presentation").tap();
    await button(page, "Reset").tap();
    await expect(button(page, "Compare paths")).toHaveCount(0);
  });
});
