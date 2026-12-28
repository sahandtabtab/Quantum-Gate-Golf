import { chromium, expect } from "@playwright/test";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ offline: true });
  const file = new URL("../../offline/Qubit-Golf.html", import.meta.url).href;
  const errors = [];
  page.on("request", req => {
    if (req.url() !== file && !req.url().startsWith("data:")) errors.push("External request " + req.url());
  });
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  const button = name => page.getByRole("button", { name, exact: true });
  const loops = [], cues = [];
  await page.exposeFunction("recordSound", (loop, duration) => (loop ? loops : cues).push(duration));
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (this.buffer) window.recordSound(this.loop, this.buffer.duration);
      return start.apply(this,args);
    };
  });
  await page.goto(file);
  await expect(page.locator(".resonator canvas, .resonator svg.sceneMount, .resonator .sceneMount svg").first()).toBeVisible();
  await expect(page.locator(".homeCaption [role=math]").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => Array.from(document.fonts)
    .some(font=>font.family==="KaTeX_Math" && font.status==="loaded"))).toBe(true);
  expect(await page.evaluate(() => Array.from(document.fonts)
    .some(font=>font.family.includes("CMU Serif") && font.status==="loaded"))).toBe(true);
  expect(await page.locator(".rank img").evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await button("Play now").click();
  await button("H Hadamard").click();
  await button("RUN").click();
  await expect(button("Next level")).toBeVisible({ timeout: 10000 });
  await expect.poll(()=>loops.length).toBeGreaterThanOrEqual(2);
  await expect.poll(()=>cues.length).toBe(1);
  await button("Main menu").click();
  await button("Start sandbox").click();
  await button("Pulse sandbox").click();
  await button("Extended HUD").click();
  const pulse = page.getByRole("slider", {name:"Scrub pulse"});
  await pulse.fill("0.5");
  const y = page.locator(".pulseViewport .pulseComponents [data-axis='1']");
  await expect(y).toHaveText("y 1.000");
  const larmor = page.getByRole("textbox",{name:"ω₀/(2π)"});
  await expect(larmor).toHaveValue("10 MHz");
  await larmor.fill("60 kHz");
  await larmor.press("Enter");
  await expect(larmor).toHaveValue("60 kHz");
  await button("Lab frame").click();
  await expect(y).toHaveText("y -1.000");
  await button("Pin waveform").click();
  await button("Clear all channels").click();
  await expect(page.locator(".pulseCompare")).toContainText("Gate match 0.00%");
  await button("Undo").click();
  await button("Simple HUD").click();
  const animation = page.getByLabel("Animation duration");
  await animation.fill("240 ms");
  await animation.press("Enter");
  await button("Focus mode").click();
  await button("Export GIF").click();
  await expect(page.getByLabel("GIF resolution")).toHaveValue("2");
  await page.getByLabel("GIF resolution").selectOption("1");
  await expect(page.getByLabel("Include waveforms")).toBeChecked();
  const download = page.waitForEvent("download");
  await button("Download GIF").click();
  const gif = await download;
  expect(gif.suggestedFilename()).toBe("qubit-golf-pulse.gif");
  expect(await gif.failure()).toBeNull();
  await button("Exit focus mode").click();
  await button("Single state").click();
  await button("H Hadamard").click();
  await button("Circuit library").click();
  await button("Create challenge").click();
  const code = await page.getByLabel("Challenge code").inputValue();
  expect(code).toMatch(/^#/);
  expect(code).not.toContain("file:");
  await button("Pass & play").click();
  await expect(page.getByText("Player challenge")).toBeVisible();
  await button("Main menu").click();
  await button("Open Two-qubit lab").click();
  await button("Bell test").click();
  await button("How it works").click();
  await button("Show maximum").click();
  await expect(page.locator(".bellMeter strong")).toHaveText("2.828");
  expect(errors).toEqual([]);
  console.log("Offline fonts, graphics, music, gate hum, level-clear cue, campaign, Pulse sandbox, GIF download, challenges and Bell test passed.");
} finally {
  await browser.close();
}
