import { expect, test, type Page } from "@playwright/test";
import { hintContinuation } from "../src/hints";
import { PUZZLES, evaluatePuzzle, isPuzzleSolved } from "../src/quantum";

const progressKey = "quantum-gate-golf-progress-v1";

test("successive hints give a playable route through every campaign level", () => {
  for (const puzzle of PUZZLES) {
    const epsilon = puzzle.robust ? 0.1 : 0;
    const draft: string[] = [];
    while (draft.length < puzzle.gateLimit) {
      const suffix = hintContinuation(puzzle, draft, epsilon);
      if (!suffix?.length) break;
      expect(puzzle.allowedGates, puzzle.id).toContain(suffix[0]);
      draft.push(suffix[0]);
    }
    const { fidelity } = evaluatePuzzle(puzzle, draft, epsilon);
    expect(isPuzzleSolved(puzzle, fidelity, draft.length), puzzle.id).toBe(true);
    expect(hintContinuation(puzzle, draft, epsilon), puzzle.id).toEqual([]);
  }
});

test("every Design Z draft gets a shortest valid continuation or no offer", () => {
  const puzzle = PUZZLES.find(p => p.id === "design_z_no_z")!;
  function check(draft: string[]): number | null {
    const { fidelity } = evaluatePuzzle(puzzle, draft);
    let minimum = isPuzzleSolved(puzzle, fidelity, draft.length) ? 0 : null;
    if (draft.length < puzzle.gateLimit) {
      for (const gate of puzzle.allowedGates!) {
        const remaining = check([...draft, gate]);
        if (remaining !== null) minimum = Math.min(minimum ?? Infinity, remaining + 1);
      }
    }
    const suffix = hintContinuation(puzzle, draft, 0);
    expect(suffix?.length ?? null, draft.join(" ")).toBe(minimum);
    if (suffix) {
      const gates = [...draft, ...suffix];
      expect(isPuzzleSolved(puzzle, evaluatePuzzle(puzzle, gates).fidelity, gates.length), gates.join(" ")).toBe(true);
    }
    return minimum;
  }
  check([]);
});

test("alternate state and pulse routes use the live error and exact composite length", () => {
  const level = (id: string) => PUZZLES.find(puzzle => puzzle.id === id)!;
  expect(hintContinuation(level("make_t_without_t"), ["H", "TDG"], 0)).toEqual(["S"]);
  expect(hintContinuation(level("robust_bit_flip"), ["X90"], 0.1)).toEqual(["Y180", "X90"]);
  expect(hintContinuation(level("robust_bit_flip"), ["X180"], 0.1)).toBeNull();
  const tipping = level("robust_tipping_pulse");
  const draft = ["Y45", "Y90", "Y90"];
  expect(hintContinuation(tipping, draft, 0.1)).toEqual(["Y180"]);
  expect(hintContinuation(tipping, draft, 0.05)).toBeNull();
  expect(hintContinuation(level("robust_x_gate"), ["Y90", "X90", "YM90", "X90", "Y90"], 0.1)).toEqual(["X90"]);
});

async function openDesignZ(page: Page) {
  await page.addInitScript(key => {
    localStorage.setItem("qubit-golf-options", JSON.stringify({ sound: false, speed: 2 }));
    if (!localStorage.getItem(key)) {
      const clear = (bestGates: number, xpAwarded: number) =>
        ({ solved: true, bestGates, bestScore: 1200, xpAwarded, xpSpent: 0 });
      localStorage.setItem(key, JSON.stringify({
        plus_x: clear(1, 115), plus_y: clear(2, 150), design_x_no_x: clear(3, 185),
      }));
    }
  }, progressKey);
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
  await button("Open Unitary design levels").click();
  await button(/Start Unitary design Level 2: Design Z gate/).click();
  const balance = page.locator(".wallet small");
  await expect(balance).toContainText("450 XP");
  return { button, balance, hint: button(/Gate hint/), wire: page.locator(".wireGate") };
}

test("Design Z finishes S T with T and charges once through undo, redo and the first clear", async ({ page }) => {
  const { button, balance, hint, wire } = await openDesignZ(page);
  await button("S Quarter phase").click();
  await button("T Eighth phase").click();
  await hint.click();
  await expect(balance).toContainText("230 XP");
  await expect(wire).toHaveText(["S", "T", "T"]);
  await expect(hint).toBeDisabled();
  await expect(button("Replay")).toBeDisabled();
  await expect(page.getByText("Solved", { exact: true })).toHaveCount(0);
  await button("Undo").click();
  await expect(wire).toHaveText(["S", "T"]);
  await button("Redo").click();
  await expect(balance).toContainText("230 XP");
  await button("RUN").click();
  await expect(button("Next level")).toBeVisible({ timeout: 9000 });
  await expect(balance).toContainText("415 XP");
  await page.reload();
  await expect(page.getByLabel("Player progress")).toContainText("415 XP");
  const record = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).design_z_no_z, progressKey);
  expect(record).toMatchObject({ solved: true, bestGates: 3, xpAwarded: 185, xpSpent: 220 });
});

test.describe("phone hints", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

  test("declines cost nothing and editing enables consecutive purchases on the new draft", async ({ page }) => {
    const { button, balance, hint, wire } = await openDesignZ(page);
    const notice = page.locator(".wallet").getByRole("status");
    const saved = () => page.evaluate(key => localStorage.getItem(key), progressKey);
    const initial = await saved();
    await button("H Hadamard").tap();
    await button("T Eighth phase").tap();
    await hint.tap();
    await expect(wire).toHaveText(["H", "T"]);
    await expect(notice).toHaveText("Edit a gate first. No XP spent.");
    await expect(hint).toBeDisabled();
    await expect(balance).toContainText("450 XP");
    expect(await saved()).toBe(initial);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

    await button("Reset").tap();
    await expect(notice).toBeEmpty();
    await button("S Quarter phase").tap();
    await button("S Quarter phase").tap();
    await hint.tap();
    await expect(wire).toHaveText(["S", "S"]);
    await expect(notice).toHaveText("Try RUN. No XP spent.");
    await expect(page.getByText("Solved", { exact: true })).toHaveCount(0);
    expect(await saved()).toBe(initial);

    await button("Undo").tap();
    await expect(notice).toBeEmpty();
    await wire.first().dragTo(page.locator(".palette"));
    await button("T Eighth phase").tap();
    await hint.tap();
    await expect(balance).toContainText("230 XP");
    await hint.tap();
    await expect(balance).toContainText("10 XP");
    await button("RUN").tap();
    await expect(button("Next level")).toBeVisible({ timeout: 9000 });
  });
});
