import { expect, test, type Page } from "@playwright/test";
import { PUZZLES, directionLabel, puzzleCases, sequenceStates } from "../src/quantum";

test("unitary targets describe output directions without revealing the reference gates", () => {
  const labels = (id: string) => puzzleCases(PUZZLES.find(p => p.id === id)!).map(p => p.targetLabel);
  expect(labels("design_sqrt_x")).toEqual(["|+x⟩", "|0⟩", "|−y⟩"]);
  expect(labels("design_inverse_sqrt_x")).toEqual(["|+x⟩", "|1⟩", "|+y⟩"]);
  expect(labels("design_clifford_t_mix")).toEqual(["|+x⟩", "(0, -0.71, 0.71)", "(0, -0.71, -0.71)"]);
  expect(labels("robust_x_gate")).toEqual(["|+x⟩", "|−y⟩", "|1⟩"]);
  for (const puzzle of PUZZLES.filter(p => p.kind === "gate-design")) {
    for (const probe of puzzleCases(puzzle)) {
      // In play order X, Y, Z add a global phase of -i.
      const output = sequenceStates([...puzzle.targetOperation!, "X", "Y", "Z"], probe.startState).at(-1)!;
      expect(probe.targetLabel, puzzle.id).toBe(directionLabel(output));
      expect(probe.targetLabel).toMatch(/^(\|([+−][xy]|[01])⟩|\([-0-9., ]+\))$/);
    }
  }
});

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const probe = (page: Page, ket: string) => button(page, `Show target for ${ket} probe`);
const progress = (page: Page) => page.evaluate(() => localStorage.getItem("quantum-gate-golf-progress-v1"));

async function campaign(page: Page, course: string, level: number) {
  const prior = PUZZLES.filter(p => course === "Unitary design" ? p.kind === "gate-design" && !p.robust : p.robust)
    .slice(0, level - 1).map(p => p.id);
  await page.addInitScript(ids => {
    localStorage.setItem("qubit-golf-options", '{"speed":1,"extended":true,"sound":false}');
    const cleared = { solved: true, bestGates: 3, bestScore: 1200, xpAwarded: 185, xpSpent: 0 };
    localStorage.setItem("quantum-gate-golf-progress-v1", JSON.stringify(Object.fromEntries(ids.map(id => [id, cleared]))));
  }, prior);
  await page.goto("/");
  await button(page, `Open ${course} levels`).click();
  await button(page, new RegExp(`Start ${course} Level ${level}:`)).click();
}

// The gold point should move on the actual WebGL canvas even when no
// animation is running. Use broad regions in the default orbit.
function marker(page: Page) {
  return page.getByTestId("bloch-scene").locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext("webgl2")!;
    const { width, height } = canvas;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let count = 0, x = 0, y = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 200 && pixels[i + 1] > 190 && pixels[i + 2] < 126) {
        x += (i / 4) % width;
        y += Math.floor(i / 4 / width);
        count++;
      }
    }
    if (count < 10) return null;
    if (y / count < height / 4) return "south";
    if (x / count >= width / 2) return "right";
    return y / count < height / 2 ? "lower left" : "upper left";
  });
}

test("one matching arrow does not solve Design X, and focus moves the target without running a gate", async ({ page }) => {
  await campaign(page, "Unitary design", 1);
  // The pixel check below tracks the Dark theme’s gold point.
  await button(page, "Switch to dark mode").click();
  const before = await progress(page);
  const guide = page.locator(".probeGuide");
  await probe(page, "|+x⟩").press("Enter");
  await expect.poll(() => marker(page)).toBe("lower left");
  await probe(page, "|0⟩").click();
  await expect.poll(() => marker(page)).toBe("south");
  await button(page, "Z Phase flip").click();
  await probe(page, "|+y⟩").click();
  await expect.poll(() => marker(page)).toBe("upper left");
  await expect(guide).toHaveText("Target |−y⟩100.0% match");
  await expect(page.getByRole("button", {name:"Next level"})).toHaveCount(0);
  await expect(button(page, "Replay")).toBeDisabled();
  await button(page, "RUN").click();
  await expect(page.getByText("Try again", { exact: true })).toBeVisible();
  await expect(guide).toContainText("100.0% match");
  await expect(page.getByLabel("Current result")).toContainText("0.00%");
  await expect(page.locator(".coach")).toContainText("|+y⟩ matches its target");
  await expect(page.locator(".probeTable tbody tr td:last-child")).toHaveText(["0.0%", "100.0%", "0.0%"]);
  await probe(page, "|+y⟩").click();
  await expect.poll(() => marker(page)).toBeNull();
  await expect(page.locator(".wireGate")).toHaveText("Z");
  expect(await progress(page)).toBe(before);
});

