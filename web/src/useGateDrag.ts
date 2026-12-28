import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import "./gateDrag.css";

export function reordered<T>(items: readonly T[], from: number, to: number) {
  const result = [...items];
  const [item] = result.splice(from, 1);
  result.splice(to, 0, item);
  return result;
}

// A toolbox copy has no draft index. Use the same ID throughout its flight,
// even when the wire is empty or two adjacent gates have the same symbol.
const incoming = -1;
type Action = "outside" | "move" | "insert" | "replace" | "remove" | "full" | "unavailable";
type Target = { action: Action; to: number; offset: number };
type Preview<T> = Target & { from: number; gate: T; gates: readonly T[] };
type Grab<T> = {
  id: number;
  from: number;
  gate: T;
  gateAtHeight?: (fraction: number) => T | undefined;
  target: Target;
  startX: number;
  startY: number;
  pointerX: number;
  pointerY: number;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  active: boolean;
  slots: { center: number; width: number }[];
  measuredPage: number;
  bounds: DOMRect;
  toolbox: DOMRect;
  edge: number;
  edgeTimer?: number;
  scrollFrame?: number;
};

function buttons(wire: HTMLDivElement) {
  return Array.from(wire.querySelectorAll<HTMLButtonElement>(":scope > button[data-gate]"));
}

// Freeze the original hit regions while neighbors slide. Otherwise inserting
// a gap can move a different gate under a stationary pointer.
function measure(row: HTMLDivElement, bounds: DOMRect) {
  return buttons(row).filter(node => !node.hasAttribute("data-floating")).map(node => ({
    center: bounds.left + node.offsetLeft + node.offsetWidth / 2, width: node.offsetWidth,
  }));
}

function inside(box: DOMRect, x: number, y: number, dx = 0, dy = 0) {
  return x >= box.left - dx && x <= box.right + dx && y >= box.top - dy && y <= box.bottom + dy;
}

function destination<T>(g: Grab<T>, x: number, y: number, full: boolean): Target {
  const { from, slots, target: { offset } } = g;
  if (from !== incoming && inside(g.toolbox, x, y)) return {action:"remove", to:from, offset};
  if (!inside(g.bounds, x, y, 12, 14)) return {action:"outside", to:from, offset};

  if (from !== incoming) {
    const nearest = slots.reduce((best, slot, i) =>
      Math.abs(slot.center - g.x) < Math.abs(slots[best].center - g.x) ? i : best, 0);
    return {action:"move", to:offset + nearest, offset};
  }
  for (const [i, slot] of slots.entries()) {
    // The middle of a tile replaces it. Leave the edges for insertion.
    if (Math.abs(x - slot.center) <= slot.width * (full ? .5 : .26))
      return {action:"replace", to:offset + i, offset};
    if (x < slot.center) return {action:full ? "full" : "insert", to:offset + i, offset};
  }
  return {action:full ? "full" : "insert", to:offset + slots.length, offset};
}

// Preview only display IDs. Draft, history and the last
// simulation are untouched until a valid drop.
function arrange(order: number[], from: number, {action, to}: Target) {
  switch (action) {
    case "move": return reordered(order, from, to);
    case "remove": return order.filter(i => i !== from);
    case "insert": return [...order.slice(0,to), incoming, ...order.slice(to)];
    case "replace": return order.map(i => i === to ? incoming : i);
    default: return order;
  }
}

