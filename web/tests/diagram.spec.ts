import { expect, test } from "@playwright/test";
import { examples, polar, HOME, camera } from "../src/coordinates";
import { stateFromBloch, blochVector } from "../src/quantum";

test("each title illustration corresponds to its ket and unit-radius projection", () => {
  for(const [degrees,azimuth] of examples) {
    const theta=degrees*Math.PI/180, phi=azimuth*Math.PI/180;
    const point=polar(theta,phi);
    const state=blochVector(stateFromBloch(theta,phi));
    point.forEach((v,i)=>expect(v).toBeCloseTo(state[i],12));
    for(const lens of [camera(HOME),camera({yaw:-.52,tilt:-.31}),camera({yaw:1.23,tilt:.08})]) {
      const {x,y}=lens.project(point,1);
      const depth=lens.depth(point);
      expect(Math.hypot(x,y,depth)).toBeCloseTo(1,12);
      if(depth>.001) {
        const picked=lens.surface(x,y)!;
        picked.forEach((v,i)=>expect(v).toBeCloseTo(point[i],10));
      }
    }
  }
});

test("switching themes keeps the diagram, gate draft and math readable", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const lobby=page.locator(".lobby");
  const labels=page.locator(".plotLabel:visible");
  await button("Open State-to-state transfer levels").click();
  await expect(labels).toHaveCount(7);
  await expect(page.locator(".stateEquation [role=math]")).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>Array.from(document.fonts)
    .some(f=>f.family==="KaTeX_Math" && f.status==="loaded"))).toBeTruthy();
  await expect(page.locator("html")).toHaveAttribute("data-board","light");
  await expect(button("Back to modes")).toHaveCSS("font-family",/CMU Serif/);
  expect(await page.evaluate(()=>Array.from(document.fonts)
    .some(f=>f.family.includes("CMU Serif") && f.status==="loaded"))).toBeTruthy();
  const light=await lobby.evaluate(el=>getComputedStyle(el).backgroundColor);
  const canvas=await lobby.locator("canvas").elementHandle();
  await button("Switch to dark mode").click();
  await expect(lobby).not.toHaveCSS("background-color",light);
  const dark=await lobby.evaluate(el=>getComputedStyle(el).backgroundColor);
  expect(await canvas!.evaluate(el=>el.isConnected)).toBeTruthy();
  await page.reload();
  await expect(button("Switch to light mode")).toHaveText("Dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme","dark");
  await button("Play now").click();
  await button("H Hadamard").click();
  const scene=await page.locator(".stage canvas").elementHandle();
  await button("Switch to light mode").click();
  await expect(page.locator(".game")).toHaveCSS("background-color",light);
  await button("Settings").click();
  await expect(button("Light")).toHaveAttribute("aria-pressed","true");
  await button("Dark").click();
  await button("Close dialog").click();
  await expect(button("Switch to light mode")).toHaveText("Dark");
  await expect(page.locator(".game")).toHaveCSS("background-color",dark);
  expect(await scene!.evaluate(el=>el.isConnected)).toBeTruthy();
  await expect(page.locator(".wireGate [role=math]")).toHaveText("H");
  await expect(labels).toHaveCount(4);
  await expect(button("RUN")).toBeEnabled();
});

test("retired chalkboard preferences fall back to Light without resetting other options", async ({page})=>{
  const options={board:"green", detail:true, speed:2, sound:false};
  await page.addInitScript(value=>localStorage.setItem("qubit-golf-options",JSON.stringify(value)),options);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-board","light");
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("qubit-golf-options")!)))
    .toEqual({...options,board:"light",extended:false,music:100,effects:100,audioVersion:2});
});

