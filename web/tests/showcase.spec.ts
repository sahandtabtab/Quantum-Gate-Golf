import { expect, test } from "@playwright/test";

test("showcase follows the spinor through 2π and 4π and opens its lab experiment", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", error => errors.push(error));
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Watch showcase").click();
  const screen = page.getByTestId("bloch-scene").locator("canvas");
  await expect(screen).toBeVisible();
  const canvas = await screen.elementHandle();
  const timeline = page.getByRole("slider", { name: "Showcase timeline" });
  await button("Spin echo").click();
  await timeline.fill("0.445");
  await expect(page.locator(".demonstration")).toContainText("Coherence  0.2%");
  await button("The hidden sign").click();
  await timeline.fill("0.445");
  await expect(page.locator(".demonstration")).toContainText("Dark  100.0%");
  await timeline.fill("0.95");
  await expect(page.locator(".demonstration")).toContainText("Bright  100.0%");
  await button("Off resonance").click();
  await expect(page.locator(".demonstration")).toContainText("Worst fidelity");
  await button("Three probes").click();
  await timeline.fill("0.39");
  await expect(page.locator(".demonstration .on")).toHaveText("S");
  expect(await canvas!.evaluate(element => element.isConnected)).toBe(true);
  await button("Off resonance").click();
  await button("Try in lab").click();
  await expect(page.getByRole("heading", { name: "Off resonance" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("qubit-golf-lab"))).toBeNull();
  expect(errors).toEqual([]);
});

test("watching a demo on mobile can seed a sandbox draft without running it", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/");
  await page.getByRole("button", { name: "Watch showcase" }).click();
  await page.getByRole("button", { name: "Pause showcase" }).click();
  await expect(page.getByRole("button", { name: "Play showcase" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole("button", { name: "Try in sandbox" }).click();
  await expect(page.getByText("8/32")).toBeVisible();
  await expect(page.getByLabel("Sandbox unitary probes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Replay", exact: true })).toBeDisabled();
});
