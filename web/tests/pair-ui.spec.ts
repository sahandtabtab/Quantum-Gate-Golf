import { expect, test, type Page } from "@playwright/test";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

async function openPairs(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("qubit-golf-options", JSON.stringify({ sound: false, speed: 2 }));
  });
  await page.goto("/");
  await button(page, "Open Two-qubit lab").click();
  await expect(page.getByTestId("pair-scene").locator("canvas")).toBeVisible();
}

async function probabilities(page: Page) {
  return page.locator(".pairAmplitudes b").allTextContents();
}

const even = ["50.00%", "0.00%", "0.00%", "50.00%"];
const odd = ["0.00%", "50.00%", "50.00%", "0.00%"];

test("compare target reveals a hidden Bell sign and follows the displayed copy or playhead", async ({ page }) => {
  await openPairs(page);
  const press = (name: string) => button(page, name).click();
  await press("Mission 3, The invisible sign");
  await press("Add X on A");
  await press("Run");
  await expect(page.getByText("Try again · 0.00%")).toBeVisible({ timeout: 9000 });
  const records = () => page.evaluate(() => localStorage.getItem("qubit-golf-pairs"));
  const before = await records();
  const scene = page.getByTestId("pair-scene");
  const bounds = await scene.boundingBox();
  const table = page.getByRole("table", { name: "Predicted joint probabilities" });
  const cells = table.getByRole("cell");
  await press("Compare target");
  await expect(cells).toHaveText([...odd, ...odd]);
  await expect(page.getByText("Same odds in ZZ")).toBeVisible();
  expect(await scene.boundingBox()).toEqual(bounds);
  await button(page, "Try XX").press("Enter");
  await expect(button(page, "Joint state")).toBeFocused();
  await expect(button(page, "Compare in X")).toHaveAttribute("aria-pressed", "true");
  await expect(cells).toHaveText([...even, ...odd]);
  await expect(page.getByText("A and B agree 100.00% vs 0.00%")).toBeVisible();
  await press("Joint state");
  expect(await probabilities(page)).toEqual(even);

  await press("Measure A");
  const copy = await probabilities(page);
  await press("Compare target");
  await expect(table.getByRole("rowheader", { name: "Copy" })).toBeVisible();
  await expect(cells).toHaveText([...copy, ...odd]);
  await press("Joint state");
  await press("Restore");
  await press("Compare in Z");
  await press("Compare target");
  await press("Add CZ");
  await expect(cells).toHaveText([...odd, ...odd]);
  const cursor = page.getByRole("slider", { name: "Scrub circuit" });
  // The live timeline now spans X and CZ. Halfway through X is t=1/4.
  await expect(cursor).toHaveAttribute("aria-valuetext", /Gate 2 of 2, 100/);
  await cursor.fill("0.25");
  await expect(cells).toHaveText([...Array(4).fill("25.00%"), ...odd]);
  await press("Joint state");
  await expect(cursor).toHaveValue("0.25");
  await expect(button(page, "Select gate 2, CZ")).toBeVisible();
  expect(await records()).toBe(before);
  await expect(button(page, "Next")).toHaveCount(0);
});

test.describe("phone detector comparison", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("mixed axes reveal a phase on the wrong wire and follow the corrected run", async ({ page }) => {
    await openPairs(page);
    const tap = (name: string) => button(page, name).tap();
    await page.getByRole("combobox", { name: "Select mission" }).selectOption("3");
    for (const gate of ["H on A", "A→B", "X on A"]) await tap("Add " + gate);
    await tap("Use wire B");
    await tap("Add S on B");
    await tap("Run");
    await expect(page.getByText("Try again · 0.00%")).toBeVisible({ timeout: 9000 });
    const verdict = await page.locator(".labResponse [data-outcome]").boundingBox();
    const controls = await page.locator(".labTransport").boundingBox();
    expect(verdict!.y + verdict!.height).toBeLessThan(controls!.y);
    await tap("Compare target");
    await tap("Try XY");
    const table = page.getByRole("table");
    await expect(table.getByRole("cell")).toHaveText([...even, ...odd]);
    await expect(button(page, "Detector A in X")).toHaveAttribute("aria-pressed", "true");
    await expect(button(page, "Detector B in Y")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Same signs 100.00% vs 0.00%")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await tap("Use wire A");
    await tap("Replace with S on A");
    await expect(table.getByRole("cell")).toHaveText([...odd, ...odd]);
    await expect(button(page, "Next")).toHaveCount(0);
    await tap("Run");
    await expect(button(page, "Next")).toBeVisible({ timeout: 9000 });
    await expect(page.getByText("Odds match in all 9 settings")).toBeVisible();
    await expect(table.getByRole("cell")).toHaveText([...odd, ...odd]);
    await tap("Next");
    await expect(table).toHaveCount(0);
    await tap("Sandbox");
    await expect(button(page, "Compare target")).toHaveCount(0);
  });
});

