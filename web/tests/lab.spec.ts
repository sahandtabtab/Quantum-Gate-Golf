import { expect, test, type Page } from "@playwright/test";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

async function openLab(page: Page, mode: string) {
  await page.addInitScript(() => {
    localStorage.setItem("qubit-golf-options", JSON.stringify({ sound: false, speed: 2 }));
  });
  await page.goto("/");
  await button(page, "Open " + mode).click();
  await expect(page.getByTestId("bloch-scene").locator("canvas")).toBeVisible();
}

test("a spin echo refocuses the edges of the ensemble and survives draft edits and replay", async ({ page }) => {
  await openLab(page, "Spin echo");
  const time = page.getByRole("slider", { name: "Scrub the last run" });
  const spin = page.getByRole("slider", { name: "Initial detuning" });
  await expect(time).toBeDisabled();
  await button(page, "Add πₓ").click();
  const pulses = page.locator(".labWire button");
  await pulses.last().dragTo(pulses.nth(1));
  await expect(button(page, "Next")).toHaveCount(0);
  await button(page, "Run").click();
  await expect(page.getByText("Solved · 100.00%")).toBeVisible({ timeout: 10000 });
  await spin.press("End");
  await expect(spin).toHaveAttribute("aria-valuetext", "1.000π/τ, Fidelity 100.00%");
  await spin.press("ArrowLeft");
  await expect(spin).toHaveAttribute("aria-valuetext", "0.995π/τ, Fidelity 100.00%");
  await spin.press("ArrowRight");
  await button(page, "Previous step").click();
  await expect(time).toHaveAttribute("aria-valuetext", "Time 2.00 of 3.00");
  await expect(spin).toHaveAttribute("aria-valuetext", /Fidelity 0.00%/);
  await page.getByRole("combobox", { name: "Comparison trace" }).selectOption("purity");
  await expect(page.locator(".labComparison b")).toHaveText("50.00%");

  await pulses.nth(1).dragTo(page.locator(".labPalette"));
  await expect(time).toHaveAttribute("aria-valuetext", "Time 2.00 of 2.00");
  await button(page, "Replay").click();
  await expect(time).toHaveAttribute("aria-valuetext", "Time 3.00 of 3.00", { timeout: 10000 });
  await expect(page.getByText("Draft changed")).toBeVisible();
  await button(page, "Undo").click();
  await button(page, "Next").click();
  await expect(page.getByRole("heading", { name: "Drifting field" })).toBeVisible();
  await expect(time).toBeDisabled();
  await button(page, "Back to menu").click();
  await page.reload();
  await button(page, "Open Spin echo").click();
  await expect(page.getByRole("heading", { name: "Drifting field" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Experiment 1, Spin echo, solved/ })).toBeVisible();
});

test("a perfect overlap cannot skip the waits and the lab record resets with the main save", async ({ page }) => {
  await openLab(page, "Spin echo");
  await button(page, "Clear sequence").click();
  await button(page, "Add πₓ").click();
  await button(page, "Run").click();
  await expect(page.getByText("Use exactly 2 free intervals τ.")).toBeVisible({ timeout: 8000 });
  await expect(button(page, "Next")).toHaveCount(0);
  await expect(page.getByText(/^Best /)).toHaveCount(0);
  await button(page, "Preset").click();
  await button(page, "Run").click();
  await expect(page.getByText(/^Best /)).toBeVisible({ timeout: 8000 });
  await button(page, "Back to menu").click();
  await button(page, "Settings").click();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Reset progress").click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("qubit-golf-lab"))).toBeNull();
});

