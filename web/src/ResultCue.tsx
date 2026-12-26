import { useEffect, useState } from "react";
import "./result.css";

// On phones the playback controls stick to the bottom and can cover the
// verdict. Frame the run before it starts, keeping the diagram in view.
export function frameLabRun(stage: HTMLElement | null) {
  if (!stage) return;
  const bounds = stage.getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
    stage.scrollIntoView({ block: "start" });
    return;
  }
  const bench = stage.parentElement;
  const row = bench?.querySelector(".labResponse .labPanelRow")?.getBoundingClientRect();
  const controls = bench?.querySelector(".labTransport")?.getBoundingClientRect();
  if (row && controls && row.bottom > controls.top) {
    window.scrollBy(0, Math.min(bounds.top, row.bottom - controls.top + 6));
  }
}

type Outcome = "win" | "miss";

// Mount once per scored run, even when the player scrubs back through it.
export function ResultCue({ outcome, hidden = false }: { outcome: Outcome; hidden?: boolean }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 1800);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible || hidden) return null;
  return (
    <div className="resultCue" data-outcome={outcome} aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        {outcome === "win" ? <path pathLength={1} d="M6 25 18 37 42 11" /> : <>
          <path pathLength={1} d="M10 10 38 38" />
          <path pathLength={1} d="M38 10 10 38" />
        </>}
      </svg>
    </div>
  );
}
