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

test("switching boards keeps the diagram, gate draft and math readable", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const lobby=page.locator(".lobby");
  const labels=page.locator(".plotLabel:visible");
  await expect(labels).toHaveCount(7);
  await expect(page.locator(".stateEquation [role=math]")).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>Array.from(document.fonts)
    .some(f=>f.family==="KaTeX_Math" && f.status==="loaded"))).toBeTruthy();
  const green=await lobby.evaluate(el=>getComputedStyle(el).backgroundColor);
  const canvas=await lobby.locator("canvas").elementHandle();
  await button("Switch to charcoal").click();
  await expect(lobby).not.toHaveCSS("background-color",green);
  expect(await canvas!.evaluate(el=>el.isConnected)).toBeTruthy();
  await page.reload();
  await expect(button("Switch to chalkboard")).toBeVisible();
  await button("Play now").click();
  await button("H Hadamard").click();
  await button("Settings").click();
  await button("Chalkboard").click();
  await button("Close dialog").click();
  await expect(page.locator(".game")).toHaveCSS("background-color",green);
  await expect(page.locator(".wireGate [role=math]")).toHaveText("H");
  await expect(labels).toHaveCount(4);
  await expect(button("RUN")).toBeEnabled();
});
