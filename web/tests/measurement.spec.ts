import { expect, test, type Page } from "@playwright/test";
import {
  blochVector, fidelity, measureQubit, plusProbability, stateFromBloch,
} from "../src/quantum";

const bases = ["X", "Y", "Z"] as const;

test("single-shot odds agree with state overlaps and both outcomes project onto the selected axis", () => {
  const state = stateFromBloch(1.21, -0.74);
  const prepared = blochVector(state);
  const half = Math.PI / 2;
  const targets = {
    X: [stateFromBloch(half, 0), stateFromBloch(half, Math.PI)],
    Y: [stateFromBloch(half, half), stateFromBloch(half, -half)],
    Z: [stateFromBloch(0, 0), stateFromBloch(Math.PI, 0)],
  };
  for (const basis of bases) {
    const positive = fidelity(state, targets[basis][0]);
    expect(plusProbability(prepared, basis)).toBeCloseTo(positive, 12);
    for (const sign of [0, 1]) {
      const draw = sign ? positive + 1e-6 : positive - 1e-6;
      const shot = measureQubit(prepared, basis, () => draw);
      expect(shot.plus).toBe(sign === 0);
      expect(shot.probability).toBeCloseTo(fidelity(state, targets[basis][sign]), 12);
      blochVector(targets[basis][sign]).forEach((v, i) => expect(shot.vector[i]).toBeCloseTo(v, 12));
    }
  }
  expect(prepared).toEqual(blochVector(state));
});

test("repeat measurements are certain until a perpendicular measurement changes the state", () => {
  const input = blochVector(stateFromBloch(.9, -.8));
  for (const basis of bases) {
    for (const draw of [0, 1 - Number.EPSILON]) {
      const first = measureQubit(input, basis, () => draw);
      for (const other of bases) {
        const next = measureQubit(first.vector, other, () => draw ? 0 : 1 - Number.EPSILON);
        if (other === basis) {
          expect(next.vector).toEqual(first.vector);
          expect(next.probability).toBe(1);
        } else {
          expect(next.probability).toBe(.5);
          expect(plusProbability(next.vector, basis)).toBe(.5);
        }
      }
    }
  }
});

