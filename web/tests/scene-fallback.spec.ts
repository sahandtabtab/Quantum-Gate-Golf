import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function noGraphics(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, "WebGL2RenderingContext", { value: undefined });
    localStorage.setItem("qubit-golf-options", JSON.stringify({ speed: 2, sound: false }));
  });
  await page.goto("/");
  await expect(page.locator(".resonator .fallbackMount svg")).toBeVisible();
}

test("campaign completion, review, replay and next level work with WebGL2 disabled", async ({ page }) => {
  await noGraphics(page);
  await button(page, "Play now").click();
  const scene = page.getByTestId("bloch-scene");
  await expect(scene.locator(".fallbackArrow")).toHaveCount(1);
  await expect(scene.locator("foreignObject [role=math]")).toHaveText(["|0⟩", "|1⟩", "x", "y"]);
  await button(page, "H Hadamard").click();
  await expect(scene.locator(".fallbackTrail")).toHaveCount(1);
  await expect(button(page, "Next level")).toHaveCount(0);
  await button(page, "RUN").click();
  await expect(button(page, "Next level")).toBeVisible({ timeout: 9000 });
  await expect(scene.locator(".fallbackTrail")).toHaveCount(1);
  await button(page, "Replay").click();
  await expect(button(page, "Next level")).toBeVisible({ timeout: 9000 });
  await button(page, "Next level").click();
  await expect(scene.locator(".fallbackTrail")).toHaveCount(0);
});

test("blocked context creation preserves sandbox orbit and point picking", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.addInitScript(() => {
    const create = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
      return kind === "webgl2" ? null : create.call(this, kind, options);
    } as typeof create;
  });
  await page.goto("/");
  await button(page, "Start sandbox").click();
  const svg = page.locator(".fallbackMount svg");
  await expect(svg).toBeVisible();
  const arrow = svg.locator(".fallbackArrow line");
  const before = await arrow.getAttribute("y2");
  const box = (await svg.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * .65);
  await page.mouse.up();
  await expect(arrow).not.toHaveAttribute("y2", before!);
  await button(page, "Pick initial state on sphere").click();
  await svg.click({ position: { x: box.width / 2, y: box.height / 2 } });
  await expect(button(page, "Pick initial state on sphere")).toHaveAttribute("aria-pressed", "false");
  expect(Math.abs(Number(await arrow.getAttribute("y2")))).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test("fallback follows spin echo, two-qubit measurement and Bell detector axes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await noGraphics(page);
  await button(page, "Open Spin echo").click();
  await button(page, "Add πₓ").click();
  await page.locator(".labWire button").last().press("Alt+ArrowLeft");
  await button(page, "Run").click();
  await expect(button(page, "Next")).toBeVisible({ timeout: 10000 });
  await expect(page.locator(".fallbackTrail")).toHaveCount(1);
  await button(page, "Back to menu").click();
  await button(page, "Open Two-qubit lab").click();
  await button(page, "Add H on A").click();
  await button(page, "Add A→B").click();
  await button(page, "Run").click();
  await expect(page.locator(".pairConcurrence b")).toHaveText("1.000", { timeout: 9000 });
  await expect(page.getByTestId("pair-scene").locator(".fallbackTrail")).toHaveCount(2);
  await button(page, "Measure A").click();
  await expect(page.locator(".pairConcurrence b")).toHaveText("0.000");
  await button(page, "Restore").click();
  await button(page, "Bell test").click();
  const axis = page.locator(".fallbackDetector").last();
  const start = await axis.getAttribute("x2");
  await page.getByRole("slider", { name: "Angle B0" }).fill("45");
  await page.getByRole("slider", { name: "Angle B1" }).fill("-45");
  await expect(axis).not.toHaveAttribute("x2", start!);
  await expect(page.locator(".bellMeter strong")).toHaveText("2.828");
  await expect(page.getByTestId("pair-scene").locator(".fallbackArrow")).toHaveCount(2);
});

test("losing a WebGL context during a turn preserves playback and resolves the shot", async ({ page }) => {
  await page.goto("/");
  await button(page, "Play now").click();
  const scene = page.getByTestId("bloch-scene");
  await expect(scene.locator("canvas")).toBeVisible();
  await button(page, "H Hadamard").click();
  await button(page, "RUN").click();
  await expect(page.getByLabel("Puzzle status").getByText("Running")).toBeVisible();
  await scene.locator("canvas").evaluate((node) => {
    node.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(scene.locator(".fallbackArrow")).toHaveCount(1);
  await expect(button(page, "Next level")).toBeVisible({ timeout: 9000 });
  await expect(scene.locator(".fallbackTrail")).toHaveCount(1);
});

test("the interferometer and spin stay visible together on a small phone without WebGL", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await noGraphics(page);
  await button(page, "Open Interference").click();
  const diagram = page.getByRole("figure", { name: "Two-path interferometer" });
  await page.getByRole("slider", { name: "Reference phase" }).press("Home");
  await expect(diagram.locator(".labPort")).toHaveText(["Bright 0.00%", "Dark 100.00%"]);
  await button(page, "Run").click();
  await expect(page.getByText("Try again · 50.00%")).toBeVisible({ timeout: 10000 });
  await expect(diagram.locator(".labPort")).toHaveText(["Bright 50.00%", "Dark 50.00%"]);
  await expect(diagram).toBeInViewport({ ratio: .99 });
  await expect(page.getByTestId("bloch-scene").getByRole("img")).toBeInViewport({ ratio: .99 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);
});
