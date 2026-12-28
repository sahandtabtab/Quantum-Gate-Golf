import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { gifTiming } from "../src/gif";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const press=(page:Page,name:string)=>button(page,name).click();
async function open(page:Page,fallback=false) {
  await page.addInitScript(fallback=>{
    localStorage.setItem("qubit-golf-options",JSON.stringify({speed:2,sound:false,board:"charcoal"}));
    if (fallback) Object.defineProperty(window,"WebGL2RenderingContext",{value:undefined});
  },fallback);
  await page.goto("/");
}

// Decode the downloaded file with Chromium, including the composited final
// frame. This catches corrupt LZW blocks, timing drift and blank exports.
async function save(page:Page) {
  const waiting=page.waitForEvent("download");
  await press(page,"Download GIF");
  const file=await waiting;
  expect(file.suggestedFilename()).toMatch(/^qubit-golf-.*\.gif$/);
  const data=await readFile(await file.path());
  expect(data.toString("ascii",0,6)).toBe("GIF89a");
  const decoded=await page.evaluate(async encoded=>{
    const data=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
    const decoder=new ImageDecoder({data,type:"image/gif"});
    await decoder.tracks.ready;
    const frames=decoder.tracks.selectedTrack!.frameCount;
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d",{willReadFrequently:true})!;
    let delay=0;
    const samples:number[][]=[];
    for (let i=0;i<frames;i++) {
      const {image}=await decoder.decode({frameIndex:i});
      delay+=image.duration!;
      if (i===0 || i===frames-1) {
        canvas.width=image.displayWidth;
        canvas.height=image.displayHeight;
        ctx.drawImage(image,0,0);
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
        const region=[0,0,0];
        for (let j=0;j<pixels.length;j+=4) {
          if (pixels[j+2]>65) {
            region[0]++;
            if (j/4%canvas.width<canvas.width*.28 && j/4/canvas.width>canvas.height*.78) region[1]++;
            region[2]+=j;
          }
        }
        samples.push(region);
      }
      image.close();
    }
    decoder.close();
    return {delay:delay/1000,width:canvas.width,height:canvas.height,frames,samples};
  },data.toString("base64"));
  expect(decoded.samples[0][0]).toBeGreaterThan(1200);
  expect(decoded.samples[0][2]).not.toEqual(decoded.samples[1][2]);
  return {...decoded,loop:data.includes("NETSCAPE2.0")};
}

test("GIF timing keeps total duration at centisecond precision",()=>{
  for(const seconds of [.01,.25,.8,3.75,5,35.15,3600]) {
    const frames=gifTiming(seconds);
    expect(frames.reduce((n,f)=>n+f.delay,0)).toBe(Math.round(seconds*100));
    expect(frames.every(f=>f.delay>=1 && f.delay<=65535)).toBe(true);
    expect(frames.at(-1)?.progress).toBe(1);
  }
});

for (const fallback of [false,true]) {
  test("pulse GIF includes optional waveforms, loop and exact duration in "+(fallback?"SVG":"WebGL"),async({page})=>{
    test.setTimeout(60000);
    await open(page,fallback);
    await press(page,"Start sandbox");
    await press(page,"Pulse sandbox");
    await expect(page.locator(fallback?".pulseViewport .fallbackMount":".pulseViewport canvas")).toBeVisible();
    const duration=page.getByLabel("Animation duration");
    await duration.fill("480 ms");await duration.press("Enter");
    const time=page.getByRole("slider",{name:"Scrub pulse"});
    await time.fill("0.42");
    await press(page,"Export GIF");
    await expect(page.getByLabel("Include waveforms")).not.toBeChecked();
    const resolution=page.getByLabel("GIF resolution");
    await expect(resolution).toHaveValue("2");
    await expect(resolution.locator("option:checked")).toContainText("1280 × 1280 px");
    const plain=await save(page);
    expect(plain).toMatchObject({delay:480,width:1280,height:1280,frames:12,loop:false});
    await page.getByLabel("Loop",{exact:true}).check();
    await page.setViewportSize({width:1280,height:720});
    await press(page,"Focus mode");
    await press(page,"Export GIF");
    await expect(page.getByLabel("Include waveforms")).toBeChecked();
    await expect(resolution.locator("option:checked")).toContainText("2240 × 1260 px");
    const full=await save(page);
    expect(full).toMatchObject({delay:480,width:2240,height:1260,loop:true});
    expect(full.samples[0][1]).toBeGreaterThan(200);
    await expect(button(page,"Exit focus mode")).toBeVisible();
    await expect(page.locator(".pulseTime input")).toHaveValue("0.42");
    await press(page,"Export GIF");
    await page.keyboard.press("Escape");
    await expect(button(page,"Exit focus mode")).toBeVisible();
  });
}

