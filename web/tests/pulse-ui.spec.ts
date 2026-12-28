import { test, expect, type Page } from "@playwright/test";
import type { Wave } from "../src/pulseDraft";

const button = (page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const press = (page:Page,name:string)=>button(page,name).click();
const time = (page:Page)=>page.getByRole("slider",{name:"Scrub pulse",exact:true});
const track = (page:Page,k:string)=>page.getByRole("slider",{name:"Draw "+k+" field"});
const current = (page:Page):Promise<Wave>=>page.evaluate(()=>JSON.parse(localStorage.getItem("qubit-golf-pulse-drafts-v1")!).draft);
const enter = async(page:Page,name:string,value:string)=>{
  const box = page.getByRole("spinbutton",{name,exact:true});
  await box.fill(value);
  await box.press("Enter");
};
async function open(page:Page, fallback=false) {
  await page.addInitScript(fallback=>{
    if (fallback) Object.defineProperty(window,"WebGL2RenderingContext",{value:undefined});
    localStorage.setItem("qubit-golf-options",JSON.stringify({speed:2,sound:false}));
  },fallback);
  await page.goto("/");
  await press(page,"Start sandbox");
  await press(page,"Pulse sandbox");
  await expect(track(page,"x")).toBeVisible();
  await expect(page.locator(".pulseViewport").locator(fallback?"svg[role=img]":"canvas")).toBeVisible();
}

test("fast reverse stroke, cancellation, undo, redo and separate saved pulse drafts",async({page})=>{
  await open(page);
  await enter(page,"Samples","1024");
  const box=(await track(page,"y").boundingBox())!;
  const before=await current(page);
  expect(before.fields).toHaveLength(1024);
  await page.mouse.move(box.x+.95*box.width,box.y+box.height*.1);
  await page.mouse.down();
  await page.mouse.move(box.x+.05*box.width,box.y+box.height*.4);
  await page.mouse.up();
  await expect(button(page,"Undo")).toBeEnabled();
  const after=await current(page);
  expect(after.fields.slice(60,960).every(v=>v[1]>1)).toBe(true);
  await press(page,"Undo");
  expect(await current(page)).toEqual(before);
  await press(page,"Redo");
  expect(await current(page)).toEqual(after);
  await page.mouse.move(box.x+.5*box.width,box.y+box.height*.7);
  await page.mouse.down();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await current(page)).toEqual(after);
  await page.getByText(/Saved waveforms ·/).click();
  await page.getByLabel("Waveform name").fill("First");
  await press(page,"Save");
  await press(page,"Duplicate");
  await press(page,"Clear all channels");
  await press(page,"Load First copy");
  await press(page,"Pair sandbox");
  await press(page,"Add H on A");
  await press(page,"Pulse sandbox");
  expect(await current(page)).toEqual(after);
  await page.reload();
  await press(page,"Start sandbox");
  await press(page,"Pulse sandbox");
  await expect(page.getByRole("spinbutton",{name:"Samples"})).toHaveValue("1024");
  expect(await current(page)).toEqual(after);
});

test("moving and paused frame switches, exact reverse seek, independent replay and a pinned circuit comparison",async({page})=>{
  await open(page);
  await press(page,"Unitary probes exploration");
  const canvas=await page.locator(".pulseViewport canvas").elementHandle();
  await press(page,"Pin waveform");
  await expect(page.locator(".pulseCompare")).toContainText("Gate match 100.00%");
  await press(page,"Play");
  await press(page,"Lab frame");
  await expect(button(page,"Pause")).toBeVisible();
  await press(page,"Pause");
  const t=await time(page).inputValue();
  await press(page,"Rotating frame");
  expect(await time(page).inputValue()).toBe(t);
  expect(await canvas!.evaluate(el=>el.isConnected)).toBe(true);
  await time(page).fill("0.8");
  await time(page).fill("0.2");
  await page.locator(".pulseProbes button").nth(2).click();
  await expect(page.locator(".pulseProbes button").nth(2)).toHaveAttribute("aria-pressed","true");
  await press(page,"Resume");
  await expect(time(page)).toHaveValue("1",{timeout:10000});
  await press(page,"Clear all channels");
  await expect(page.locator(".pulseCompare")).toContainText("Gate match 0.00%");
  await press(page,"Replay");
  await expect(page.locator(".pulseCompare")).toContainText("Gate match 100.00%");
  await press(page,"Back to draft");
  await expect(page.locator(".pulseCompare")).toContainText("Gate match 0.00%");
  expect((await current(page)).fields.every(v=>v[0]===0)).toBe(true);
});

