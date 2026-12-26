import { test, expect, type Page } from "@playwright/test";

async function watchLoops(page: Page) {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const loops: number[] = [];
    AudioBufferSourceNode.prototype.start = function(...args) {
      start.apply(this, args);
      if (this.loop && this.buffer) loops.push(this.buffer.duration);
    };
    Object.assign(window, { loops });
  });
  return () => page.evaluate(() => (window as Window & { loops: number[] }).loops);
}

test.use({ launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] } });

test("music starts on opening and survives navigation alongside the separate gate hum", async ({page}) => {
  const loops = await watchLoops(page);
  await page.goto("/");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await expect.poll(loops).toHaveLength(1);
  await button("Settings").click();
  await expect(page.getByLabel("Ambient music")).toHaveValue("100");
  await expect(page.getByLabel("Sound effects")).toHaveValue("100");
  await page.getByLabel("Ambient music").fill("21");
  await page.getByLabel("Sound effects").fill("55");
  await button("Close dialog").click();
  await expect.poll(loops).toHaveLength(1);
  await button("Play now").click();
  await button("H Hadamard").click();
  await button("RUN").click();
  await expect.poll(loops).toHaveLength(2);
  const [score,hum]=await loops();
  expect(score).toBeGreaterThan(30);
  expect(hum).toBeLessThan(5);
  await button("Mute sound").click();
  await page.reload();
  await expect(button("Enable sound")).toBeVisible();
  await button("Settings").click();
  await expect(page.getByLabel("Ambient music")).toHaveValue("21");
  await expect(page.getByLabel("Sound effects")).toHaveValue("55");
  expect(await loops()).toEqual([]);
  await button("Close dialog").click();
  await button("Enable sound").click();
  await expect.poll(loops).toHaveLength(1);
});

test("when autoplay is blocked the first click, tap or key starts the score", async ({ playwright, baseURL }) => {
  const browser = await playwright.chromium.launch({ args: ["--autoplay-policy=document-user-activation-required"] });
  try {
    for (const gesture of ["click", "tap", "key"]) {
      const page = await browser.newPage({ baseURL, hasTouch: true });
      const loops = await watchLoops(page);
      await page.goto("/");
      await expect(page.getByRole("button", { name: "Play now" })).toBeVisible();
      expect(await loops()).toEqual([]);
      if (gesture === "click") await page.mouse.click(5, 5);
      if (gesture === "tap") await page.touchscreen.tap(5, 5);
      if (gesture === "key") await page.keyboard.press("Tab");
      await expect.poll(loops, { message: gesture }).toHaveLength(1);
      expect((await loops())[0]).toBeGreaterThan(30);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

test("zero music stays silent at launch and during play", async ({ page }) => {
  const loops = await watchLoops(page);
  await page.addInitScript(() => {
    localStorage.setItem("qubit-golf-options", JSON.stringify({ music: 0, effects: 100 }));
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Play now" }).click();
  await page.getByRole("button", { name: "H Hadamard" }).click();
  await page.getByRole("button", { name: "RUN", exact: true }).click();
  await expect.poll(loops).toHaveLength(1);
  expect((await loops())[0]).toBeLessThan(5);
  await expect(page.getByRole("button", { name: "Next level" })).toBeVisible({ timeout: 10000 });
  expect(await loops()).toHaveLength(1);
});

test("a clear plays one soft cue and turning off effects silences it independently of music", async ({page}) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const cues: number[] = [];
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (this.buffer && !this.loop) cues.push(this.buffer.duration);
      return start.apply(this, args);
    };
    Object.assign(window, { cues });
  });
  const cues = () => page.evaluate(() => (window as Window & {cues: number[]}).cues);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("Play now").click();
  await button("X Bit flip").click();
  await button("RUN").click();
  await expect(button("Replay")).toBeEnabled({ timeout: 10000 });
  expect(await cues()).toEqual([]);
  await button("Undo").click();
  await button("H Hadamard").click();
  await button("RUN").click();
  await expect(button("Next level")).toBeVisible({ timeout: 10000 });
  await expect.poll(cues).toHaveLength(1);
  await expect(button("Replay")).toBeEnabled();
  await button("Settings").click();
  await page.getByLabel("Sound effects").fill("0");
  await expect(page.getByLabel("Ambient music")).toHaveValue("100");
  await button("Close dialog").click();
  await button("Replay").click();
  await expect(button("Replay")).toBeEnabled({ timeout: 10000 });
  expect(await cues()).toHaveLength(1);
});

test("the old default mix upgrades once and preserves mute and later choices", async ({page}) => {
  await page.goto("/");
  const seed = (music: number, effects: number) => page.evaluate(([music, effects]) => {
    localStorage.setItem("qubit-golf-options", JSON.stringify({ music, effects, sound: false }));
  }, [music, effects]);
  const music = page.getByLabel("Ambient music");
  const effects = page.getByLabel("Sound effects");
  const open = async () => {
    await page.reload();
    await expect(page.getByRole("button", { name: "Enable sound" })).toBeVisible();
    await page.getByRole("button", { name: "Settings" }).click();
  };
  await seed(0, 70);
  await open();
  await expect(music).toHaveValue("0");
  await expect(effects).toHaveValue("70");
  await seed(30, 70);
  await open();
  await expect(music).toHaveValue("100");
  await expect(effects).toHaveValue("100");
  await music.fill("30");
  await effects.fill("70");
  await open();
  await expect(music).toHaveValue("30");
  await expect(effects).toHaveValue("70");
});