test("a campaign export uses the played gates and leaves review and progress alone",async({page})=>{
  await open(page);
  await press(page,"Play now");
  await press(page,"H Hadamard");
  await expect(button(page,"Export GIF")).toHaveCount(0);
  await press(page,"RUN");
  await expect(button(page,"Next level")).toBeVisible();
  const record=()=>page.evaluate(()=>JSON.stringify(localStorage));
  const before=await record();
  await press(page,"Export GIF");
  await page.getByLabel("GIF resolution").selectOption("1");
  expect(await save(page)).toMatchObject({delay:730,width:640,loop:false});
  expect(await record()).toEqual(before);
  await expect(button(page,"Next level")).toBeVisible();
});

test("a pair export contains both reduced states",async({page})=>{
  await open(page,true);
  await press(page,"Open Two-qubit lab");
  await press(page,"Add H on A");
  await press(page,"Run");
  await expect(page.getByTestId("pair-scene").locator(".fallbackTrail").first()).toBeVisible();
  await press(page,"Export GIF");
  await expect(page.getByLabel("GIF resolution")).toHaveValue("2");
  await page.getByLabel("GIF resolution").selectOption("1.5");
  expect(await save(page)).toMatchObject({width:1440,height:726,loop:false});
});

test("Pulse control exports the played waveform and keeps a new draft intact",async({page})=>{
  test.setTimeout(60000);
  await open(page);
  await press(page,"Open Pulse control");
  await press(page,"Run");
  await expect(button(page,"Replay")).toBeEnabled({timeout:10000});
  const row=page.getByRole("slider",{name:"y drive, slice 2",exact:true});
  await row.press("ArrowUp");
  const value=await row.getAttribute("aria-valuenow");
  await press(page,"Export GIF");
  await page.getByLabel("Include waveforms").check();
  const resolution=page.getByLabel("GIF resolution");
  await expect(resolution.locator("option:checked")).toContainText("1280 × 1640 px");
  await resolution.selectOption("custom");
  const width=page.getByLabel("GIF width in pixels");
  await expect(width).toHaveValue("1280");
  for (const invalid of ["","0","525.5","4000"]) {
    await width.fill(invalid);
    await expect(button(page,"Download GIF")).toBeDisabled();
  }
  await width.fill("800");
  await expect(page.locator(".gifDimensions span")).toHaveText("× 1025 px");
  const result=await save(page);
  expect(result).toMatchObject({width:800,height:1025,loop:false});
  expect(result.samples[0][1]).toBeGreaterThan(100);
  await expect(row).toHaveAttribute("aria-valuenow",value!);
});

test("cancel a Showcase export without changing the paused demonstration",async({page})=>{
  await open(page);
  await expect(button(page,"Export GIF")).toHaveCount(0);
  await press(page,"Watch showcase");
  const timeline=page.getByRole("slider",{name:"Showcase timeline"});
  await timeline.fill("0.45");
  await expect(page.locator(".exhibitStage canvas")).toBeVisible();
  await press(page,"Export GIF");
  await expect(page.getByLabel("GIF resolution")).toHaveValue("2");
  await press(page,"Download GIF");
  await press(page,"Cancel");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(timeline).toHaveValue("0.45");
  await press(page,"Entanglement");
  await expect(button(page,"Export GIF")).toBeInViewport();
});