test("mobile touch input, full member restoration and SVG fallback",async({browser})=>{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  await open(page,true);
  await press(page,"Ensemble");
  await enter(page,"Member count","401");
  await page.getByLabel("Ensemble errors").selectOption("both");
  await page.getByLabel("Inspect member").check();
  await enter(page,"Member number","54");
  await page.evaluate(()=>window.scrollTo(0,0));
  const rect=(await track(page,"z").boundingBox())!;
  const session=await page.context().newCDPSession(page);
  const touch=(type:"touchStart"|"touchMove"|"touchEnd",f:number)=>session.send("Input.dispatchTouchEvent",{
    type,touchPoints:type==="touchEnd"?[]:[{x:rect.x+rect.width*f,y:rect.y+.19*rect.height}],
  });
  await touch("touchStart",.02);
  await touch("touchMove",.95);
  await expect(page.locator(".pulseLegend")).toContainText(/Mean · 2[56]/);
  await expect(page.locator(".pulseViewport")).toBeInViewport({ratio:.98});
  await touch("touchEnd",0);
  await expect(page.locator(".pulseLegend")).toContainText("Mean · 401");
  await expect(page.locator(".pulseLegend")).toContainText("#54");
  expect((await current(page)).fields[105][2]).toBeGreaterThan(0);
  await expect(page.locator(".pulseViewport .fallbackArrow")).toHaveCount(2);
  await press(page,"Lab frame");
  await press(page,"Extended HUD");
  await page.getByLabel("Response sweep").selectOption("map");
  await expect(page.locator(".pulseMap rect")).toHaveCount(33*21);
  for (const width of [320,360,390,768]) {
    await page.setViewportSize({width,height:720});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.close();
});

test("Pulse control transfer retains the edited mission, stored result and separate replay",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("qubit-golf-options",JSON.stringify({speed:2,sound:false})));
  await page.goto("/");
  await press(page,"Open Pulse control");
  await page.getByRole("button",{name:/^Experiment 4,/}).click();
  await press(page,"Run");
  await expect(button(page,"Replay")).toBeEnabled({timeout:10000});
  const sample=()=>page.getByRole("slider",{name:"x drive, slice 3",exact:true});
  await sample().press("ArrowUp");
  const records=()=>page.evaluate(()=>localStorage.getItem("qubit-golf-lab"));
  const before=await records();
  await press(page,"Explore in Sandbox");
  await expect(track(page,"x")).toBeVisible();
  const p=await current(page);
  expect(p.fields[2][0]).toBeCloseTo(-Math.PI/8);
  expect(p.ensemble.count).toBe(401);
  expect(p.ensemble.kind).toBe("rabi");
  await press(page,"Clear all channels");
  await press(page,"Back to Pulse control");
  await expect(sample()).toHaveAttribute("aria-valuenow","0.125");
  expect(await records()).toEqual(before);
  await expect(button(page,"Replay")).toBeEnabled();
  await press(page,"Replay");
  await expect(button(page,"Pause")).toBeVisible();
  await expect(sample()).toHaveAttribute("aria-valuenow","0.125");
});

test("pulse exhibit uses the shared carousel with no launch action and four persistent palettes",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await press(page,"Settings");
  await expect(page.getByRole("group",{name:"Theme"}).locator("button")).toHaveText(["Light","Dark","Minimal Light","Minimal Dark"]);
  await press(page,"Minimal Light");
  await press(page,"Close dialog");
  await press(page,"Switch to dark mode");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-board","minimalDark");
  await press(page,"Next preview");
  await press(page,"Next preview");
  await expect(page.locator(".pulseDemo")).toContainText("Pulse sandbox");
  await press(page,"Watch showcase");
  await expect(page.getByRole("heading",{name:"Sketch a waveform. See the evolution"})).toBeVisible();
  await expect(page.getByRole("button",{name:/Try in/})).toHaveCount(0);
  const slider=page.getByRole("slider",{name:"Showcase timeline"});
  await slider.fill("0.33");
  await expect(page.locator(".pulseDemo")).toContainText("Rotating frame");
  await slider.fill("0.8");
  await expect(page.locator(".pulseDemo")).toContainText("Lab frame");
  await expect(page.locator(".exhibitCopy p")).toHaveText("In the lab frame, the same inversion winds many times around +z.");
  for (const width of [320, 390, 960, 1280]) {
    await page.setViewportSize({width,height:740});
    expect((await slider.boundingBox())!.width).toBeGreaterThan(80);
    await expect(page.getByRole("navigation",{name:"Demonstrations"})).toBeInViewport({ratio:0.99});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
  await press(page,"Next demonstration");
  await expect(page.getByRole("heading",{name:"Spin echo"})).toBeVisible();
  await expect(button(page,"Try in lab")).toBeVisible();
});

