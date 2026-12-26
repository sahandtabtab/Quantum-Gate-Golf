import { expect, test } from "@playwright/test";
import { pythonScript } from "../src/ExportPython";
import { customRotationGateName, gateForName, PUZZLES, SANDBOX_PUZZLE, stateFromBloch } from "../src/quantum";

test("the export preserves the order and phase distinction between a named X and a physical pi pulse", () => {
  const source = pythonScript(SANDBOX_PUZZLE, ["H", "X", "X180", "SDG", "TDG", "X"]);
  expect(source).toContain("EPSILON = 0.0");
  expect(source).toContain(`GATES = [
    ("H", H),
    ("X", X),
    ("X180", pulse([1, 0, 0], np.pi)),
    ("SDG", SDG),
    ("TDG", TDG),
    ("X", X),
]`);
  expect(source).toContain("unitary = gate @ unitary");
  expect(source).toContain("final = U @ initial");
  expect(source).toContain("bloch_rotation(U)");
});

test("robust drafts use the live pulse error and all three probe inputs", () => {
  const puzzle = PUZZLES.find((p) => p.robust && p.kind === "gate-design")!;
  const source = pythonScript(puzzle, ["X90", "YM90"]);
  expect(source).toContain("EPSILON = 0.1");
  expect(source).toContain("half = angle * (1 + EPSILON) / 2");
  expect(source).toContain('("X90", pulse([1, 0, 0], np.pi / 2))');
  expect(source).toContain('("YM90", pulse(');
  const inputs = source.split("INPUTS = np.array([\n")[1].split("\n], dtype=complex)")[0].split("\n");
  expect(inputs).toHaveLength(3);
  expect(inputs[0]).not.toContain("j");
  expect(inputs[1]).toContain("j");
  expect(inputs[2]).toContain("[1, 0]");
});

test("custom axes and signed angles use the same precision as the simulator", () => {
  const name = customRotationGateName([2, 1, 3], -499.372895);
  const { axis, angle } = gateForName(name)!.rotation;
  const source = pythonScript(SANDBOX_PUZZLE, ["T", name]);
  expect(source).toContain(`("R2", pulse([${axis.join(", ")}], ${angle}))`);
  expect(source).not.toContain("ROT:");
});

test("user-supplied labels cannot enter Python source and malformed rotations fail closed", () => {
  const title = 'bad")\nprint("unexpected")';
  const source = pythonScript({
    ...SANDBOX_PUZZLE, title,
    cases: [{ label: title, startLabel: title, targetLabel: title,
      startState: stateFromBloch(.73, -.34), targetState: SANDBOX_PUZZLE.targetState }],
  }, ["H"]);
  expect(source).not.toContain("unexpected");
  expect(() => pythonScript(SANDBOX_PUZZLE, [title])).toThrow();
  expect(() => pythonScript(SANDBOX_PUZZLE, ["ROT:0,0,1,90\nprint(1)"])).toThrow();
  expect(() => pythonScript(SANDBOX_PUZZLE, ["ROT:1,0,0,1e308"])).toThrow();
});

test("the library downloads the unplayed sandbox draft with its current input", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await button("Start sandbox").click();
  await button("Circuit library").click();
  await expect(button("Export Python")).toBeDisabled();
  await button("Close library").click();
  await button("|+y⟩").click();
  await page.getByRole("spinbutton", { name: /angle/ }).fill("-180");
  await button("Add rotation").click();
  await button("Circuit library").click();
  await page.getByLabel("Circuit name").fill("not included in the program");
  const ready = page.waitForEvent("download");
  await button("Export Python").click();
  const file = await ready;
  expect(file.suggestedFilename()).toBe("qubit_golf.py");
  let text = "";
  for await (const chunk of await file.createReadStream()) text += chunk.toString();
  const input = stateFromBloch(Math.PI / 2, Math.PI / 2);
  expect(text).toBe(pythonScript({
    ...SANDBOX_PUZZLE,
    cases: [{ label: "", startLabel: "", targetLabel: "", startState: input, targetState: input }],
  }, [customRotationGateName([1, 0, 0], -180)]));
  await expect(page.getByLabel("Circuit name")).toHaveValue("not included in the program");
});