export function useGateDrag<T extends string>(
  gates: readonly T[], disabled: boolean, limit: number, edit: (next: T[], index: number) => void,
  page?: { offset: number; size: number },
) {
  const wire = useRef<HTMLDivElement>(null);
  const palette = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab<T> | null>(null);
  const before = useRef(new Map<number, DOMRect>());
  const animations = useRef<Animation[]>([]);
  const focusAfter = useRef<number | null>(null);
  const [pending, setPreview] = useState<Preview<T> | null>(null);
  const preview = !disabled && pending?.gates === gates ? pending : null;
  const size = page?.size ?? limit;
  const offset = preview?.offset ?? page?.offset ?? 0;
  const order = gates.map((_, i) => i);
  const action = preview?.action;
  const hint = !preview ? null
    : action === "replace" ? "Replace " + (preview.to + 1) + " ·"
    : action === "insert" ? "Insert at " + (preview.to + 1) + " ·"
    : action === "move" ? "Position " + (preview.to + 1) + " ·"
    : action === "full" ? "Full · Drop onto a gate ·"
    : action === "unavailable" ? "Unavailable on this wire ·"
    : action === "remove" ? "Remove " + (preview.from + 1) + " ·" : "";
  // For replacement keep the original tile visible, dimmed under the copy.
  const layout = preview && action !== "replace" ? arrange(order, preview.from, preview) : order;
  const start = action === "insert" && preview?.to === offset + size ? offset + 1 : offset;
  const indices = layout.slice(start, start + size);
  const occupied = indices.length;
  const floating = preview && !indices.includes(preview.from);
  if (floating) indices.push(preview.from);

  function remember(destination?: number[]) {
    before.current.clear();
    if (!wire.current) return;
    buttons(wire.current).forEach(button => {
      const id = Number(button.dataset.gate);
      const next = destination ? destination.indexOf(id) : id;
      if (!destination || next >= 0) before.current.set(next, button.getBoundingClientRect());
    });
  }

  function follow(g: Grab<T>) {
    const row = wire.current!;
    row.style.setProperty("--carry-x", (g.x - g.bounds.left) + "px");
    row.style.setProperty("--carry-y", (g.y - g.bounds.top) + "px");
  }

  useLayoutEffect(() => {
    const row = wire.current;
    if (!row || (!before.current.size && !preview)) return;
    const nodes = buttons(row);
    const g = grab.current;
    animations.current.forEach(animation => animation.cancel());
    animations.current = [];
    const bounds = row.getBoundingClientRect();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const slots = nodes.map(node => node.getBoundingClientRect());
    nodes.forEach((node, i) => {
      const id = Number(node.dataset.gate);
      if (g?.active && id === g.from) {
        // The carried tile can be translated without rendering React frames.
        row.style.setProperty("--slot-left", node.offsetLeft + "px");
        row.style.setProperty("--slot-top", node.offsetTop + "px");
        row.style.setProperty("--slot-width", node.offsetWidth + "px");
        row.style.setProperty("--slot-height", node.offsetHeight + "px");
        return;
      }
      const old = before.current.get(id);
      if (!old || reduced) return;
      const box = slots[i];
      const dx = old.left - box.left + (old.width - box.width) / 2;
      const dy = old.top - box.top + (old.height - box.height) / 2;
      if (Math.hypot(dx, dy) > .5) {
        animations.current.push(node.animate([
          { translate: dx + "px " + dy + "px" }, { translate: "0px 0px" },
        ], { duration: 175, easing: "cubic-bezier(.2,.8,.24,1)" }));
      }
    });
    if (g?.active) {
      g.bounds = bounds;
      g.toolbox = palette.current!.getBoundingClientRect();
      if (g.measuredPage !== offset) {
        g.slots = measure(row, bounds);
        g.measuredPage = offset;
      }
      follow(g);
    }
    if (focusAfter.current !== null) {
      nodes.find(node => Number(node.dataset.gate) === focusAfter.current)?.focus({ preventScroll: true });
      focusAfter.current = null;
    }
    before.current.clear();
  }, [preview, gates, offset]);

  function finish(commit: boolean) {
    const g = grab.current;
    if (!g) return;
    clearTimeout(g.edgeTimer);
    if (g.scrollFrame) cancelAnimationFrame(g.scrollFrame);
    grab.current = null;
    if (!g.active) return;
    const { action, to } = g.target;
    const changed = commit && !disabled && (action === "insert" || action === "remove"
      || (action === "move" && g.from !== to) || (action === "replace" && gates[to] !== g.gate));
    const next = changed ? arrange(order, g.from, g.target) : undefined;
    remember(next);
    setPreview(null);
    if (next && next.length <= limit) {
      edit(next.map(i => i === incoming ? g.gate : gates[i]), Math.min(to, next.length - 1));
    }
  }

  useLayoutEffect(() => {
    if (!preview) return;
    const cancel = () => finish(false);
    const scroll = (event: Event) => {
      const g = grab.current;
      if (!g || !g.active || event.target !== document) return cancel();
      g.bounds = wire.current!.getBoundingClientRect();
      g.toolbox = palette.current!.getBoundingClientRect();
      track(g);
    };
    const interrupt = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Tab") cancel();
      if (event.key !== "Tab") {
        event.stopPropagation();
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", interrupt, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    window.addEventListener("scroll", scroll, true);
    return () => {
      window.removeEventListener("keydown", interrupt, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", cancel);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [!!preview, offset]);

  useLayoutEffect(() => {
    if (grab.current) finish(false);
    return () => {
      clearTimeout(grab.current?.edgeTimer);
      if (grab.current?.scrollFrame) cancelAnimationFrame(grab.current.scrollFrame);
    };
  }, [gates, disabled]);

  function down(event: PointerEvent<HTMLButtonElement>, from: number, gate: T, gateAtHeight?: Grab<T>["gateAtHeight"]) {
    const row = wire.current;
    if (!row || !palette.current || disabled || !event.isPrimary || event.button !== 0 || grab.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    const { clientX: x, clientY: y, pointerId: id } = event;
    event.currentTarget.setPointerCapture(id);
    grab.current = {
      id, from, gate, gateAtHeight, measuredPage:offset, target:{action:"outside", to:from, offset},
      startX:x, startY:y, pointerX:x, pointerY:y, x, y, active:false, edge:0, bounds,
      anchorX: from === incoming ? 0 : x - box.left - box.width / 2,
      anchorY: from === incoming ? 0 : y - box.top - box.height / 2,
      toolbox:palette.current.getBoundingClientRect(), slots:measure(row, bounds),
    };
  }

  function target(g: Grab<T>, next: Target) {
    const old = g.target;
    if (preview?.gate === g.gate && old.action === next.action && old.to === next.to && old.offset === next.offset) return;
    remember();
    g.target = next;
    setPreview({...next, from:g.from, gate:g.gate, gates});
  }

  function drag(event: PointerEvent<HTMLElement>) {
    const g = grab.current;
    if (!g || g.id !== event.pointerId) return;
    const { clientX: x, clientY: y } = event;
    if (!g.active) {
      if (Math.hypot(x - g.startX, y - g.startY) < 5) return;
      // Keep capture on the stable wire through swaps, removals and page turns.
      wire.current!.setPointerCapture(g.id);
      g.active = true;
    }
    g.x = x - g.anchorX;
    g.y = y - g.anchorY - (event.pointerType === "touch" ? 24 : 3);
    g.pointerX = x;
    g.pointerY = y;
    track(g);
  }

  function track(g: Grab<T>) {
    const {pointerX:x, pointerY:y} = g;
    follow(g);
    // On short screens the custom rotation and wire can be a screen apart.
    // Scroll only toward an offscreen destination. Each scroll event updates
    // the hit regions and keeps the tile at the same viewport coordinates.
    const goal = g.from === incoming ? g.bounds : g.toolbox;
    const dy = y < 44 && goal.top < 0 ? -14 : y > innerHeight - 44 && goal.bottom > innerHeight ? 14 : 0;
    if (dy && !g.scrollFrame) {
      g.scrollFrame = requestAnimationFrame(() => {
        g.scrollFrame = undefined;
        if (grab.current === g) window.scrollBy(0,dy);
      });
    }
    // Turn once per visit to a page arrow, including for incoming copies.
    const row = g.bounds;
    const edge = !page || !inside(row, x, y, 60, 12) ? 0 : x < row.left ? -1 : x > row.right ? 1 : 0;
    if (g.edge === edge && edge) return;
    g.edge = edge;
    clearTimeout(g.edgeTimer);
    const offset = g.target.offset;
    if ((edge < 0 && offset) || (edge > 0 && offset + size < gates.length)) {
      g.edgeTimer = window.setTimeout(() => {
        const nextPage = offset + edge * size;
        target(g, g.from === incoming ? {action:"outside", to:incoming, offset:nextPage}
          : {action:"move", to:edge < 0 ? offset - 1 : offset + size, offset:nextPage});
      }, 450);
    }
    const next = destination(g, x, y, gates.length >= limit);
    if (g.gateAtHeight && (next.action === "insert" || next.action === "replace")) {
      const gate = g.gateAtHeight((y - row.top) / row.height);
      if (gate === undefined) next.action = "unavailable";
      else g.gate = gate;
    }
    target(g, next);
  }

  function key(event: KeyboardEvent<HTMLButtonElement>, from: number) {
    if (disabled || grab.current || event.repeat || from === incoming) return;
    const remove = event.key === "Delete";
    if (!remove && (!event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key))) return;
    event.preventDefault();
    const to = remove ? from : from + (event.key === "ArrowLeft" ? -1 : 1);
    if (to < 0 || to >= gates.length) return;
    const next = arrange(order, from, {action:remove ? "remove" : "move", to, offset});
    const selected = Math.min(to, next.length - 1);
    focusAfter.current = selected;
    remember(next);
    edit(next.map(i => gates[i]), selected);
  }

  const events = {
    onPointerMove: drag,
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (event.pointerId === grab.current?.id) finish(true);
    },
    onLostPointerCapture(event: PointerEvent<HTMLElement>) {
      if (event.pointerId === grab.current?.id && !wire.current?.hasPointerCapture(event.pointerId)) finish(false);
    },
    onPointerCancel(event: PointerEvent<HTMLElement>) {
      if (event.pointerId === grab.current?.id) finish(false);
    },
  };
  return {
    offset, occupied, preview, hint,
    tiles: indices.map(index => ({index, gate:index === incoming ? preview!.gate : gates[index]})),
    palette: {
      ref: palette,
      "data-return": preview && preview.from !== incoming ? action === "remove" ? "remove" : "ready" : undefined,
    },
    tool: (gate: T, gateAtHeight?: Grab<T>["gateAtHeight"]) => ({
      ...events,
      "data-movable": disabled ? undefined : "",
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => down(event, incoming, gate, gateAtHeight),
    }),
    row: {
      ...events,
      ref: wire,
      "data-reordering": action,
    },
    gate: (i: number) => ({
      "data-gate": i,
      "data-movable": disabled ? undefined : "",
      "data-carried": preview?.from === i ? "" : undefined,
      "data-floating": floating && preview.from === i ? "" : undefined,
      "data-replace": action === "replace" && preview?.to === i ? "" : undefined,
      "aria-keyshortcuts": disabled ? undefined : "Alt+ArrowLeft Alt+ArrowRight Delete",
      "aria-hidden": i === incoming || undefined,
      tabIndex: i === incoming ? -1 : undefined,
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => down(event, i, gates[i]),
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => key(event, i),
    }),
  };
}