test("normalization, individual multipliers, channel switches and numeric sample transforms",async({page})=>{
  await open(page,true);
  const original=await current(page);
  expect(original.normalized).toBe(true);
  for (const k of "xyz") {
    const multiplier = page.getByRole("spinbutton",{name:"Ω_"+k+"/(2π) (Hz)"});
    await expect(multiplier).toBeInViewport();
    await expect(multiplier).toHaveValue("10000");
  }
  await enter(page,"Ω_x/(2π) (Hz)","5000");
  expect((await current(page)).fields[127][0]).toBeCloseTo(original.fields[127][0]/2,10);
  await page.getByText("Channels",{exact:true}).click();
  await page.getByLabel("Show x channel").uncheck();
  expect((await current(page)).enabled[0]).toBeTruthy();
  await page.getByLabel("Drive x channel").uncheck();
  await page.getByLabel("Show x channel").check();
  expect((await current(page)).enabled[0]).toBeFalsy();
  await page.getByLabel("Field units").selectOption("direct");
  expect((await current(page)).fields[127][0]).toBeCloseTo(10000*Math.PI,10);
  await page.getByLabel("Drive x channel").check();
  await page.getByText("Sample editor and transforms").click();
  await enter(page,"Sample number","11");
  await enter(page,"y sample value","-0.13");
  expect((await current(page)).fields[10][1]).toBeCloseTo(-.13);
  await press(page,"Reverse");
  expect((await current(page)).fields[245][1]).toBeCloseTo(-.13);
  await press(page,"Invert");
  await press(page,"Smooth");
  expect((await current(page)).fields[245][1]).toBeCloseTo(.065);
  await press(page,"Pick on sphere");
  await page.locator(".pulseViewport svg[role=img]").click();
  expect((await current(page)).theta).toBeGreaterThan(20);
});

test("frequency edits, microsecond clock and undoable default pulse",async({page})=>{
  await open(page);
  const initial=await current(page);
  const larmor="ω₀/(2π) (Hz)";
  await expect(page.getByRole("spinbutton",{name:larmor})).toHaveValue("10000000");
  await time(page).fill("0.5");
  await expect(page.locator(".pulseTransport output")).toContainText("25 µs");
  await press(page,"Lab frame");
  await expect(page.locator(".pulseCompare")).toContainText("nearby turns");
  await enter(page,larmor,"10000001");
  expect((await current(page)).hz).toBe(10000001);
  await expect(page.getByRole("spinbutton",{name:larmor})).toHaveValue("10000001");
  await enter(page,"Ω_y/(2π) (Hz)","2000");
  await enter(page,"Ω_z/(2π) (Hz)","3000");
  const changed=await current(page);
  expect(changed.fields).toEqual(initial.fields);
  expect(changed.factors).toEqual([10000,2000,3000].map(hz=>hz*2*Math.PI));
  await press(page,"Default pulse");
  expect(await current(page)).toEqual(initial);
  await press(page,"Undo");
  expect(await current(page)).toEqual(changed);
});

test("one rectangular pen stroke, two frames, same playhead and responsive layout",async({page})=>{
  await open(page);
  await press(page,"Rectangle");
  const row=track(page,"y");
  const rect=(await row.boundingBox())!;
  const pen=await page.context().newCDPSession(page);
  for (const [type,x,y] of [["mousePressed",.15,.3],["mouseMoved",.6,.25],["mouseReleased",.6,.25]] as const) {
    await pen.send("Input.dispatchMouseEvent",{type,button:"left",buttons:type==="mouseReleased"?0:1,
      pointerType:"pen",x:rect.x+rect.width*x,y:rect.y+rect.height*y});
  }
  const p=await current(page);
  expect(p.fields[35][1]).toBe(0);
  expect(p.fields[40][1]).toBeGreaterThan(0);
  expect(p.fields[40][1]).toEqual(p.fields[150][1]);
  await time(page).fill("0.25");
  await enter(page,"ω₀/(2π) (Hz)","0");
  await press(page,"Extended HUD");
  const magnet=page.locator(".pulseViewport .pulseComponents");
  const value=await magnet.innerText();
  await press(page,"Lab frame");
  expect(await magnet.innerText()).toBe(value);
  await expect(time(page)).toHaveValue("0.25");
  for (const width of [320,390,768,861,960,1120,1201,1366]) {
    await page.setViewportSize({width,height:760});
    const overlap=await page.locator(".pulseLab .labHeader").evaluate(el=>{
      const [a,b,c] = [...el.children].map(x=>x.getBoundingClientRect());
      return b.top<a.bottom-2 && (a.right>b.left || b.right>c.left);
    });
    expect(overlap,"header overlaps at "+width).toBeFalsy();
  }
});
