import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { STANDARD_GATES } from "./quantum";

export type Options = { sound: boolean; speed: number };
const KEY = "qubit-golf-options";

export function loadOptions(): Options {
  const defaults = { sound: true, speed: 1 };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { sound: saved.sound !== false, speed: [0.5, 1, 2].includes(saved.speed) ? saved.speed : 1 };
  } catch {
    return defaults;
  }
}

export function storeOptions(options: Options) {
  try {
    localStorage.setItem(KEY, JSON.stringify(options));
  } catch {
    // Preferences still work for the session.
  }
}

export type Preferences = {
  options: Options;
  change: (options: Options) => void;
};

type Sheet = "guide" | "settings" | "gates" | "scoring";

export function Tools({ options, change, reset, compact = false, onDialog }: Preferences & { reset?: () => void; compact?: boolean; onDialog?: (open: boolean) => void }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const mute = options.sound ? "Mute sound" : "Enable sound";

  useEffect(() => {
    if (sheet && !dialog.current?.open) {
      dialog.current?.showModal();
      onDialog?.(true);
    }
  }, [sheet]);

  return (
    <div className="tools">
      <button className={compact ? "tool" : "tool withLabel"} title="How to play" aria-label="Open guide" onClick={() => setSheet("guide")}>
        <Icon name="guide" />{!compact && <span>How to play</span>}
      </button>
      <button className="tool" aria-label={mute} title={mute} onClick={() => change({ ...options, sound: !options.sound })}>
        <Icon name={options.sound ? "sound" : "muted"} />
      </button>
      <button className="tool" aria-label="Settings" title="Settings" onClick={() => setSheet("settings")}>
        <Icon name="settings" />
      </button>
      <dialog ref={dialog} className="sheet" aria-labelledby="sheet-title" onClose={() => { setSheet(null); onDialog?.(false); }}
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="sheetContent">
          <div className="row spread">
            <h2 id="sheet-title">{sheet === "settings" ? "Settings" : "How to play"}</h2>
            <button className="tool" aria-label="Close dialog" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
          </div>
          {sheet === "settings" ? (
            <>
              <div className="optionRow">
                Sound effects
                <button className="quiet" onClick={() => change({ ...options, sound: !options.sound })}>
                  <Icon name={options.sound ? "sound" : "muted"} /> {options.sound ? "On" : "Off"}
                </button>
              </div>
              <div className="optionRow">Run speed
                <div className="switches">{[0.5, 1, 2].map((speed) => (
                  <button key={speed} aria-pressed={options.speed === speed} onClick={() => change({ ...options, speed })}>{speed}×</button>
                ))}</div>
              </div>
              {reset && <div className="optionRow"><div>Saved progress<p>Includes XP, scores, Gate Rush and daily streak.</p></div>
                <button className="quiet danger" onClick={() => { dialog.current?.close(); reset(); }}>Reset progress</button>
              </div>}
            </>
          ) : (
            <>
              <div className="switches">
                <button aria-pressed={sheet === "guide"} onClick={() => setSheet("guide")}>Basics</button>
                <button aria-pressed={sheet === "gates"} onClick={() => setSheet("gates")}>Gates</button>
                <button aria-pressed={sheet === "scoring"} onClick={() => setSheet("scoring")}>Scoring</button>
              </div>
              {sheet === "guide" && (
                <>
                  <Lesson icon="aim" title="Find your target">
                    The cyan arrow shows your qubit. It starts at |0⟩, the north pole. In state transfer, aim for the coral marker. Drag the sphere to change your view.
                  </Lesson>
                  <Lesson icon="circuit" title="Build from left to right">
                    Each gate rotates the arrow. Add gates within the limit, then press RUN. Order matters! Try swapping two gates and compare the paths.
                  </Lesson>
                  <Lesson icon="replay" title="Learn from each shot">
                    Step through a finished shot to see what each gate did. In Sandbox, try H followed by H. Where do you land?
                  </Lesson>
                  <p className="keys">Use 1–8 to add gates, R to run, Backspace to undo, and ← or → to review.</p>
                  <p>θ measures tilt from north. ϕ measures the angle around the equator from +x toward +y. At the poles, any ϕ gives the same point.</p>
                </>
              )}
              {sheet === "gates" && (
                <>
                  <p>Look down the rotation axis toward the center. A positive turn goes counterclockwise.</p>
                  <div className="gateGuide">
                    {["X", "Y", "Z", "H", "S", "SDG", "T", "TDG"].map((key) => {
                      const gate = STANDARD_GATES[key];
                      return <div key={key}><b>{gate.symbol}</b>{gate.description}<strong>{Math.round(gate.rotation.angle * 180 / Math.PI)}° · {key === "H" ? "x + z" : key === "X" || key === "Y" ? key.toLowerCase() : "z"}</strong></div>;
                    })}
                  </div>
                  <p>H turns around the diagonal halfway between +x and +z. In pulse notation the subscript is the axis, so (π/2)<sub>y</sub> means a 90° turn around +y.</p>
                </>
              )}
              {sheet === "scoring" && (
                <>
                  <Lesson icon="target" title="State-to-state transfer">Reach 99.9% fidelity. The squared overlap |⟨target|ψ⟩|² is 1 for the same point and 0 for the opposite pole.</Lesson>
                  <Lesson icon="cube" title="Unitary design">Match the rotation on the whole sphere. Gate fidelity |Tr(V†U)| / 2 compares your circuit U with the target V, ignoring global phase. Aim for 99.9%.</Lesson>
                  <Lesson icon="shield" title="Robust gate design">Every pulse runs 10% too long. Use the exact gate count and reach 99.8%. The expansion estimates sensitivity near zero error.</Lesson>
                  <p>Fidelity earns up to 1,000 points. Solving adds 200, plus 75 for each unused gate. First clears award XP. Daily shots build a separate streak and refresh at local midnight.</p>
                </>
              )}
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}

function Lesson({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <div className="lesson">
      <Icon name={icon} size={24} />
      <div><h3>{title}</h3><p>{children}</p></div>
    </div>
  );
}
