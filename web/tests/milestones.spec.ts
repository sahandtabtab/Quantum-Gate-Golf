import { test, expect } from "@playwright/test";
import { PUZZLES } from "../src/quantum";
import { PAIR_PUZZLES } from "../src/pairs";
import { EXPERIMENTS } from "../src/dynamics";
import { milestoneFor, LEVEL_COUNT } from "../src/milestones";

test("every scored challenge can be the final clear, and no replay grants a milestone", () => {
  const levels = [...PUZZLES, ...PAIR_PUZZLES, ...EXPERIMENTS];
  const records = Object.fromEntries(levels.map(l => [l.id, {solved:true}]));
  expect(Object.keys(records)).toHaveLength(LEVEL_COUNT);
  expect(LEVEL_COUNT).toBe(60);
  for (const {id} of levels) {
    expect(milestoneFor(id, records)).toBeUndefined();
    expect(milestoneFor(id, {...records, [id]:{solved:false}})).toBe("complete");
  }
  expect(milestoneFor("minus_x",{plus_x:{solved:true},plus_y:{solved:true}})).toBe("Equatorial state preparation");
  expect(milestoneFor("minus_x",{})).toBeUndefined();
});

for (const [id, tools, title] of [
  ["plus_x", ["H Hadamard"], "Find |+x⟩"],
  ["pair-bell", ["Add H on A","Add A→B"], "Shared fate"],
  ["phase-dark", ["Add πₓ"], "The hidden sign"],
] as const) {
  test("the certificate unlocks once and reopens from the menu after " + title, async ({page}) => {
    const book = (list: {id:string}[]) => Object.fromEntries(list.filter(l=>l.id!==id)
      .map(l=>[l.id,{solved:true,score:1,bestScore:1200,bestGates:1,xpAwarded:100,xpSpent:0}]));
    await page.addInitScript(items => {
      for (const [key,value] of Object.entries(items)) localStorage.setItem(key,JSON.stringify(value));
    }, {
      "qubit-golf-options":{speed:2,sound:false},
      "quantum-gate-golf-progress-v1":book(PUZZLES),
      "qubit-golf-lab":book(EXPERIMENTS),
      "qubit-golf-pairs":book(PAIR_PUZZLES),
    });
    const click = (name:string) => page.getByRole("button",{name,exact:true}).click();
    await page.goto("/");
    await expect(page.locator(".courseHeader")).toContainText("59 / 60");
    await click("Continue");
    for (const tool of tools) await click(tool);
    await click(id==="plus_x" ? "RUN" : "Run");
    const certificate = page.getByRole("heading",{name:"Certified Quantum Engineer!"});
    await expect(certificate).toBeVisible({timeout:10000});
    await expect(page.locator(".completionStats")).toContainText("60 challenges cleared");
    await click("Replay finale");
    await expect(page.locator("h1")).toContainText(title);
    await click(id==="plus_x" ? "Main menu" : "Back to menu");
    await expect(page.locator(".courseHeader")).toContainText("60 / 60");
    await click("Certificate");
    await expect(certificate).toBeVisible();
  });
}
