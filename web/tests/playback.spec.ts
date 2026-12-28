import { expect, test, type Page } from "@playwright/test";
import type { GameProps } from "../src/BlochScene";
import { Playback } from "../src/Scene";

test("resuming a fractional gate preserves its angle, timing and single completion", () => {
  const clock = new Playback();
  const events: string[] = [];
  const shot: GameProps = {
    keyVectors: [], gateSequence: ["H", "S", "T"], gateErrorEpsilon: 0, targetVector: null,
    solved: false, replayNonce: 1, speed: 1, reviewStep: null, resetView: 0,
    onGate: i => events.push("gate " + i),
    onAnimationNearEnd: () => events.push("reveal"),
    onAnimationComplete: () => events.push("complete"),
  };
  function seek(step: number | null) {
    shot.reviewStep = step;
    clock.sync(shot);
  }
  seek(null);
  expect(clock.tick(shot, 0)).toBe(0);
  expect(clock.tick(shot, 250)).toBeCloseTo(.15625);
  seek(3);
  expect(clock.tick(shot, 10000)).toBe(3);
  expect(events).toEqual(["gate 0"]);

  // A quarter of the gate's duration corresponds to 15.625% of its angle.
  // Resume before the next frame, after changing speed while paused.
  seek(1.15625);
  shot.speed = 2;
  seek(null);
  expect(clock.tick(shot, 20000)).toBeCloseTo(1.15625, 12);
  expect(clock.tick(shot, 20125)).toBeCloseTo(1.5, 12);
  expect(clock.tick(shot, 20375)).toBeCloseTo(2, 12);
  expect(events).toEqual(["gate 0", "gate 2"]);
  clock.tick(shot, 20825);
  expect(events.at(-1)).toBe("reveal");
  clock.tick(shot, 20875);
  seek(0);
  expect(clock.tick(shot, 21000)).toBe(0);
  seek(null);
  expect(clock.tick(shot, 22000)).toBe(3);
  expect(events).toEqual(["gate 0", "gate 2", "reveal", "complete"]);
});

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const progressKey = "quantum-gate-golf-progress-v1";

async function openGame(page: Page) {
  await page.addInitScript(() => localStorage.setItem("qubit-golf-options", '{"extended":true,"sound":false,"speed":0.5}'));
  await page.goto("/");
}

test("a paused shot can inspect the endpoint without scoring and replay preserves the edited draft", async ({ page }) => {
  await openGame(page);
  await button(page, "Play now").click();
  await button(page, "H Hadamard").click();
  const saved = () => page.evaluate(key => localStorage.getItem(key), progressKey);
  const before = await saved();
  const slider = page.getByRole("slider", { name: "Scrub last run" });
  const score = page.getByLabel("Current result").locator("b").last();
  await button(page, "RUN").click();
  await button(page, "Pause run").click();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await expect(button(page, "Undo")).toBeEnabled();
  await expect(button(page, "Replay")).toBeDisabled();
  await slider.fill("0.5");
  await expect(page.getByLabel("Shot review")).toContainText("90° around x + z");
  await expect(page.getByLabel("Current result")).toContainText("75.00%");
  await expect(page.locator(".details")).toContainText("During gate 1");
  await button(page, "Next step").click();
  await expect(slider).toHaveValue("1");
  await expect(button(page, "Finish run")).toBeVisible();
  await expect(score).toHaveText("—");
  await expect(button(page, "Next level")).toHaveCount(0);
  expect(await saved()).toBe(before);
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveValue("0");
  await page.keyboard.press("p");
  await expect(slider).toBeDisabled();
  await expect(button(page, "Next level")).toBeVisible({ timeout: 10000 });
  await expect(page.locator(".wallet")).toContainText("115 XP");
  await expect(score).toHaveText("1200");
  await button(page, "Undo").click();
  await button(page, "X Bit flip").click();
  const after = await saved();
  await button(page, "Replay").click();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".wireGate")).toHaveText("X");
  await expect(page.getByLabel("Shot review")).toContainText("H");
  await button(page, "Finish run").click();
  await expect(page.locator(".wireGate")).toHaveText("X");
  await expect(page.getByText("+115 XP")).toHaveCount(0);
  expect(await saved()).toBe(after);
});

test("the paused pulse angle includes overrotation and leaving a shot discards its pending result", async ({ page }) => {
  await openGame(page);
  await button(page, "Open Robust gate design levels").click();
  await button(page, /Start Robust gate design Level 1/).click();
  const before = await page.evaluate(key => localStorage.getItem(key), progressKey);
  for (const key of ["2", "5", "2"]) await page.keyboard.press(key); // Y90 X180 Y90
  await button(page, "RUN").click();
  await page.keyboard.press("p");
  const slider = page.getByRole("slider", { name: "Scrub last run" });
  await slider.fill("0.5");
  await expect(page.getByLabel("Shot review")).toContainText("49.5° around +y");
  await expect(page.locator(".details")).toContainText("49.50 deg");
  await slider.fill("1.5");
  await expect(page.getByLabel("Shot review")).toContainText("99° around +x");
  await slider.fill("3");
  await expect(page.getByLabel("Current result")).toContainText("99.94%");
  await button(page, "Main menu").click();
  await button(page, "Play now").click();
  await expect(slider).toHaveCount(0);
  await expect(button(page, "Replay")).toBeDisabled();
  expect(await page.evaluate(key => localStorage.getItem(key), progressKey)).toBe(before);
});

test.describe("phone playback", () => {
  test.use({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true });

  test("pause follows three probes across wire pages, presentation and WebGL loss", async ({ page }) => {
    await openGame(page);
    await button(page, "Start sandbox").tap();
    await button(page, "Unitary probes").tap();
    for (let i = 0; i < 8; i++) await page.keyboard.press("4");
    await page.getByRole("spinbutton", { name: /angle/ }).fill("-360");
    await button(page, "Add rotation").tap();
    await button(page, "RUN").tap();
    await button(page, "Pause run").tap();
    const slider = page.getByRole("slider", { name: "Scrub last run" });
    await slider.fill("0.67");
    const initial = (await slider.boundingBox())!;
    expect(initial.width).toBeGreaterThan(200);
    await slider.fill("8.25");
    await expect(button(page, /^Gate 9:/)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Shot review")).toContainText("-90° around +x");
    await expect(page.locator(".details")).toContainText("During gate 9");
    expect((await slider.boundingBox())!.y).toBeCloseTo(initial.y, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await button(page, "Previous step").tap();
    await expect(button(page, "Gate 8: H")).toHaveAttribute("aria-pressed", "true");
    await button(page, "Presentation mode").tap();
    await slider.fill("8.25");
    const scene = page.getByTestId("bloch-scene");
    await scene.locator("canvas").dispatchEvent("webglcontextlost");
    await expect(scene.locator(".fallbackTrail")).toHaveCount(3);
    await expect(slider).toHaveValue("8.25");
    await slider.fill("0");
    await expect(scene.locator(".fallbackTrail")).toHaveCount(0);
    await slider.fill("8.25");
    await button(page, "Resume run").tap();
    await expect(page.getByLabel("Shot review")).toContainText("Review · 9/9", { timeout: 6000 });
    await button(page, "Exit presentation").tap();
    await expect(page.locator(".details")).toContainText("After gate 9");
    await expect(button(page, "Replay")).toBeEnabled();
  });
});