test("the probe scans amplitude, measurement axes and phase without running a sequence", async ({ page }) => {
  await openLab(page, "Ensemble");
  const amplitude = page.getByRole("slider", { name: "Amplitude error" });
  await amplitude.press("End");
  await expect(amplitude).toHaveAttribute("aria-valuetext", "20.0%, Fidelity 0.00%");
  await button(page, "Open systems").click();
  const axis = page.getByRole("slider", { name: "Axis from +z to +x" });
  await expect(axis).toHaveAttribute("aria-valuetext", "0°, P(+) 50.00%");
  await button(page, "Interference").click();
  const phase = page.getByRole("slider", { name: "Reference phase" });
  await expect(phase).toHaveAttribute("aria-valuetext", "0°, Bright 100.00%");
  await phase.press("End");
  await expect(phase).toHaveAttribute("aria-valuetext", "180°, Bright 0.00%");
  await expect(button(page, "Next")).toHaveCount(0);
  await page.getByRole("button", { name: /^Experiment 3,/ }).click();
  await expect(page.getByRole("heading", { name: "Double cover" })).toBeVisible();
  await button(page, "How it works").click();
  await expect(page.getByText(/restore the original spinor/)).toBeVisible();
});

test("the interferometer tracks the played spin, while changing the reference only previews the ports", async ({ page }) => {
  await openLab(page, "Interference");
  const diagram = page.getByRole("figure", { name: "Two-path interferometer" });
  const ports = diagram.locator(".labPort");
  const phase = page.getByRole("slider", { name: "Reference phase" });
  await expect(diagram.getByText(/Design a pulse sequence to control quantum interference/)).toBeVisible();
  await expect(diagram.getByText(/Choose a physical setup/)).toBeVisible();
  await expect(diagram).toContainText("A Reference");
  await expect(diagram).toContainText("B Your pulses");
  const centers = await diagram.locator(".pathLines").evaluate(paths => {
    const box = paths.getBoundingClientRect();
    return Array.from(paths.querySelectorAll(".pathA > .tex, .pathB > .tex"), label => {
      const { x, width } = label.getBoundingClientRect();
      return (x + width / 2 - box.x) / box.width;
    });
  });
  expect(centers).toHaveLength(2);
  for (const x of centers) expect(x).toBeCloseTo(.176, 2);
  await button(page, "Add πₓ").click();
  await expect(ports).toHaveText(["Bright 0.00%", "Dark 100.00%"]);
  await expect(button(page, "Next")).toHaveCount(0);
  await button(page, "Run").click();
  await expect(page.getByText("Solved · 100.00%")).toBeVisible({ timeout: 10000 });
  await expect(ports).toHaveText(["Bright 0.00%", "Dark 100.00%"]);
  await phase.press("End");
  await expect(diagram).toContainText("Reference 180°");
  await expect(ports).toHaveText(["Bright 100.00%", "Dark 0.00%"]);
  await expect(page.locator(".labTraceLabel b").first()).toHaveText("100.00%");
  await button(page, "Reset scan").click();
  await button(page, "Previous step").click();
  await expect(ports).toHaveText(["Bright 50.00%", "Dark 50.00%"]);
  await button(page, "Next step").click();
  await expect(ports).toHaveText(["Bright 0.00%", "Dark 100.00%"]);
  await button(page, "Next").click();
  await expect(diagram).toContainText("Reference 0°");
  await expect(page.locator(".labEndpoints")).toContainText("Scored at +90°");
  await button(page, "Run").click();
  await expect(page.getByText("Try again · 0.00%")).toBeVisible({ timeout: 10000 });
  await expect(ports).toHaveText(["Bright 50.00%", "Dark 50.00%"]);
  await phase.fill("270");
  await expect(ports).toHaveText(["Bright 0.00%", "Dark 100.00%"]);
});

test("a near miss that rounds up to the threshold is still shown as below it", async ({ page }) => {
  await openLab(page, "Pulse control");
  await page.getByRole("slider", { name: "y drive, slice 1" }).press("ArrowDown");
  await button(page, "Fill all").click();
  await page.getByRole("slider", { name: "x drive, slice 1" }).press("ArrowDown");
  await page.getByRole("slider", { name: "x drive, slice 3" }).press("ArrowUp");
  await page.getByRole("slider", { name: "x drive, slice 4" }).press("ArrowUp");
  await button(page, "Run").click();
  await expect(page.getByText("Try again · <99.90%")).toBeVisible({ timeout: 10000 });
  await expect(page.getByText("Best <99.90%")).toBeVisible();
  await expect(page.locator(".labTraceLabel").first()).toContainText("<99.90%");
  await expect(button(page, "Next")).toHaveCount(0);
});