test("a Bell circuit entangles both wires, responds to detector changes and measures a separate copy", async ({ page }) => {
  await openPairs(page);
  const concurrence = page.locator(".pairConcurrence b");
  await button(page, "Add H on A").click();
  await button(page, "Add A→B").click();
  await expect(concurrence).toHaveText("1.000");
  await expect(button(page, "Next")).toHaveCount(0);
  expect(await probabilities(page)).toEqual(even);
  expect(await page.evaluate(()=>localStorage.getItem("qubit-golf-pairs"))).toBeNull();
  await button(page, "Run").click();
  await expect(page.getByText("Solved · 100.00%")).toBeVisible({ timeout: 10000 });
  await expect(concurrence).toHaveText("1.000");
  expect(await probabilities(page)).toEqual(even);
  await button(page, "Compare in Y").click();
  expect(await probabilities(page)).toEqual(odd);
  await button(page, "Detector A in Z").click();
  expect(await probabilities(page)).toEqual(Array(4).fill("25.00%"));
  await button(page, "Detector B in Z").click();
  await button(page, "Measure A").click();
  await expect(concurrence).toHaveText("0.000");
  const measured = await probabilities(page);
  expect([measured[0], measured[3]].sort()).toEqual(["0.00%", "100.00%"]);
  await button(page, "Measure B").click();
  await expect(page.getByText(/B → .*100.00%/)).toBeVisible();
  expect(await probabilities(page)).toEqual(measured);
  await button(page, "Restore").click();
  expect(await probabilities(page)).toEqual(even);
  await expect(concurrence).toHaveText("1.000");
  await button(page, "Next").click();
  await expect(page.getByRole("heading", { name: "Opposite outcomes" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Scrub circuit" })).toBeDisabled();
  await button(page, "Back to menu").click();
  await openPairs(page);
  await expect(page.getByRole("heading", { name: "Opposite outcomes" })).toBeVisible();
});

test("reordering and replacing a full circuit leave the played sequence available for review", async ({ page }) => {
  await openPairs(page);
  await button(page, "Use wire B").click();
  await button(page, "Add B→A").click();
  await button(page, "Add H on B").click();
  const columns = page.locator(".pairWires button");
  await columns.last().dragTo(columns.first());
  await button(page, "Run").click();
  await expect(button(page, "Next")).toBeVisible({ timeout: 10000 });
  await button(page, "Previous gate").click();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await expect(button(page, "Next")).toHaveCount(0);
  await button(page, "Next gate").click();
  const cursor = page.getByRole("slider", { name: "Scrub circuit" });
  await cursor.press("ArrowLeft");
  await expect(cursor).toHaveValue("0.9999");
  await button(page, "Next gate").click();
  await expect(button(page, "Next")).toBeVisible();
  await button(page, "Replace with X on B").click();
  await expect(button(page, "Select gate 1, X on B")).toBeVisible();
  await expect(page.locator(".pairWires button")).toHaveCount(2);
  await expect(button(page, "Next")).toHaveCount(0);
  await expect(page.locator(".pairAmplitudes b")).toHaveText(["0.00%", "0.00%", "0.00%", "100.00%"]);
  await button(page, "Previous gate").click();
  await expect(cursor).toHaveValue("0.5");
  expect(await probabilities(page)).toEqual(["0.00%", "100.00%", "0.00%", "0.00%"]);
  await button(page, "Replay").click();
  await expect(cursor).toHaveValue("1", { timeout: 10000 });
  expect(await probabilities(page)).toEqual(even);
  await expect(page.getByText("Draft changed")).toBeVisible();
  await button(page, "Undo").click();
  await expect(button(page, "Next")).toBeVisible();
  await columns.first().dragTo(page.locator(".pairPalette"));
  await columns.first().dragTo(page.locator(".pairPalette"));
  await expect(button(page, "Clear circuit")).toBeEnabled();
  await expect(page.locator(".pairAmplitudes b")).toHaveText(["100.00%", "0.00%", "0.00%", "0.00%"]);
  await button(page, "Clear circuit").click();
  await expect(cursor).toBeDisabled();
  expect(await probabilities(page)).toEqual(["100.00%", "0.00%", "0.00%", "0.00%"]);
  await button(page, "Undo").click();
  await expect(page.locator(".pairWires button")).toHaveCount(1);
});

test("mobile sandbox accepts a measured input and keeps ten gates on two compact wires", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPairs(page);
  await page.getByRole("combobox", { name: "Select mission" }).selectOption("2");
  await expect(page.getByRole("heading", { name: "The invisible sign" })).toBeVisible();
  await button(page, "Sandbox").click();
  await button(page, "Add X on A").click();
  await button(page, "Run").click();
  await expect(page.getByText("Run complete")).toBeVisible({ timeout: 8000 });
  await button(page, "Measure A").click();
  await button(page, "Use current state").click();
  await expect(page.getByText("Captured state")).toBeVisible();
  expect(await probabilities(page)).toEqual(["0.00%", "0.00%", "100.00%", "0.00%"]);
  await expect(button(page, "Replay")).toBeDisabled();
  await button(page, "Reset to |00⟩").click();
  expect(await probabilities(page)).toEqual(["100.00%", "0.00%", "0.00%", "0.00%"]);
  for (let i = 0; i < 5; i++) {
    await button(page, "Add S⁻¹ on A").click();
    await button(page, "Add A→B").click();
  }
  await expect(page.locator(".pairWires button")).toHaveCount(10);
  await page.setViewportSize({ width: 320, height: 667 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);
  const wires = await page.getByRole("group", { name: "Gate sequence" }).boundingBox();
  expect(wires!.height).toBeLessThan(100);
  expect(await page.evaluate(() => localStorage.getItem("qubit-golf-pairs"))).toBeNull();
});

test("the general sandbox keeps both circuits and routes shortcuts to the selected editor", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("qubit-golf-options", JSON.stringify({ speed: 2, sound: false })));
  await page.goto("/");
  const press = (name: string) => button(page, name).click();
  await press("Start sandbox");
  await press("H Hadamard");
  await page.setViewportSize({ width: 861, height: 720 });
  await press("Pair sandbox");
  await expect(page.getByRole("heading", { name: "Pair sandbox" })).toBeVisible();
  await expect(button(page, "Run")).toBeInViewport({ ratio: .99 });
  await expect(page.getByRole("navigation", { name: "Two-qubit missions" })).toHaveCount(0);
  await press("Add H on A");
  await press("Add A→B");
  await page.keyboard.press("r");
  await expect(page.getByText("Run complete")).toBeVisible({ timeout: 10000 });
  expect(await probabilities(page)).toEqual(even);
  await press("Single state");
  await expect(page.getByText("1/32", { exact: true })).toBeVisible();
  await expect(button(page, "Replay")).toBeDisabled();
  await page.keyboard.press("Backspace");
  await expect(page.getByText("0/32", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 700 });
  await press("Pair sandbox");
  await expect(page.locator(".pairWires button")).toHaveCount(2);
  await expect(page.getByTestId("pair-scene").locator("canvas")).toBeVisible();
  expect(await probabilities(page)).toEqual(even);
  await press("Measure A");
  await press("Restore");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);
  await press("Unitary probes");
  await expect(page.getByLabel("Sandbox unitary probes")).toBeVisible();
  await press("Main menu");
  await expect(button(page, "Start sandbox")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("qubit-golf-pairs"))).toBeNull();
});
