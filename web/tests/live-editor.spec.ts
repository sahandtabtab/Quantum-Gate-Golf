import { expect, test, type Page } from "@playwright/test";
import { stepAtTime, timeAtStep, transition } from "../src/useDraftPreview";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("an interrupted edit continues from its physical angle and only retraces the changed suffix", () => {
  const path = transition({gates:["H","X"], step:1.5}, ["H","Z"]);
  expect(path.at(0)).toEqual({gates:["H","X"],step:1.5});
  expect(path.at(path.duration / 3).step).toBeCloseTo(1);
  const mid = path.at(path.duration * 2 / 3);
  expect(mid.gates).toEqual(["H","Z"]);
  expect(mid.step).toBeCloseTo(1.5);
  const next = transition(mid, ["H","Z","T"]);
  expect(next.at(0).step).toBeCloseTo(mid.step);
  expect(next.at(next.duration).step).toBe(3);
  const rewind = transition(mid, []);
  expect(rewind.at(rewind.duration)).toEqual({gates:[],step:0});
  const times = [0,.25,.75,1];
  for (const step of [0,.5,1,1.4,2.5,3]) {
    expect(stepAtTime(times,timeAtStep(times,step))).toBeCloseTo(step);
  }
});

test("live edits reach the target without scoring, and cancel even an explicit run", async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window,"WebGL2RenderingContext",{value:undefined});
    localStorage.setItem("qubit-golf-options",JSON.stringify({sound:false,speed:.5}));
  });
  await page.goto("/");
  await button(page,"Play now").click();
  const wire = page.locator(".wireGate");
  const trail = page.locator(".fallbackTrail");
  const contact = () => page.locator(".fallbackArrow circle").evaluate(node => {
    const goal = document.querySelector(".fallbackMarker")!;
    return Math.hypot(...["cx","cy"].map(attr=>Number(node.getAttribute(attr))-Number(goal.getAttribute(attr))));
  });
  const records = () => page.evaluate(()=>localStorage.getItem("quantum-gate-golf-progress-v1"));
  const before = await records();
  await button(page,"H Hadamard").click();
  await expect(trail).toHaveCount(1);
  await expect.poll(contact).toBeLessThan(.0001);
  await expect(button(page,"Replay")).toBeDisabled();
  expect(await records()).toBe(before);
  await button(page,"RUN").click();
  await expect(button(page,"Pause run")).toBeVisible();
  await button(page,"X Bit flip").dragTo(wire);
  await expect(wire).toHaveText("X");
  await expect(button(page,"RUN")).toBeEnabled();
  await expect(page.locator(".livePreview")).toContainText("50.00%");
  await page.keyboard.press("Control+z");
  await expect.poll(contact).toBeLessThan(.0001);
  await wire.dragTo(page.locator(".palette"));
  await expect(trail).toHaveCount(0);
  await expect(page.locator(".resultCue")).toHaveCount(0);
  expect(await records()).toBe(before);
});

test("fast gate changes and undo update all three probe trails in the sandbox", async ({page}) => {
  await page.addInitScript(()=>Object.defineProperty(window,"WebGL2RenderingContext",{value:undefined}));
  await page.goto("/");
  await button(page,"Start sandbox").click();
  await button(page,"Unitary probes").click();
  for (const key of ["4","1","2","3","Backspace","Backspace","Backspace"]) await page.keyboard.press(key);
  await expect(page.locator(".wireGate")).toHaveText(["H"]);
  await expect(page.locator(".fallbackTrail")).toHaveCount(3);
  await expect(button(page,"Replay")).toBeDisabled();
  await button(page,"Reset").click();
  await expect(page.locator(".fallbackTrail")).toHaveCount(0);
});

test.describe("phone editing", () => {
  test.use({ isMobile:true, hasTouch:true });
  for (const [width,height] of [[320,568],[390,844],[844,390]]) {
    test(`the sphere and toolbox stay in place at ${width}x${height}`, async ({page})=>{
      await page.setViewportSize({width,height});
      await page.addInitScript(()=>localStorage.setItem("qubit-golf-options",'{"sound":false,"speed":2}'));
      await page.goto("/");
      await button(page,"Play now").tap();
      await expect(page.locator(".stage canvas")).toBeVisible();
      await page.evaluate(()=>document.fonts.ready);
      const positions = () => page.evaluate(()=>[".stage",".circuitBoard",".gateGrid",".runActions"].map(sel=>{
        const {x,y,width,height} = document.querySelector(sel)!.getBoundingClientRect();
        return [x,y,width,height].map(Math.round);
      }));
      const start = await positions();
      const stable = async () => {
        expect(await positions()).toEqual(start);
        expect(await page.evaluate(()=>window.scrollY)).toBe(0);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
        for (const [x,y,w,h] of start) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(x+w).toBeLessThanOrEqual(width+1);
          expect(y+h).toBeLessThanOrEqual(height+1);
        }
      };
      await button(page,"X Bit flip").tap();
      await stable();
      await button(page,"RUN").tap();
      await expect(page.locator(".statusPill")).toHaveText("Try again");
      await stable();
      await button(page,"H Hadamard").tap();
      await expect(page.locator(".livePreview")).toContainText("100.00%");
      await stable();
      await button(page,"RUN").tap();
      await expect(button(page,"Next level")).toBeVisible();
      await stable();
    });
  }
});