test("a mobile waveform can be painted, undone as one stroke and solved with keyboard adjustments", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLab(page, "Pulse control");
  const samples = page.getByRole("slider", { name: /^y drive,/ });
  await expect(samples).toHaveCount(8);
  await page.locator(".labWave").evaluate((element) => element.scrollIntoView({ block: "center" }));
  const first = (await samples.first().boundingBox())!;
  const last = (await samples.last().boundingBox())!;
  const y = first.y + first.height * .375;
  await page.mouse.move(first.x + 5, y);
  await page.mouse.down();
  await page.mouse.move(last.x + last.width - 5, y, { steps: 3 });
  await page.mouse.up();
  async function amplitudes() {
    return samples.evaluateAll((items) => items.map((item) => Number(item.getAttribute("aria-valuenow"))));
  }
  expect(await amplitudes()).toEqual(Array(8).fill(.25));
  await button(page, "Undo").click();
  expect(await amplitudes()).toEqual(Array(8).fill(.375));
  await samples.first().press("ArrowDown");
  await button(page, "Fill all").click();
  expect(await amplitudes()).toEqual(Array(8).fill(.25));
  await button(page, "Run").click();
  await expect(page.getByText("Solved · 100.00%")).toBeVisible({ timeout: 10000 });
  await expect(button(page, "Next")).toBeInViewport();
  await expect(page.getByTestId("bloch-scene").locator("canvas")).toBeInViewport({ ratio: .95 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
});

test("robust waveform drafts preview the worst spin and require a run to advance", async ({ page }) => {
  await openLab(page, "Pulse control");
  await page.getByRole("button", { name: /^Experiment 4,/ }).click();
  const response = page.getByRole("slider", { name: "Rabi error" });
  await expect(response).toHaveAttribute("aria-valuetext", /Fidelity 97.55%/);
  const field = (axis: string, slice: number) => page.getByRole("slider", { name: axis + " drive, slice " + slice, exact: true });
  await field("x", 2).press("End");
  await field("x", 5).press("Home");
  await field("x", 6).press("Home");
  await field("y", 7).press("End");
  await expect(response).toHaveAttribute("aria-valuetext", /Fidelity 99.82%/);
  await expect(button(page, "Next")).toHaveCount(0);
  await button(page, "Run").click();
  await expect(page.getByText("Solved · 99.82%")).toBeVisible({ timeout: 10000 });
  await button(page, "Next").click();
  await expect(page.getByRole("heading", { name: "Resonance offsets" })).toBeVisible();
  for (const i of [7, 8]) {
    await field("x", i).press("Delete");
    await field("y", i).press("End");
    await field("x", i + 2).press("End");
  }
  await expect(page.getByRole("slider", { name: "Resonance offset" })).toHaveAttribute("aria-valuetext", /Fidelity 99.97%/);
  await button(page, "Run").click();
  await expect(page.getByText("Solved · 99.97%")).toBeVisible({ timeout: 10000 });
});

test("all five interference views share the spin, preview, playback time and result", async ({ page }) => {
  await openLab(page, "Interference");
  const scene = page.getByTestId("bloch-scene").locator("canvas");
  const initial = await scene.boundingBox();
  const time = page.getByRole("slider", { name: "Scrub the last run" });
  const ports = page.locator(".labPort");
  await button(page, "Add πₓ").click();
  await button(page, "Run").click();
  await expect(button(page, "Next")).toBeVisible({ timeout: 10000 });
  await button(page, "Previous step").click();
  await button(page, "Double slit").click();
  const strip = page.locator(".fringeScreen");
  const samples = () => strip.locator("stop").evaluateAll(stops => stops.map(s => Number(s.getAttribute("stop-opacity"))));
  expect((await samples()).every(v => Math.abs(v - .5) < 1e-12)).toBe(true);
  await button(page, "Next step").click();
  expect((await samples())[0]).toBeCloseTo(0);
  expect((await samples())[16]).toBeCloseTo(1);
  const box = (await strip.boundingBox())!;
  await page.mouse.move(box.x + .5 * box.width, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + .625 * box.width, box.y + 10, { steps: 4 });
  await page.mouse.up();
  await expect(ports.first()).toHaveText(/Bright (99|100)\./);
  const phase = page.getByRole("slider", { name: "Reference phase" });
  await phase.fill("270");
  for (const name of ["Stern–Gerlach", "Ramsey", "Circuit", "Interferometer"]) {
    await button(page, name).click();
    await expect(phase).toHaveAttribute("aria-valuetext", "90°, Bright 50.00%");
    await expect(ports).toHaveText(["Bright 50.00%", "Dark 50.00%"]);
    await expect(time).toHaveAttribute("aria-valuetext", "Time 2.00 of 2.00");
    await expect(page.getByText("Solved · 100.00%")).toBeVisible();
    expect(await scene.boundingBox()).toEqual(initial);
  }
  await button(page, "Circuit").click();
  await button(page, "Next").click();
  await expect(button(page, "Circuit")).toHaveAttribute("aria-pressed", "true");
  await expect(phase).toHaveAttribute("aria-valuetext", "0°, Bright 100.00%");
  await expect(time).toBeDisabled();
});

test("compact interference views fit a narrow screen even with the reference shifted", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openLab(page, "Interference");
  await page.getByRole("slider", { name: "Reference phase" }).press("Home");
  await expect(page.locator(".labBrief .interferenceGoal")).toBeVisible();
  const menu = page.getByRole("combobox", { name: "Interference view" });
  for (const key of ["slits", "magnet", "ramsey", "circuit", "paths"]) {
    await button(page, "Next view").click();
    await expect(menu).toHaveValue(key);
    await expect(page.locator(".labPort")).toHaveText(["Bright 0.00%", "Dark 100.00%"]);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.locator(".labSchematic").evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return [...el.querySelectorAll("svg, .labPort")].every(child => {
        const rect = child.getBoundingClientRect();
        return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
      });
    })).toBe(true);
  }
});

