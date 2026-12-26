import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import "./gateDrag.css";

export function reordered<T>(items: readonly T[], from: number, to: number) {
  const result = [...items];
  const [item] = result.splice(from, 1);
  result.splice(to, 0, item);
  return result;
}

type Preview = { from: number; to: number; gates: readonly string[] };

type Grab = {
  id: number;
  from: number;
  to: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  homeX: number;
  homeY: number;
  active: boolean;
  page: number;
  centers: number[];
  bounds: DOMRect;
  edge: number;
  edgeTimer?: number;
};

function near(box: DOMRect, x: number, y: number) {
  return y >= box.top - 50 && y <= box.bottom + 50 && x >= box.left - 64 && x <= box.right + 64;
}

function buttons(wire: HTMLDivElement) {
  return Array.from(wire.querySelectorAll<HTMLButtonElement>(":scope > button[data-gate]"));
}

// The only thing reordered during a drag is the list of display indices.
// The editor gets one move on drop, so undo, replay and simulation stay independent.
export function useGateDrag(
  gates: readonly string[], disabled: boolean, move: (from: number, to: number) => void,
  page?: { offset: number; size: number },
) {
  const wire = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const before = useRef(new Map<number, DOMRect>());
  const animations = useRef<Animation[]>([]);
  const focusAfter = useRef<number | null>(null);
  const [pending, setPreview] = useState<Preview | null>(null);
  const preview = !disabled && pending?.gates === gates ? pending : null;
  const size = page?.size ?? gates.length;
  const offset = page && preview ? Math.floor(preview.to / size) * size : page?.offset ?? 0;
  const order = gates.map((_, i) => i);
  const indices = (preview ? reordered(order, preview.from, preview.to) : order).slice(offset, offset + size);
  const movable = !disabled && gates.length > 1;

  function remember(destination?: number[]) {
    before.current.clear();
    buttons(wire.current!).forEach(button => {
      const id = Number(button.dataset.gate);
      // In preview the tile keeps its original index. After committing, it
      // gets the index of its destination, even for two identical gates.
      before.current.set(destination ? destination.indexOf(id) : id, button.getBoundingClientRect());
    });
  }

  function follow(g: Grab) {
    wire.current!.style.setProperty("--carry", (g.x - g.homeX) + "px " + (g.y - g.homeY) + "px");
  }

  // Measure resting positions only when a slot changes. Pointer movement between
  // slots just translates the existing typeset gate, with no frame of input lag.
  useLayoutEffect(() => {
    const row = wire.current;
    if (!row || !before.current.size) return;
    const nodes = buttons(row);
    const g = grab.current;
    animations.current.forEach(animation => animation.cancel());
    animations.current = [];
    row.style.removeProperty("--carry");
    const bounds = row.getBoundingClientRect();
    const slots = nodes.map(button => button.getBoundingClientRect());
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    nodes.forEach((node, i) => {
      const id = Number(node.dataset.gate);
      const box = slots[i];
      if (g?.active && id === g.from) {
        // Use the unscaled layout box, even while the lift animation is playing.
        const left = node.offsetLeft, top = node.offsetTop;
        g.homeX = bounds.left + left + node.offsetWidth / 2;
        g.homeY = bounds.top + top + node.offsetHeight / 2;
        row.style.setProperty("--slot-left", left + "px");
        row.style.setProperty("--slot-top", top + "px");
        row.style.setProperty("--slot-width", node.offsetWidth + "px");
        row.style.setProperty("--slot-height", node.offsetHeight + "px");
        follow(g);
        return;
      }
      const old = before.current.get(id);
      if (!old || reduced) return;
      const dx = old.left - box.left + (old.width - box.width) / 2;
      const dy = old.top - box.top + (old.height - box.height) / 2;
      if (Math.hypot(dx, dy) > .5) {
        animations.current.push(node.animate([
          { translate: dx + "px " + dy + "px" }, { translate: "0px 0px" },
        ], { duration: 175, easing: "cubic-bezier(.2,.8,.24,1)" }));
      }
    });
    if (g && g.page !== offset) {
      g.bounds = bounds;
      g.page = offset;
      g.centers = slots.map(slot => slot.left + slot.width / 2);
    }
    if (focusAfter.current !== null) {
      nodes.find(node => Number(node.dataset.gate) === focusAfter.current)?.focus({ preventScroll: true });
      focusAfter.current = null;
    }
    before.current.clear();
  });

  function finish(commit: boolean) {
    const g = grab.current;
    if (!g) return;
    clearTimeout(g.edgeTimer);
    grab.current = null;
    if (!g.active) return;
    const changed = commit && g.from !== g.to;
    remember(changed ? reordered(order, g.from, g.to) : undefined);
    setPreview(null);
    if (changed) move(g.from, g.to);
  }

  useLayoutEffect(() => {
    if (!preview) return;
    const cancel = () => finish(false);
    const interrupt = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Tab") cancel();
      else if (!event.metaKey && !event.ctrlKey) event.stopPropagation();
    };
    window.addEventListener("keydown", interrupt, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    window.addEventListener("scroll", cancel, true);
    return () => {
      window.removeEventListener("keydown", interrupt, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", cancel);
      window.removeEventListener("scroll", cancel, true);
    };
  }, [!!preview]);

  useLayoutEffect(() => {
    if (grab.current) finish(false);
    return () => clearTimeout(grab.current?.edgeTimer);
  }, [gates, disabled]);

  function down(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (!movable || !event.isPrimary || event.button !== 0 || grab.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const row = wire.current!;
    const bounds = row.getBoundingClientRect();
    const { clientX: x, clientY: y, pointerId: id } = event;
    event.currentTarget.setPointerCapture(id);
    grab.current = {
      id, from, to: from, startX: x, startY: y, x, y, active: false,
      anchorX: x - box.left - box.width / 2, anchorY: y - box.top - box.height / 2,
      homeX: 0, homeY: 0, page: offset, edge: 0, bounds,
      // A quick second grab can interrupt a slide. Keep the grip on the
      // visible tile, but test destinations against untransformed slots.
      centers: buttons(row).map(node => bounds.left + node.offsetLeft + node.offsetWidth / 2),
    };
  }

  function target(g: Grab, to: number) {
    remember();
    g.to = to;
    setPreview({ from: g.from, to, gates });
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const g = grab.current;
    if (!g || g.id !== event.pointerId) return;
    const { clientX: x, clientY: y } = event;
    if (!g.active) {
      if (Math.hypot(x - g.startX, y - g.startY) < 5) return;
      // Capture on the stable row before moving any button to another slot.
      event.currentTarget.setPointerCapture(g.id);
      g.active = true;
    }
    g.x = x - g.anchorX;
    g.y = y - g.anchorY - (event.pointerType === "touch" ? 24 : 3);
    if (preview) follow(g);
    // One turn per visit to a page arrow. Tiny finger movements while
    // waiting over it must not send the gate all the way across the new page.
    const row = g.bounds;
    const edge = !page || !near(row, x, y) ? 0 : x < row.left ? -1 : x > row.right ? 1 : 0;
    if (g.edge === edge && edge) return;
    g.edge = edge;
    clearTimeout(g.edgeTimer);
    if ((edge < 0 && offset) || (edge > 0 && offset + size < gates.length)) {
      g.edgeTimer = window.setTimeout(() => target(g, edge < 0 ? offset - 1 : offset + size), 450);
    }
    const nearest = g.centers.reduce((best, center, i) =>
      Math.abs(center - g.x) < Math.abs(g.centers[best] - g.x) ? i : best, 0);
    if (!preview || g.to !== offset + nearest) target(g, offset + nearest);
  }

  function key(event: KeyboardEvent<HTMLButtonElement>, from: number) {
    if (!movable || grab.current || !event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const to = from + (event.key === "ArrowLeft" ? -1 : 1);
    if (to < 0 || to >= gates.length) return;
    focusAfter.current = to;
    remember(reordered(order, from, to));
    move(from, to);
  }

  return {
    offset, indices, preview,
    row: {
      ref: wire,
      "data-reordering": preview ? "" : undefined,
      onPointerMove: drag,
      onPointerUp(event: PointerEvent<HTMLDivElement>) {
        if (event.pointerId !== grab.current?.id) return;
        finish(near(grab.current.bounds, event.clientX, event.clientY));
      },
      onLostPointerCapture(event: PointerEvent<HTMLDivElement>) {
        if (event.pointerId === grab.current?.id && !event.currentTarget.hasPointerCapture(event.pointerId)) finish(false);
      },
      onPointerCancel(event: PointerEvent<HTMLDivElement>) {
        if (event.pointerId === grab.current?.id) finish(false);
      },
    },
    gate: (i: number) => ({
      "data-gate": i,
      "data-movable": movable ? "" : undefined,
      "data-carried": preview?.from === i ? "" : undefined,
      "aria-keyshortcuts": movable ? "Alt+ArrowLeft Alt+ArrowRight" : undefined,
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => down(event, i),
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => key(event, i),
    }),
  };
}
