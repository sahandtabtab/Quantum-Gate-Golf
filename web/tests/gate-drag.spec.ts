import { expect, test, type Locator, type Page } from "@playwright/test";

async function start(page: Page, keys: string) {
  await page.addInitScript(() => localStorage.setItem("qubit-golf-options", '{"sound":false,"speed":2}'));
  await page.goto("/");
  await page.getByRole("button", { name: "Start sandbox" }).click();
  for (const key of keys) await page.keyboard.press(key);
  const wire = page.getByLabel("Current gate sequence");
  await page.evaluate(() => document.fonts.ready);
  await wire.scrollIntoViewIfNeeded();
  return wire.getByRole("button");
}

async function center(button: Locator) {
  const box = (await button.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function carry(page: Page, button: Locator, to: {x:number; y:number}) {
  const point = await center(button);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, {steps: 8});
}

test("toolbox copies insert between gates, replace at the center and return to the toolbox", async ({page}) => {
  const gates = await start(page, "");
  const wire = page.getByLabel("Current gate sequence");
  const tool = (gate:string) => page.locator(".gateGrid ." + gate);
  const undo = page.getByRole("button", {name:"Undo"});
  await expect(wire).toHaveText("Drag gates here");
  await tool("h").dragTo(wire);
  await expect(gates).toHaveText(["H"]);
  await expect(page.getByRole("button",{name:"Remove H"})).toHaveCount(0);
  await tool("x").click();
  const left = await center(gates.first()), right = await center(gates.last());
  const middle = {x:(left.x+right.x)/2, y:left.y};
  await carry(page, tool("z"), middle);
  await expect(wire).toHaveAttribute("data-reordering", "insert");
  await expect(page.locator("[data-carried]")).toHaveText("Z");
  await expect(page.getByText("2/32")).toBeVisible();
  await expect.poll(async()=> (await center(gates.first())).x).toBeLessThan(left.x-12);
  await page.mouse.up();
  await expect(gates).toHaveText(["H","Z","X"]);
  await carry(page,tool("y"),await center(gates.nth(1)));
  await expect(wire.locator("[data-replace]")).toHaveText("Z");
  await page.mouse.up();
  await expect(gates).toHaveText(["H","Y","X"]);
  await carry(page,gates.nth(1),await center(tool("x")));
  await expect(page.locator(".palette")).toHaveAttribute("data-return","remove");
  await expect(page.getByText("3/32")).toBeVisible();
  await page.mouse.up();
  await expect(gates).toHaveText(["H","X"]);
  await undo.click();
  await expect(gates).toHaveText(["H","Y","X"]);
  await undo.click();
  await expect(gates).toHaveText(["H","Z","X"]);
  await undo.click();
  await expect(gates).toHaveText(["H","X"]);
  await expect(page.getByRole("button",{name:"Replay"})).toBeDisabled();
});

test("cancelled copies do not append, and removal works on the only gate", async ({page}) => {
  const gates = await start(page, "");
  const wire = page.getByLabel("Current gate sequence");
  const tool = page.locator(".gateGrid .x");
  const target = await center(wire);
  await carry(page,tool,target);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await tool.dragTo(page.locator(".gateGrid .h"));
  await expect(gates).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Undo"})).toBeDisabled();
  await tool.click();
  await gates.first().dragTo(page.locator(".palette"));
  await expect(gates).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(gates).toHaveText(["X"]);
  await gates.first().press("Delete");
  await expect(gates).toHaveCount(0);
});

test("full wires allow a direct replacement but refuse another gate in a gap", async ({page}) => {
  await page.goto("/");
  await page.getByRole("button",{name:"Play now"}).click();
  const wire = page.getByLabel("Current gate sequence");
  await page.locator(".gateGrid .x").click();
  await expect(wire).toHaveText("X");
  const h = page.locator(".gateGrid .h");
  const box = (await wire.boundingBox())!;
  await carry(page,h,{x:box.x+10,y:box.y+20});
  await expect(wire).toHaveAttribute("data-reordering","full");
  await page.mouse.up();
  await expect(wire).toHaveText("X");
  await h.dragTo(wire.getByRole("button"));
  await expect(wire).toHaveText("H");
  await page.getByRole("button",{name:"Undo"}).click();
  await expect(wire).toHaveText("X");
  await page.getByRole("button",{name:"Undo"}).click();
  await expect(wire.getByRole("button")).toHaveCount(0);
});

test("a toolbox copy can turn a page, insert there and undo back to the original page", async ({page}) => {
  const gates = await start(page, "123456784");
  const previous = page.getByRole("button", {name:"Previous gates"});
  await carry(page, page.locator(".gateGrid .z"), await center(previous));
  await expect(gates).toHaveCount(8);
  const [x,y] = await Promise.all([center(gates.first()), center(gates.nth(1))]);
  await page.mouse.move((x.x+y.x)/2,x.y);
  await page.mouse.up();
  await expect(gates.nth(1)).toHaveAccessibleName("Gate 2: Z");
  await expect(page.getByText("10/32")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(gates.first()).toHaveAccessibleName("Gate 9: H");
});

test("two-wire columns and discrete pulses use the same targets and history", async ({page}) => {
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await page.goto("/");
  await button("Open Two-qubit lab").click();
  const columns = page.locator(".pairWires button");
  const slot = await center(page.locator(".pairSlot").first());
  await carry(page,button("Add H on A"),{x:slot.x,y:slot.y+21});
  await page.mouse.up();
  await expect(columns.first()).toHaveAccessibleName("Select gate 1, H on B");
  await button("Use wire B").click();
  await button("Add B→A").dragTo(page.locator(".pairSlot").last());
  await expect(columns.last()).toHaveAccessibleName("Select gate 2, B→A");
  await button("Replace with X on B").dragTo(columns.first());
  await expect(columns.first()).toHaveAccessibleName("Select gate 1, X on B");
  await columns.first().dragTo(page.locator(".pairPalette"));
  await expect(columns).toHaveCount(1);
  await button("Undo").click();
  await button("Redo").click();
  await expect(columns.first()).toHaveAccessibleName("Select gate 1, B→A");
  await page.goto("/");
  await button("Open Spin echo").click();
  const pulses = page.locator(".labWire button");
  const left = await center(pulses.first()), right = await center(pulses.last());
  await carry(page,button("Add πₓ"),{x:(left.x+right.x)/2, y:left.y});
  await page.mouse.up();
  await expect(pulses).toHaveCount(3);
  await expect(pulses.nth(1)).toContainText("π");
  await pulses.nth(1).dragTo(page.locator(".labPalette"));
  await expect(pulses).toHaveCount(2);
  await page.keyboard.press("Control+z");
  await expect(pulses).toHaveCount(3);
  await page.keyboard.press("Control+Shift+z");
  await expect(pulses).toHaveCount(2);
});

test("dragging a custom rotation scrolls to the wire on a short screen", async ({page}) => {
  await page.setViewportSize({width:320,height:440});
  const gates = await start(page,"");
  const rotation = page.getByRole("button",{name:"Add rotation"});
  const wire = page.getByLabel("Current gate sequence");
  await rotation.scrollIntoViewIfNeeded();
  await expect(wire).not.toBeInViewport();
  const point = await center(rotation);
  await page.mouse.move(point.x,point.y);
  await page.mouse.down();
  await page.mouse.move(160,12);
  await expect(wire).toBeInViewport({ratio:1});
  const landing = await center(wire);
  await page.mouse.move(landing.x,landing.y);
  await page.mouse.up();
  await expect(gates.first()).toContainText("90");
  await expect(page.getByText("1/32")).toBeVisible();
});

test("the grabbed tile follows the pointer, moves its neighbors and commits one edit", async ({ page }) => {
  const gates = await start(page, "1424");
  await expect(page.getByRole("button", { name: /^Move .* (left|right)$/ })).toHaveCount(0);
  const from = await center(gates.nth(1)), to = await center(gates.last());
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y - 27, { steps: 7 });
  const lifted = page.locator("[data-carried]");
  await expect(lifted).toHaveAccessibleName("Gate 2: H");
  const position = await center(lifted);
  expect(Math.abs(position.x - to.x)).toBeLessThan(3);
  expect(Math.abs(position.y - (to.y - 27))).toBeLessThan(7);
  await expect(gates).toHaveText(["X", "Y", "H", "H"]);
  await expect.poll(async () => Math.abs((await center(gates.nth(1))).x - from.x)).toBeLessThan(2);
  await page.mouse.move(from.x - 46, to.y);
  await expect(gates).toHaveText(["H", "X", "Y", "H"]);
  await page.mouse.up();
  await expect(lifted).toHaveCount(0);
  await expect(gates.first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(gates).toHaveText(["X", "H", "Y", "H"]);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(gates).toHaveText(["H", "X", "Y", "H"]);
});

test("a click selects, Escape and dropping away cancel, and keyboard moves retain focus", async ({page}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const gates = await start(page, "124");
  await gates.first().click();
  await expect(gates.first()).toHaveAttribute("aria-pressed", "true");
  const a = await center(gates.last()), b = await center(gates.first());
  for (const escape of [true, false]) {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y);
    await expect(gates.first()).toHaveText("H");
    if (escape) await page.keyboard.press("Escape");
    else await page.mouse.move(b.x, b.y - 140);
    await page.mouse.up();
    await expect(gates).toHaveText(["X", "Y", "H"]);
    await expect(gates.first()).toHaveAttribute("aria-pressed", "true");
  }
  await gates.first().press("Alt+ArrowRight");
  await expect(gates).toHaveText(["Y", "X", "H"]);
  await expect(gates.nth(1)).toBeFocused();
  await page.keyboard.press("Alt+ArrowLeft");
  await expect(gates.first()).toBeFocused();
  await expect(gates).toHaveText(["X", "Y", "H"]);
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });
  test("tap to append or drag to insert and remove without an extra click", async ({page}) => {
    const gates = await start(page,"");
    const tool = page.locator(".gateGrid .h");
    const wire = page.getByLabel("Current gate sequence");
    await tool.scrollIntoViewIfNeeded();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type:string, point?: {x:number; y:number}) =>
      cdp.send("Input.dispatchTouchEvent", {type,touchPoints: point ? [point] : []});
    const point = await center(wire);
    await touch("touchStart", await center(tool));
    await touch("touchMove",point);
    await touch("touchCancel");
    await expect(gates).toHaveCount(0);
    await tool.tap();
    await touch("touchStart", await center(page.locator(".gateGrid .x")));
    await touch("touchMove",{...point,x:point.x-48});
    await touch("touchEnd");
    await expect(gates).toHaveText(["X","H"]);
    await touch("touchStart",await center(gates.last()));
    await touch("touchMove",await center(tool));
    await touch("touchEnd");
    await expect(gates).toHaveText(["X"]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360);
  });
  test("drag across wire pages and cancel a second gesture without touching history", async ({page}) => {
    const gates = await start(page, "12345678123456784");
    const previous = page.getByRole("button", { name: "Previous gates" });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", point?: {x:number; y:number}) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });
    const top = await page.evaluate(() => scrollY);
    await touch("touchStart", await center(gates.first()));
    await touch("touchMove", await center(previous));
    await expect(gates).toHaveCount(8);
    await touch("touchEnd");
    await expect(gates.last()).toHaveAccessibleName("Gate 16: H");
    await expect(gates.last()).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-carried]")).toHaveCount(0);
    // Read the next contact point after the tile has landed on this page.
    await gates.last().evaluate(async node => {
      await Promise.all(node.getAnimations().map(animation => animation.finished));
    });
    await touch("touchStart", await center(gates.last()));
    await touch("touchMove", await center(gates.first()));
    await expect(gates.first()).toHaveAccessibleName("Gate 16: H");
    await touch("touchCancel");
    await expect(gates.first()).toHaveAccessibleName("Gate 9: X");
    expect(await page.evaluate(() => scrollY)).toBe(top);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(gates).toHaveCount(1);
    await expect(gates.first()).toHaveAccessibleName("Gate 17: H");
  });
});
