import { test, expect } from "@playwright/test";

test("music survives navigation and a gate has a separate, shorter humming loop", async ({page}) => {
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start;
    const loops:number[]=[];
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.loop && this.buffer) loops.push(this.buffer.duration);
      return start.apply(this,args);
    };
    Object.assign(window,{loops});
  });
  const loops=()=>page.evaluate(()=> (window as Window & {loops:number[]}).loops);
  await page.goto("/");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  expect(await loops()).toEqual([]);
  await button("Settings").click();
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
});
