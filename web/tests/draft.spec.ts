import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });

async function open(page: Page) {
  await page.addInitScript(() => localStorage.setItem("qubit-golf-options", '{"sound":false,"speed":2}'));
  await page.goto("/");
}

test("a missed full draft can be corrected in place without overwriting the replay or changing XP", async ({ page }) => {
  await open(page);
  await button(page, "Play now").click();
  await button(page, /^X /).click();
  await expect(button(page, /^H /)).toBeDisabled();
  await button(page, "RUN").click();
  await expect(button(page, /^H /)).toHaveAttribute("aria-description","Replace gate 1", { timeout: 9000 });
  await expect(page.getByText("Replace gate 1")).toHaveCount(0);
  await button(page, /^H /).click();
  await expect(button(page, "Gate 1: H")).toBeVisible();
  await expect(page.getByText("Solved", { exact: true })).toHaveCount(0);
  await button(page, "Replay").click();
  await expect(page.getByText("Try again")).toBeVisible({ timeout: 9000 });
  await expect(button(page, "Gate 1: H")).toBeEnabled();
  await expect(page.getByLabel("Current result")).toContainText("50.00%");
  await button(page, "Undo").click();
  await expect(button(page, "Gate 1: X")).toBeVisible();
  await button(page, "Redo").click();
  await expect(button(page, "Gate 1: H")).toBeVisible();
  await button(page, "RUN").click();
  await expect(page.getByText("+115 XP")).toBeVisible({ timeout: 9000 });
  await button(page, "Next level").click();
  await expect(button(page, "Undo")).toBeDisabled();
  await expect(button(page, "Replay")).toBeDisabled();
});

test("reorder, remove and reset have reversible wire history on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await open(page);
  await button(page, "Start sandbox").click();
  await button(page, /^H /).click();
  await button(page, /^X /).click();
  await button(page, "Gate 2: X").dragTo(button(page, "Gate 1: H"));
  await button(page, "Gate 1: X").dragTo(page.locator(".palette"));
  await button(page, "Gate 1: H").dragTo(page.locator(".palette"));
  await page.keyboard.press("Control+z");
  await expect(button(page, "Gate 1: H")).toBeVisible();
  await page.keyboard.press("Backspace");
  await expect(button(page, "Gate 1: X")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Undo").click();
  await expect(button(page, "Gate 2: X")).toBeVisible();
  await page.keyboard.press("Control+Shift+z");
  await expect(button(page, "Gate 1: X")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await button(page, "Reset").click();
  await expect(button(page, "Redo")).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(button(page, "Gate 1: X")).toBeVisible();
  await expect(button(page, "Gate 2: H")).toBeVisible();
  await expect(button(page, "Replay")).toBeDisabled();
  await button(page, /^T /).click();
  await expect(button(page, "Redo")).toHaveCount(0);
});