test("scrubbing the selected probe follows the played circuit and scores only on finish", async ({ page }) => {
  await campaign(page, "Unitary design", 7);
  await expect(page.locator(".details")).not.toContainText("H S H");
  const before = await progress(page);
  for (const gate of ["H Hadamard", "S Quarter phase", "H Hadamard"]) await button(page, gate).click();
  await button(page, "RUN").click();
  await button(page, "Pause run").click();
  const slider = page.getByRole("slider", { name: "Scrub last run" });
  await slider.fill("1.5");
  await probe(page, "|0⟩").click();
  const guide = page.locator(".probeGuide");
  await expect(guide).toContainText("14.6% match");
  await expect(page.locator('.probeTable [aria-current="true"] td')).toHaveText(["|−y⟩", "14.6%"]);
  await probe(page, "|+y⟩").click();
  await expect(slider).toHaveValue("1.5");
  await expect(guide).toContainText("50.0% match");
  await slider.fill("3");
  await expect(guide).toContainText("100.0% match");
  await expect(button(page, "Next level")).toHaveCount(0);
  expect(await progress(page)).toBe(before);
  await button(page, "Finish run").click();
  await expect(button(page, "Next level")).toBeVisible();
  await expect(page.locator(".award")).toHaveText("+185 XP");
  await button(page, "Next level").click();
  await expect(page.locator(".probePicker [aria-pressed=true]")).toHaveCount(0);
  await expect(page.locator(".probeTable tbody tr td:first-of-type")).toHaveText(["|+x⟩", "|1⟩", "|+y⟩"]);
});

test("the robust probe compares an overrotated pulse with the ideal target", async ({ page }) => {
  await campaign(page, "Robust gate design", 3);
  await probe(page, "|0⟩").click();
  await page.keyboard.press("5"); // X180 becomes a 198 degree turn
  await button(page, "RUN").click();
  await expect(page.getByText("Try again", { exact: true })).toBeVisible();
  await expect(page.locator(".probeGuide span")).toHaveText(["Target |1⟩", "97.6% match"]);
  await expect(page.getByLabel("Current result")).toContainText("98.77%");
  await button(page, "Reset").click();
  await expect(page.locator(".probePicker [aria-pressed=true]")).toHaveCount(0);
});

test.describe("phone probe targets", () => {
  test.use({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true });

  test("a shared rotation keeps the selected trail, pin and review angle through graphics loss", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("qubit-golf-options", '{"speed":2,"extended":true,"sound":false,"board":"charcoal"}'));
    await page.goto("/Quantum-Gate-Golf/#shot-v1=4,u,1,0,0,135");
    const scene = page.getByTestId("bloch-scene");
    await probe(page, "|0⟩").tap();
    await expect(page.locator(".probeGuide")).toHaveText("Target (0, -0.71, -0.71)");
    await button(page, "H Hadamard").tap();
    await button(page, "S Quarter phase").tap();
    await button(page, "RUN").tap();
    await expect(button(page, "Replay")).toBeEnabled({ timeout: 9000 });
    await button(page, "Pin path").tap();
    await button(page, "T Eighth phase").tap();
    await button(page, "Replay").tap();
    await expect(button(page, "Replay")).toBeEnabled({ timeout: 9000 });
    await expect(page.locator(".wireGate")).toHaveText(["H", "S", "T"]);
    await expect(page.locator(".probeGuide")).toContainText("14.6% match");
    await button(page, "Presentation mode").tap();
    const slider = page.getByRole("slider", { name: "Scrub last run" });
    await slider.fill("1.5");
    const start = (await slider.boundingBox())!;
    await scene.locator("canvas").dispatchEvent("webglcontextlost");
    await expect(scene.locator(".fallbackArrow")).toHaveCount(3);
    await expect(scene.locator(".fallbackTrail")).toHaveCount(2);
    const point = scene.locator(".fallbackMarker");
    await expect(point).toBeVisible();
    expect(Number(await point.getAttribute("cy"))).toBeGreaterThan(0);
    await probe(page, "|+y⟩").tap();
    await expect(page.locator(".probeGuide")).toContainText("Target (0, -0.71, 0.71)");
    expect(Number(await point.getAttribute("cy"))).toBeLessThan(0);
    await expect(scene.locator(".fallbackTrail").last()).toHaveAttribute("stroke", "#d3a9fc");
    await probe(page, "|+y⟩").tap();
    await expect(scene.locator(".fallbackTrail")).toHaveCount(6);
    await expect(point).toHaveCount(0);
    await expect(slider).toHaveValue("1.5");
    expect((await slider.boundingBox())!.y).toBeCloseTo(start.y, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await button(page, "Exit presentation").tap();
    await expect(page.locator(".wireGate")).toHaveText(["H", "S", "T"]);
  });
});