test("invalid draws cannot produce a zero-probability outcome", () => {
  for (const draw of [-1, 1, Infinity, NaN]) {
    expect(() => measureQubit([0, 0, 1], "Z", () => draw)).toThrow(RangeError);
  }
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function sandbox(page: Page) {
  await page.addInitScript(() => localStorage.setItem("qubit-golf-options", '{"extended":true,"sound":false,"speed":0.5}'));
  await page.goto("/");
  await button(page, "Start sandbox").click();
  const dialog = page.getByRole("dialog", { name: "One copy" });
  const rows = dialog.getByRole("table").locator("tbody tr");
  const action = (name: string) => dialog.getByRole("button", { name, exact: true });
  return { dialog, rows, action };
}

test("closing a copy frees its WebGL context and keeps the sandbox canvas alive", async ({ page }) => {
  const { dialog, action } = await sandbox(page);
  const main = await page.locator(".sceneStage canvas").evaluateHandle(
    (canvas: HTMLCanvasElement) => canvas.getContext("webgl2")!,
  );
  for (let i = 0; i < 2; i++) {
    await button(page, "Measure one").click();
    const copy = await dialog.locator("canvas").evaluateHandle(
      (canvas: HTMLCanvasElement) => canvas.getContext("webgl2")!,
    );
    expect(await copy.evaluate(gl => gl.isContextLost())).toBe(false);
    await action("Close experiment").click();
    await expect.poll(() => copy.evaluate(gl => gl.isContextLost())).toBe(true);
    await copy.dispose();
    expect(await main.evaluate(gl =>
      gl.canvas instanceof HTMLCanvasElement && gl.canvas.isConnected && !gl.isContextLost())).toBe(true);
  }
  await main.dispose();
});

test("X, Z, Z on one copy changes the next X odds while fresh samples, the draft and replay survive", async ({ page }) => {
  const { dialog, rows, action } = await sandbox(page);
  await button(page, "H Hadamard").click();
  await button(page, "RUN").click();
  await expect(button(page, "Replay")).toBeEnabled({ timeout: 9000 });
  // X preserves the +x eigenstate while leaving a different live draft on the wire.
  await button(page, "X Bit flip").click();
  await button(page, "Measure in X basis").click();
  await button(page, "Sample 100").click();
  await expect(page.locator(".shotDots .hit")).toHaveCount(100);
  const saved = () => page.evaluate(() => JSON.stringify(localStorage));
  const before = await saved();

  await button(page, "Measure one").click();
  await expect(dialog.locator("canvas")).toBeVisible();
  await expect(rows.first().getByRole("cell")).toHaveText(["1 · X", "|+x⟩", "100.0%"]);
  await action("Measure in Z basis").click();
  await expect(rows).toHaveCount(1);
  await expect(dialog).toContainText("P(|0⟩) 50.0%");
  await action("Measure Z").click();
  const z = await rows.last().getByRole("math").getAttribute("aria-label") ?? "";
  expect(["|0⟩", "|1⟩"]).toContain(z);
  await expect(rows.last().getByRole("cell")).toHaveText(["2 · Z", z, "50.0%"]);
  await action("Measure Z").click();
  await expect(rows.last().getByRole("cell")).toHaveText(["3 · Z", z, "100.0%"]);
  await action("Measure in X basis").click();
  await expect(dialog).toContainText("P(|+x⟩) 50.0%");
  await action("Measure X").click();
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("2 · Z");
  await expect(rows.last()).toContainText("4 · X");
  await action("Fresh copy").click();
  await expect(rows).toHaveCount(0);
  await expect(dialog).toContainText("P(|+x⟩) 100.0%");
  await action("Measure X").click();
  await expect(rows.first().getByRole("cell")).toHaveText(["1 · X", "|+x⟩", "100.0%"]);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(button(page, "Measure one")).toBeFocused();
  await expect(page.locator(".shotDots .hit")).toHaveCount(100);
  await expect(page.locator(".wireGate")).toHaveText(["H", "X"]);
  expect(await saved()).toBe(before);
  await button(page, "Replay").click();
  await expect(page.getByLabel("Shot review")).toContainText("Review · 1/1", { timeout: 9000 });
  await expect(page.locator(".wireGate")).toHaveText(["H", "X"]);
});

test.describe("phone measurements", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("measure halfway through H, rotate the phone and resume at the same angle after graphics loss", async ({ page }) => {
    const { dialog, rows, action } = await sandbox(page);
    const scrub = page.getByRole("slider", { name: "Scrub last run" });
    await button(page, "H Hadamard").tap();
    await button(page, "RUN").tap();
    await expect(button(page, "Measure one")).toBeDisabled();
    await button(page, "Pause run").tap();
    await scrub.fill("0.5");
    await button(page, "Measure one").tap();
    await expect(rows.last().getByRole("cell").last()).toHaveText(/^(75|25)\.0%$/);
    await dialog.locator("canvas").dispatchEvent("webglcontextlost");
    const arrow = dialog.locator(".fallbackArrow line");
    await expect(arrow).toHaveAttribute("x2", "0");
    await expect(dialog.locator(".fallbackTrail")).toHaveCount(0);
    const position = (await action("Measure Z").boundingBox())!;
    await action("Measure in Y basis").tap();
    await expect(arrow).toHaveAttribute("x2", "0");
    await action("Measure Y").tap();
    await expect(arrow).not.toHaveAttribute("x2", "0");
    await action("Measure Y").tap();
    await expect(rows.last().getByRole("cell").last()).toHaveText("100.0%");
    expect((await action("Measure Y").boundingBox())!.y).toBeCloseTo(position.y, 0);
    for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(viewport);
      expect(await dialog.evaluate(node =>
        node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight)).toBe(true);
      await expect(action("Measure Y")).toBeInViewport({ ratio: 1 });
    }
    await action("Fresh copy").tap();
    await action("Measure in Z basis").tap();
    await expect(dialog).toContainText("P(|0⟩) 75.0%");
    await action("Close experiment").tap();
    await expect(scrub).toHaveValue("0.5");
    await expect(page.locator(".details")).toContainText("During gate 1");
    await button(page, "Resume run").tap();
    await expect(button(page, "Replay")).toBeEnabled({ timeout: 9000 });
    await expect(page.locator(".probability")).toContainText("P(|0⟩) 50.0%");
    await button(page, "Unitary probes").tap();
    await expect(button(page, "Measure one")).toHaveCount(0);
  });
});