test("Interference follows the two-qubit lab and leads into Ensemble", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("qubit-golf-options", JSON.stringify({ speed: 2, sound: false })));
  await page.goto("/");
  const modes = ["Interference", "Ensemble", "Spin echo", "Open systems", "Pulse control"];
  await expect(page.locator(".modeEntry strong")).toHaveText([
    "State transfer", "Unitary design", "Robust gate design", "Two-qubit lab", ...modes,
  ]);
  await button(page, "Open Interference").click();
  await expect(page.locator(".labModes button")).toHaveText(modes);
  await page.getByRole("button", { name: /^Experiment 3,/ }).click();
  await button(page, "Clear sequence").click();
  for (let i = 0; i < 4; i++) await button(page, "Add πₓ").click();
  await button(page, "Run").click();
  await button(page, "Next").click();
  await expect(page.getByRole("heading", { name: "Collective inversion" })).toBeVisible();
});

test("sphere views, joint amplitudes and the readout share one spinor while scrubbing", async ({ page }) => {
  await openLab(page, "Interference");
  const time = page.getByRole("slider", { name: "Scrub the last run" });
  const coefficients = page.locator(".jointValues dd");
  const value = page.locator(".stateCaption b");
  await expect(button(page, "Conditional spin")).toHaveAttribute("aria-pressed", "true");
  const width = await page.locator(".labInterference").evaluate(el => el.clientWidth);
  const intro = (await page.locator("figcaption .interferenceGoal").boundingBox())!;
  expect(intro.width).toBeGreaterThan(width * .9);
  await button(page, "Both qubits").click();
  await expect(page.getByTestId("pair-scene").locator("canvas")).toBeVisible();
  await button(page, "Amplitudes").click();
  await expect(coefficients).toHaveText(["0.71", "0.00", "0.71", "0.00"]);
  await button(page, "Add πₓ").click();
  await expect(value).toHaveText("0.000");
  await button(page, "Run").click();
  await expect(button(page, "Next")).toBeVisible({ timeout: 10000 });
  await expect(coefficients).toHaveText(["0.71", "0.00", "-0.71", "0.00"]);
  await button(page, "Previous step").click();
  await expect(coefficients).toHaveText(["0.71", "0.00", "0.00", "-0.71i"]);
  await expect(value).toHaveText("1.000");
  await button(page, "Path qubit").click();
  await expect(value).toHaveText("0.000");
  await expect(time).toHaveValue("0.5");
  await button(page, "Circuit").click();
  await time.fill("0.25");
  await expect(value).toHaveText("0.707");
  await button(page, "Both qubits").click();
  await button(page, "Amplitudes").click();
  await expect(coefficients).toHaveText(["0.71", "0.00", "0.50", "-0.50i"]);
  await page.getByRole("slider", { name: "Reference phase" }).press("End");
  await expect(coefficients).toHaveText(["0.71", "0.00", "0.50", "-0.50i"]);
  await expect(page.locator(".labPort").first()).toHaveText("Bright 14.64%");
  await button(page, "Conditional spin").click();
  await expect(time).toHaveValue("0.25");
  await expect(button(page, "Circuit")).toHaveAttribute("aria-pressed", "true");
});