for (const viewport of [{width:1852,height:880},{width:390,height:844}]) {
  test(`a three-pulse run and replay keep the Bloch diagram steady at ${viewport.width}px`, async ({page})=>{
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.getByRole("button",{name:/Open Robust gate/}).click();
    await page.getByRole("button",{name:/Start Robust gate design Level 1/}).click();
    // Same sequence as the reported recording, including the negative last axis.
    for (const key of ["1","2","3"]) await page.keyboard.press(key);
    await expect(page.locator(".wireGate")).toHaveCount(3);
    const canvas=page.locator(".stage canvas");
    await expect(canvas).toBeVisible();
    await page.evaluate(()=>document.fonts.ready);
    const sizes=await canvas.evaluateHandle(node=>{
      const frames=new Set<string>();
      let next=0;
      const record=()=>{
        const rect=node.getBoundingClientRect();
        // Read page coordinates because tapping RUN may scroll the phone viewport.
        frames.add([rect.width,rect.height,rect.top+window.scrollY].join(" / "));
        next=requestAnimationFrame(record);
      };
      record();
      return {frames,stop:()=>cancelAnimationFrame(next)};
    });
    const replay=page.getByRole("button",{name:"Replay",exact:true});
    await page.getByRole("button",{name:"RUN",exact:true}).click();
    await expect(replay).toBeEnabled({timeout:12000});
    await replay.click();
    await expect(replay).toBeEnabled({timeout:12000});
    await page.getByRole("slider",{name:"Scrub last run"}).fill("1.25");
    await expect(page.locator(".details")).toContainText("During gate 2");
    const seen=await sizes.evaluate(({frames,stop})=>{
      stop();
      return [...frames];
    });
    expect(seen).toHaveLength(1);
  });
}

test("a pinned H H run keeps the controls still in the editor and presentation", async ({page})=>{
  await page.setViewportSize({width:1846,height:894});
  await page.addInitScript(()=>{
    localStorage.setItem("qubit-golf-options",JSON.stringify({sound:false,speed:2}));
    localStorage.setItem("quantum-gate-golf-progress-v1",JSON.stringify({
      plus_x:{solved:true,bestGates:1,bestScore:1200,xpAwarded:115,xpSpent:0},
    }));
  });
  await page.goto("/");
  const button=(name:string|RegExp)=>page.getByRole("button",{name,exact:true});
  await button("Open State-to-state transfer levels").click();
  await button(/Start State-to-state transfer Level 2:/).click();

  // Reproduce the recordings with a pinned path to the south pole and
  // a two-Hadamard shot whose peak occurs before the final state.
  const run=button("RUN"), replay=button("Replay");
  await button("X Bit flip").click();
  await run.click();
  await expect(replay).toBeEnabled({timeout:10000});
  await button("Pin path").click();
  await button("Undo").click();
  await button("H Hadamard").click();
  await button("H Hadamard").click();
  await run.click();
  await expect(replay).toBeEnabled({timeout:10000});
  await expect(button("Compare paths")).toBeVisible();
  const peak=button("Show peak fidelity");
  await expect(peak).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);

  for(const width of [1846,390,1876]) {
    const presenting=width===1876;
    await page.setViewportSize({width,height:width===390 ? 844 : 894});
    if(presenting) {
      await button("Presentation mode").click();
      await expect(button("Exit presentation")).toBeVisible();
    }
    const positions=await page.evaluateHandle(()=>{
      const first=new Map<string,string>();
      const moved=new Map<string,string>();
      let frame=0, playing=false;
      function sample() {
        playing ||= !!document.querySelector("button.reviewLabel");
        for(const selector of [".stage",".stageFooter",".comparePaths",".review",".reviewLabel",
          ".reviewValue",".timeline",".timeline + button",".circuitPanel",".runActions",
          ".hintBox",".metrics > div:nth-child(2)",".amplitudes",".probability"]) {
          const box=document.querySelector(selector)?.getBoundingClientRect();
          if(!box?.width) continue;
          const rect=[box.x,box.y,box.width,box.height].join(", ");
          if(!first.has(selector)) first.set(selector,rect);
          if(first.get(selector)!==rect) moved.set(selector,first.get(selector)+" → "+rect);
        }
        frame=requestAnimationFrame(sample);
      }
      sample();
      return ()=>{
        cancelAnimationFrame(frame);
        return {playing,moved:Object.fromEntries(moved)};
      };
    });
    // The phone's run button can be below the fold. Use the keyboard
    // shortcut to isolate page layout from intentional scrolling.
    if(width===390) await page.keyboard.press("r");
    else await (presenting ? replay : run).click();
    await expect(replay).toBeEnabled({timeout:10000});
    await expect(peak).toBeVisible();
    // Include the final frame after the peak action replaces its empty slot.
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    expect(await positions.evaluate(stop=>stop()),`at ${width}px`).toEqual({playing:true,moved:{}});
    await positions.dispose();
  }
});
