import { useLayoutEffect, useRef } from "react";

// Measure only the fixed parts of the phone board. Neither the result text
// nor the animated readouts below the sphere participate in its sizing.
export function usePhoneBoard(view: string, presenting: boolean) {
  const board = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!board.current || presenting) return;
    const root = board.current;
    const phone = matchMedia("(max-width: 760px), (max-width: 960px) and (max-height: 500px)");
    const fixed = root.querySelectorAll(".gameHeader, .objective, .circuitPanel");
    function measure() {
      let occupied = 0;
      fixed.forEach(part => {
        const height = part.getBoundingClientRect().height;
        occupied += height;
        if (part.classList.contains("objective")) root.style.setProperty("--board-title", Math.ceil(height) + "px");
      });
      root.style.setProperty("--board-controls", Math.ceil(occupied) + "px");
    }
    const observer = new ResizeObserver(measure);
    function update() {
      observer.disconnect();
      if (phone.matches) {
        fixed.forEach(part => observer.observe(part, {box:"border-box"}));
        measure();
      }
    }
    update();
    phone.addEventListener("change", update);
    return () => {
      phone.removeEventListener("change", update);
      observer.disconnect();
    };
  }, [view, presenting]);
  return board;
}
