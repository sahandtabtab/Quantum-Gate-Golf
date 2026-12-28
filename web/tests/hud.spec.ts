import { expect, test } from "@playwright/test";

test("switching HUD mid-shot keeps the playhead, canvas, draft and single award", async ({ page }) => {
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const hud = button("Extended HUD");
  const details = page.getByLabel("Current result");
  const labels = page.locator(".stage .plotLabel:visible");
  await button("Settings").click();
  await expect(button("Simple")).toHaveAttribute("aria-pressed", "true");
  await button("0.5×").click();
  await button("Close dialog").click();
  await button("Play now").click();
  await expect(hud).toHaveAttribute("aria-pressed", "false");
  await expect(details).toBeHidden();
  await expect(page.locator(".circuitPanel")).toBeVisible();
  const canvas = await page.locator(".stage canvas").elementHandle();
  await expect.poll(() => labels.evaluateAll(nodes => nodes.map(node => node.getAttribute("data-label")).sort()))
    .toEqual(["x", "y", "|0⟩", "|1⟩"]);
  await button("H Hadamard").click();
  await button("RUN").click();
  await button("Pause run").click();
  const slider = page.getByRole("slider", { name: "Scrub last run" });
  await slider.fill("0.5");
  await hud.click();
  await expect(details).toBeVisible();
  await expect(details).toContainText("75.00%");
  await expect(labels).toHaveCount(4);
  await page.keyboard.press("i");
  await expect(details).toBeHidden();
  await expect(labels).toHaveCount(4);
  await expect(slider).toHaveValue("0.5");
  await expect(page.locator('[data-outcome]')).toHaveCount(0);
  await expect(page.locator(".wireGate")).toHaveText("H");
  expect(await canvas!.evaluate(node => node.isConnected)).toBe(true);
  await page.keyboard.press("p");
  await expect(button("Next level")).toBeVisible({ timeout: 10000 });
  await expect(page.locator(".wallet")).toContainText("115 XP");
  await hud.click();
  await expect(details).toContainText("100.00%");
  await expect(page.locator('.shotFeedback[data-outcome="win"] .statusPill')).toHaveText("Solved");
  await expect(page.locator(".wallet")).toContainText("115 XP");
  await page.reload();
  await button("Continue").click();
  await expect(hud).toHaveAttribute("aria-pressed", "true");
  await expect(details).toBeVisible();
  await page.keyboard.press("f");
  await expect(page.locator(".circuitPanel")).toBeHidden();
  await expect(labels).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(labels).toHaveCount(4);
  await expect(details).toBeVisible();
});

test("simple HUD on a small phone keeps editing and access to measurements", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Start sandbox").click();
  await button("H Hadamard").click();
  await expect(page.locator(".circuitPanel .wireGate")).toHaveText("H");
  await expect(button("Sample 100")).toBeHidden();
  await expect(button("Add rotation")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await button("Settings").click();
  await button("Extended").click();
  await button("Close dialog").click();
  await button("Measure in X basis").click();
  await button("Sample 100").click();
  await expect(page.locator(".shotDots .hit")).toHaveCount(100);
  await button("Extended HUD").click();
  await expect(button("Sample 100")).toBeHidden();
  await button("Extended HUD").click();
  await expect(page.locator(".shotDots .hit")).toHaveCount(100);
});

test("a muted phone shows each verdict by the sphere and keeps it legible after the cue", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("qubit-golf-options", JSON.stringify({ sound: false, board: "light", speed: 2 }));
  });
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Play now").click();
  for (const [gate, outcome, verdict] of [
    ["X Bit flip", "miss", "Try again"],
    ["H Hadamard", "win", "Solved"]
  ]) {
    await button(gate).click();
    await expect(page.locator("[data-outcome]")).toHaveCount(0);
    await button("RUN").click();
    const mark = page.locator(`.stage .resultCue[data-outcome="${outcome}"] svg`);
    await expect(mark).toBeInViewport({ timeout: 10000 });
    await expect(mark.locator("path").first()).toHaveCSS("animation-name", "none");
    await expect(mark).toHaveCount(0);
    const label = page.locator(`.shotFeedback[data-outcome="${outcome}"] .statusPill`);
    await expect(label).toHaveText(verdict);
    await expect(label).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await button("Undo").click();
    await expect(label).toHaveCount(0);
  }
});

test("desktop Simple HUD centres the wire and reserves space above the gates for the result", async ({ page }) => {
  await page.setViewportSize({ width: 1866, height: 893 });
  await page.goto("/");
  await page.getByRole("button", { name: /Open Robust gate/ }).click();
  await page.getByRole("button", { name: /Start Robust gate design Level 1/ }).click();
  const gates = page.locator(".gateButton");
  await expect(gates).toHaveCount(6);
  await page.evaluate(() => document.fonts.ready);
  const layout = () => page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const centre = (selector: string) => box(selector).x + box(selector).width / 2;
    return {
      centre: centre(".stage"), wire: centre(".circuitBoard"), sceneEdge: box(".stage").right,
      hintEdge: box(".hintBox").right, wireEdge: box(".editor").left,
      wireTop: box(".editor").top, runBottom: box(".runActions").bottom,
      gates: Array.from(document.querySelectorAll(".gateButton"), gate => gate.getBoundingClientRect().toJSON())
    };
  });
  const before = await layout();
  expect(before.wire).toBeCloseTo(before.centre, 1);
  expect(before.hintEdge).toBeLessThan(before.wireEdge);
  expect(before.gates[0].left).toBeGreaterThan(before.sceneEdge);
  expect(new Set(before.gates.map(g => g.left)).size).toBe(1);
  expect(before.gates.at(-1).bottom).toBeLessThan(before.wireTop);
  expect(before.runBottom).toBeLessThanOrEqual(893);

  await gates.first().click();
  await page.getByRole("button", { name: "RUN", exact: true }).click();
  await expect(page.getByText("Try again", { exact: true })).toBeVisible({ timeout: 10000 });
  expect(await layout()).toEqual(before);
  const feedback = (await page.locator(".shotFeedback").boundingBox())!;
  expect(feedback.x).toBeCloseTo(before.gates[0].left, 1);
  expect(feedback.y + feedback.height).toBeLessThan(before.gates[0].top);
});