test("the contextual guide pauses a run and maps one four-dimensional state to the five setups", async ({ page }) => {
  await openLab(page, "Interference");
  const time = page.getByRole("slider", { name: "Scrub the last run" });
  await button(page, "Add πₓ").click();
  await button(page, "Run").click();
  await button(page, "Open guide").click();
  const book = page.getByRole("dialog", { name: "Interference" });
  const panel = book.getByRole("tabpanel");
  await expect(panel).toContainText("Try the preset");
  const t = await time.inputValue();
  await book.getByRole("tab", { name: "Physical realizations" }).click();
  await expect(panel.locator("h3")).toHaveText(["Interferometer", "Double slit", "Stern–Gerlach", "Ramsey", "Circuit"]);
  await page.keyboard.press("ArrowRight");
  await expect(panel).toContainText("four dimensions");
  await expect(panel).toContainText("V² + C² = 1");
  await expect(panel.locator("h3")).toHaveCount(7);
  await expect(time).toHaveValue(t);
  await page.keyboard.press("Escape");
  await expect(button(page, "Next")).toBeVisible({ timeout: 10000 });
});

test("the phone guide and both reduced states work without WebGL", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => Object.defineProperty(window, "WebGL2RenderingContext", { value: undefined }));
  await page.goto("/");
  await button(page, "Open Interference").click();
  await button(page, "Open guide").click();
  for (const name of ["How to play", "Physical realizations", "Theory"]) {
    await page.getByRole("tab", { name }).click();
    expect(await page.getByRole("tabpanel").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await button(page, "Close dialog").click();
  await button(page, "Both qubits").click();
  await button(page, "Amplitudes").click();
  const scene = page.getByTestId("pair-scene");
  await expect(scene.locator(".fallbackArrow")).toHaveCount(2);
  await expect(scene.locator(".fallbackDetector")).toHaveCount(0);
  await expect(scene.locator("text")).toHaveText(["Path", "Spin"]);
  await button(page, "Run").click();
  await expect(page.getByText("Try again · 50.00%")).toBeVisible({ timeout: 10000 });
  await expect(scene).toBeInViewport({ ratio: .99 });
  await expect(page.locator(".stateCaption b")).toHaveText("1.000");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);
});
