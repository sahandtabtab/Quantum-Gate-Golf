import { expect, test, type Page } from "@playwright/test";
import { STANDARD_GATES, applyGate, formatState, stateFromBloch } from "../src/quantum";

async function openGates(page: Page) {
  await page.getByRole("button", { name: "Open guide" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Gates", exact: true }).click();
  return dialog;
}

test("the gate reference shows the simulator's four outputs without editing the circuit", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sandbox" }).click();
  await page.getByRole("button", { name: "X Bit flip" }).click();
  const dialog = await openGates(page);
  const probes = [
    ["|0⟩", 0, 0], ["|1⟩", Math.PI, 0],
    ["|+x⟩", Math.PI / 2, 0], ["|+y⟩", Math.PI / 2, Math.PI / 2],
  ] as const;
  for (const name of ["H", "X", "Y", "Z", "S", "SDG", "T", "TDG"]) {
    const gate = STANDARD_GATES[name];
    const key = dialog.getByRole("button", { name: gate.symbol, exact: true });
    await key.click();
    await expect(key).toHaveAttribute("aria-pressed", "true");
    for (const [label, theta, phi] of probes) {
      const actual = dialog.getByRole("group", { name: "Input " + label });
      const state = applyGate(stateFromBloch(theta, phi), gate);
      await expect(actual).toContainText(formatState(state));
      for (const [i, { re, im }] of state.entries()) {
        await expect(actual).toContainText(`P(${i}) ${(100 * (re ** 2 + im ** 2)).toFixed(1)}%`);
      }
    }
  }
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Current gate sequence").getByRole("button")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Gate 1: X" })).toBeVisible();
});

test("phone reference shows opposite phase shifts with unchanged Z probabilities", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const dialog = await openGates(page);
  const plus = dialog.getByRole("group", { name: "Input |+x⟩" });
  for (const [symbol, beta] of [["S", "0.00+0.71i"], ["S⁻¹", "0.00-0.71i"]]) {
    await dialog.getByRole("button", { name: symbol, exact: true }).click();
    await expect(plus).toContainText("(" + beta + ")|1⟩");
    await expect(plus).toContainText("P(0) 50.0%");
    await expect(plus).toContainText("P(1) 50.0%");
  }
  for (const width of [320, 390, 480]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  }
});

for (const [mode, topic] of [["Spin echo", "signed rotation pulses"], ["Two-qubit lab", "Controlled gates"]]) {
  test(`${mode} keeps its own gate instructions`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Quantum lab" }).click();
    await page.getByRole("button", { name: "Open " + mode, exact: true }).click();
    const dialog = await openGates(page);
    await expect(dialog).toContainText(topic);
    await expect(dialog.getByRole("group", { name: "Select a gate" })).toHaveCount(0);
  });
}
