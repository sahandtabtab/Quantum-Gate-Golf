import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });

test("the primary campaign action follows the last course without changing level locks", async ({ page }) => {
  await page.goto("/");
  await button(page, "Open Unitary design levels").click();
  await button(page, /Start Unitary design Level 1:/).click();
  const title = await page.locator(".objective h1").textContent() ?? "";
  expect(title).toBe("Design X gate");
  await page.reload();
  await button(page, "Play now").click();
  await expect(page.locator(".objective h1")).toHaveText(title);
  await button(page, "Main menu").click();
  await button(page, "Open Unitary design levels").click();
  await expect(button(page, "Unitary design level 2 locked")).toBeDisabled();
});

test("lab resume follows the active spin experiment", async ({ page }) => {
  await page.goto("/");
  await button(page, "Quantum lab").click();
  await button(page, "Open Spin echo").click();
  await button(page, /Experiment 2, Drifting field/).click();
  await button(page, "Back to menu").click();
  await button(page, "Enter lab").click();
  await expect(page.getByRole("heading", { name: "Drifting field" })).toBeVisible();
});

test("two-qubit mission survives reload and reset clears the bookmark", async ({ page }) => {
  await page.goto("/");
  await button(page, "Quantum lab").click();
  await button(page, "Open Two-qubit lab").click();
  await button(page, /Mission 2, Opposite outcomes/).click();
  await page.reload();
  await button(page, "Quantum lab").click();
  await button(page, "Enter lab").click();
  await expect(page.getByRole("heading", { name: "Opposite outcomes" })).toBeVisible();
  await button(page, "Back to menu").click();
  await button(page, "Settings").click();
  page.once("dialog", confirm => confirm.accept());
  await button(page, "Reset progress").click();
  await button(page, "Enter lab").click();
  await expect(page.getByRole("heading", { name: "Shared fate" })).toBeVisible();
});
