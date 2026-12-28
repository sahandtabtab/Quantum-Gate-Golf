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
  await expect(page.locator(".exhibitCopy p")).toHaveText("Three states. One circuit.");
  await timeline.fill("0.39");
  await expect(page.locator(".exhibitCopy p")).toHaveText("Each gate turns all three states together.");
  await expect(page.locator(".demonstration .on")).toHaveText("S");
  expect(await canvas!.evaluate(element => element.isConnected)).toBe(true);
  await button("Entanglement").click();
  await timeline.fill("0.57");
  await expect(page.locator(".demonstration")).toContainText("⟨XX⟩  1.00");
  await expect(page.getByTestId("pair-scene").locator("canvas")).toBeVisible();
  await timeline.fill("0.99");
  await expect(page.locator(".demonstration")).toContainText("⟨XX⟩  -1.00");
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

test("the home preview respects reduced motion and opens the selected demonstration", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const title = page.locator(".homeCaption .exhibitTitle");
  await expect(button("Play preview")).toBeVisible();
  await expect(title).toHaveText("Three probes");
  await button("Next preview").click();
  await expect(title).toHaveText("Entanglement");
  await expect(page.getByTestId("pair-scene").locator("canvas")).toBeVisible();
  await button("Next preview").click();
  await expect(title).toHaveText("Sketch a waveform. See the evolution");
  await button("Next preview").click();
  await expect(title).toHaveText("Spin echo");
  await button("Watch showcase").click();
  await expect(page.getByRole("heading", { name: "Spin echo" })).toBeVisible();
});

const activities = [
  ["Three probes", "Unitary probes"],
  ["Entanglement", "Shared fate"],
  ["Sketch a waveform. See the evolution", "Pulse sandbox"],
  ["Spin echo", "Spin echo"],
  ["The hidden sign", "The hidden sign"],
  ["Off resonance", "Off resonance"],
];

for (const [index, [title, destination]] of activities.entries()) {
  test(`the menu and Showcase titles open ${destination}`, async ({page}) => {
    await page.emulateMedia({reducedMotion:"reduce"});
    const button = (name:string) => page.getByRole("button",{name,exact:true});
    for (const full of [false, true]) {
      await page.setViewportSize(full ? {width:1280,height:800} : {width:360,height:740});
      await page.goto("/");
      if (full) {
        await button("Watch showcase").click();
        await button(title).click();
      } else {
        for (let i=0; i<index; i++) await button("Next preview").click();
      }
      const launch = button("Play "+title);
      await expect(launch).toBeInViewport();
      await launch.click();
      await expect(launch).toHaveCount(0);
      if (destination==="Unitary probes") {
        await expect(page.getByLabel("Sandbox unitary probes")).toBeVisible();
        await expect(page.getByText("8/32")).toBeVisible();
      } else if (destination==="Pulse sandbox") {
        await expect(button("Pulse sandbox")).toHaveAttribute("aria-pressed","true");
        await expect(button("Main menu")).toBeVisible();
      } else {
        await expect(page.getByRole("heading",{name:destination,exact:true})).toBeVisible();
      }
    }
  });
}

for (const fallback of [false, true]) {
  test(`Three probes shows its coordinate frame in the menu and showcase (${fallback ? "SVG" : "WebGL"})`, async ({ page }) => {
    if (fallback) await page.addInitScript(() => {
      Object.defineProperty(window, "WebGL2RenderingContext", { value: undefined });
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const labels = page.getByTestId("bloch-scene").locator(fallback ? "foreignObject [role=math]" : ".plotLabel:not([hidden])");
    async function checkLabels() {
      await expect.poll(() => labels.evaluateAll(nodes => nodes.map(n => n.getAttribute("data-label") ?? n.textContent).sort()))
        .toEqual(["x", "y", "|0⟩", "|1⟩"]);
      for (const label of await labels.all()) await expect(label).toBeInViewport();
    }
    await checkLabels();
    await page.getByRole("button", { name: "Watch showcase" }).click();
    await expect(page.getByRole("heading", { name: "Three probes" })).toBeVisible();
    await checkLabels();
  });
}
