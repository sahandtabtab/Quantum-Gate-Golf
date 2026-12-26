import { expect, test } from "@playwright/test";
import { CHALLENGE_PREFIX, makeChallenge, readChallenge } from "../src/challenge";
import { SANDBOX_PUZZLE, INITIAL_STATE, evaluatePuzzle, stateFromBloch } from "../src/quantum";

test("challenge fragments round trip arbitrary inputs and rotations with no solution data", () => {
  const states=[INITIAL_STATE,stateFromBloch(.723,4.2),stateFromBloch(Math.PI,1)];
  const cases=states.map(state=>({label:"Input",startLabel:"Input",targetLabel:"Goal",startState:state,targetState:state}));
  const gates=SANDBOX_PUZZLE.allowedGates!;
  for (let n=1;n<=32;n++) {
    const seq=Array.from({length:n},(_,i)=>gates[(i*i+n+3*i)%gates.length]);
    for (const probes of [cases,[cases[n%3]]]) {
      const code=makeChallenge({...SANDBOX_PUZZLE,cases:probes},seq);
      expect(code).toBeTruthy();
      const shot=readChallenge(code!)!;
      expect(shot.solution).toHaveLength(0);
      expect(shot.gateLimit).toBe(n);
      expect(evaluatePuzzle(shot,seq).fidelity).toBeGreaterThan(.99999999);
    }
  }
  for(const malformed of ["1,s,1,0,0,0,0","1,s,0,1,0,0,0,0","1,s,1,0,0,1e999,1,1","33,u,0,0,1,90","2,u,1,0,0,181","1,bad","0,u,0,0,1,2"]) {
    expect(readChallenge(CHALLENGE_PREFIX+malformed)).toBeNull();
  }
  expect(makeChallenge(SANDBOX_PUZZLE,["ROT:1,0,0,70"])).toBeNull();
});

test("pass and play opens the goal with an empty wire and awards no campaign progress", async ({page})=>{
  await page.goto("/");
  const button=(name:string|RegExp)=>page.getByRole("button",{name,exact:typeof name==="string"});
  await button("Start sandbox").click();
  await button(/^H /).click();
  await button("Circuit library").click();
  await button("Create challenge").click();
  const url=await page.getByLabel("Challenge link").inputValue();
  expect(url).toContain("#shot-v1=1,s,");
  await button("Pass & play").click();
  await expect(page.getByRole("heading",{name:"Match the state"})).toBeVisible();
  await expect(button("RUN")).toBeDisabled();
  await expect(button(/Gate hint/)).toHaveCount(0);
  await button(/^H /).click();
  await button("RUN").click();
  await expect(page.getByText("Solved",{exact:true})).toBeVisible({timeout:7000});
  await page.reload();
  await expect(button("RUN")).toBeDisabled();
  await button("Main menu").click();
  await expect(page.locator(".courseHeader")).toContainText("0 / 58 cleared");
  expect(await page.evaluate(()=>location.hash)).toBe("");
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("quantum-gate-golf-progress-v1")!))).toEqual({});
});

test("a three-probe sandbox link sets a full rotation challenge", async ({page})=>{
  await page.goto("/");
  await page.getByRole("button",{name:"Start sandbox"}).click();
  await page.getByRole("button",{name:"Unitary probes"}).click();
  await page.getByRole("button",{name:/^T /}).click();
  await page.getByRole("button",{name:"Circuit library"}).click();
  await page.getByRole("button",{name:"Create challenge"}).click();
  await page.goto(await page.getByLabel("Challenge link").inputValue());
  await expect(page.getByRole("heading",{name:"Match the rotation"})).toBeVisible();
  await expect(page.locator(".details .probe")).toHaveCount(3);
  await page.getByRole("button",{name:/^T /}).click();
  await page.getByRole("button",{name:"RUN",exact:true}).click();
  await expect(page.getByText("Solved",{exact:true})).toBeVisible({timeout:7000});
});
