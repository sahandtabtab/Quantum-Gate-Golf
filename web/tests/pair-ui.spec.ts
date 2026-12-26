import { expect, test, type Page } from "@playwright/test";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

async function openPairs(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("qubit-golf-options", JSON.stringify({ sound: false, speed: 2 }));
  });
  await page.goto("/");
  await button(page, "Quantum lab").click();
  await button(page, "Open Two-qubit lab").click();
  await expect(page.getByTestId("pair-scene").locator("canvas")).toBeVisible();
}

async function probabilities(page: Page) {
  return page.locator(".pairAmplitudes b").allTextContents();
}

const even = ["50.00%", "0.00%", "0.00%", "50.00%"];
const odd = ["0.00%", "50.00%", "50.00%", "0.00%"];

test("a Bell circuit entangles both wires, responds to detector changes and measures a separate copy", async ({ page }) => {
  await openPairs(page);
  const concurrence = page.locator(".pairConcurrence b");
  await button(page, "Add H on A").click();
  await button(page, "Add A→B").click();
  await expect(concurrence).toHaveText("0.000");
  await expect(button(page, "Next")).toHaveCount(0);
  expect(await probabilities(page)).toEqual(["100.00%", "0.00%", "0.00%", "0.00%"]);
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
  await button(page, "Move left").click();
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
  await button(page, "Previous gate").click();
  await expect(cursor).toHaveValue("0.5");
  expect(await probabilities(page)).toEqual(["50.00%", "50.00%", "0.00%", "0.00%"]);
  await button(page, "Replay").click();
  await expect(cursor).toHaveValue("1", { timeout: 10000 });
  expect(await probabilities(page)).toEqual(even);
  await expect(page.getByText("Draft changed")).toBeVisible();
  await button(page, "Undo").click();
  await expect(button(page, "Next")).toBeVisible();
  await button(page, "Remove gate").click();
  await button(page, "Remove gate").click();
  await expect(button(page, "Clear circuit")).toBeEnabled();
  expect(await probabilities(page)).toEqual(even);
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
