import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function start(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("qubit-golf-options", JSON.stringify({ sound: false, speed: 2 }));
  });
  await page.goto("/");
  await button(page, "Quantum lab").click();
  await button(page, "Open Two-qubit lab").click();
}

test("a prepared pair can cross the CHSH bound, sample copies, and return to its original circuit", async ({ page }) => {
  await start(page);
  await button(page, "Add H on A").click();
  await button(page, "Use wire B").click();
  await button(page, "Add A→B").click();
  await button(page, "Run").click();
  await expect(button(page, "Next")).toBeVisible({ timeout: 12000 });
  await button(page, "Bell test").click();
  await expect(page.getByRole("heading", { name: "Bell test" })).toBeVisible();
  const meter = page.locator(".bellMeter strong");
  await expect(meter).toHaveText("2.000");
  await expect(page.getByText("Within the local limit")).toBeVisible();
  await page.getByRole("slider", { name: "Angle B0" }).fill("45");
  await expect(page.getByText("Above the local limit")).toBeVisible();
  await page.getByRole("slider", { name: "Angle B1" }).fill("-45");
  await expect(button(page, "Inspect A0 and B1")).toHaveAttribute("aria-pressed", "true");
  await expect(meter).toHaveText("2.828");
  await expect(page.getByText("Quantum maximum")).toBeVisible();
  await button(page, "Sample 400 pairs").click();
  await expect(page.locator(".bellReadings small")).toHaveCount(4);
  await button(page, "Inspect A1 and B1").click();
  await expect(page.locator(".pairConcurrence b")).toHaveText("A₁ · B₁");
  await expect(meter).toHaveText("2.828");
  await button(page, "|00⟩").click();
  await expect(page.locator(".bellReadings small")).toHaveCount(0);
  await expect(meter).toHaveText("1.414");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Escape");
  await expect(button(page, "Bell test")).toBeFocused();
  await expect(button(page, "Next")).toBeVisible();
  await expect(button(page, "Use wire B")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".pairConcurrence b")).toHaveText("1.000");
  await expect(page.getByRole("slider", { name: "Scrub circuit" })).toHaveValue("1");
});

test("phone Bell test has an example and leaves an unplayed draft intact", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await start(page);
  await button(page, "Add X on A").click();
  await button(page, "Bell test").click();
  await expect(page.getByText(/Product state/)).toBeVisible();
  await button(page, "How it works").click();
  await button(page, "Show maximum").click();
  await expect(page.locator(".bellMeter strong")).toHaveText("2.828");
  await button(page, "Sample 400 pairs").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await button(page, "Reset angles").click();
  await expect(page.locator(".bellReadings small")).toHaveCount(0);
  await button(page, "Back to circuit").click();
  await expect(button(page, "Select gate 1, X on A")).toBeVisible();
  await expect(button(page, "Replay")).toBeDisabled();
  await expect(page.locator(".pairConcurrence b")).toHaveText("0.000");
});
