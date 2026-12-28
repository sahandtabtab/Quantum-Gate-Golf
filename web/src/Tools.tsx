import { boardNames, type Board } from "./ink";
import { Tex, prose } from "./Tex";
import { createContext, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import GateGuide from "./GateGuide";

export type Options = { sound: boolean; music: number; effects: number; speed: number; detail: boolean; extended: boolean; board: Board };
export const FullDetail = createContext(false);
const KEY = "qubit-golf-options";

export function loadOptions(): Options {
  const defaults: Options = { board: 'light', detail: false, extended: false, sound: true, music: 100, effects: 100, speed: 1 };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const volume = (n: unknown, fallback: number) => typeof n === "number" && n >= 0 && n <= 100 ? n : fallback;
    // Older builds saved their defaults even if the player never opened Settings.
    // Only migrate that exact mix once. Players can still choose it again.
    const oldMix = saved.audioVersion === undefined && saved.music === 30 && saved.effects === 70;
    return { music: oldMix ? defaults.music : volume(saved.music, defaults.music),
      effects: oldMix ? defaults.effects : volume(saved.effects, defaults.effects),
      board: typeof saved.board === "string" && Object.hasOwn(boardNames, saved.board) ? saved.board : defaults.board, detail: saved.detail === true, extended: saved.extended === true, sound: saved.sound !== false, speed: [0.5, 1, 2].includes(saved.speed) ? saved.speed : 1 };
  } catch {
    return defaults;
  }
}

export function storeOptions(options: Options) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...options, audioVersion: 2 }));
  } catch {
    // Preferences still work for the session.
  }
}

export type Preferences = {
  options: Options;
  change: (options: Options) => void;
};

// Keep the existing storage key and palette for players who chose Dark.
export function ThemeToggle({ options, change }: Preferences) {
  const light = options.board === "light" || options.board === "minimalLight";
  const opposite: Record<Board, Board> = {
    light: "charcoal", charcoal: "light", minimalLight: "minimalDark", minimalDark: "minimalLight",
  };
  const label = light ? "Switch to dark mode" : "Switch to light mode";
  return (
    <button className="tool boardToggle" title={label} aria-label={label}
      onClick={() => change({ ...options, board: opposite[options.board] })}>
      {boardNames[options.board]}
    </button>
  );
}

type Sheet = "guide" | "settings" | "gates" | "scoring";

type ToolProps = Preferences & {
  reset?: () => void;
  compact?: boolean;
  hideRunSpeed?: boolean;
  lab?: boolean;
  guide?: { title: string; content: React.ReactNode };
  pairs?: boolean;
  rush?: boolean;
  onDialog?: (open: boolean) => void;
};

export function Tools({ options, change, reset, compact = false, hideRunSpeed, lab, guide, pairs, rush, onDialog }: ToolProps) {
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
      <ThemeToggle options={options} change={change} />
      <button className={compact ? "tool" : "tool withLabel"} title="How to play" aria-label="Open guide" onClick={() => setSheet("guide")}>
        <Icon name="guide" />{!compact && <span>How to play</span>}
      </button>
      <button className="tool" aria-label={mute} title={mute} onClick={() => change({ ...options, sound: !options.sound })}>
        <Icon name={options.sound ? "sound" : "muted"} />
      </button>
      <button className="tool" aria-label="Settings" title="Settings" onClick={() => setSheet("settings")}>
        <Icon name="settings" />
      </button>
      <dialog ref={dialog} className={guide && sheet === "guide" ? "sheet labBook" : "sheet"} aria-labelledby="sheet-title" onClose={() => { setSheet(null); onDialog?.(false); }}
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="sheetContent">
          <div className="row spread">
            <h2 id="sheet-title">{sheet === "settings" ? "Settings" : guide?.title ?? "How to play"}</h2>
            <button className="tool" aria-label="Close dialog" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
          </div>
          {sheet === "settings" ? (
            <>
              <div className="optionRow">
                Sound
                <button className="quiet" onClick={() => change({ ...options, sound: !options.sound })}>
                  <Icon name={options.sound ? "sound" : "muted"} /> {options.sound ? "On" : "Off"}
                </button>
              </div>
              {(["music","effects"] as const).map(channel => (
                <label className="mixRow" key={channel}>
                  {channel==="music" ? "Ambient music" : "Sound effects"}
                  <input type="range" min="0" max="100" value={options[channel]}
                    aria-label={channel==="music" ? "Ambient music" : "Sound effects"}
                    aria-valuetext={options[channel] + "%"}
                    onChange={e=>change({...options, [channel]:e.currentTarget.valueAsNumber})} />
                  <span>{options[channel]}%</span>
                </label>
              ))}
              <div className="optionRow">Theme
                <div className="switches boardChoices" role="group" aria-label="Theme">
                  {(Object.keys(boardNames) as Board[]).map(board =>
                    <button key={board} aria-pressed={options.board === board}
                      onClick={() => change({ ...options, board })}>{boardNames[board]}</button>)}
                </div>
              </div>
              {!rush && <div className="optionRow">HUD
                <div className="switches">
                  <button aria-pressed={!options.extended} onClick={() => change({ ...options, extended: false })}>Simple</button>
                  <button aria-pressed={options.extended} onClick={() => change({ ...options, extended: true })}>Extended</button>
                </div>
              </div>}
              <div className="optionRow">Visuals
                <div className="switches">
                  <button aria-pressed={!options.detail} onClick={() => change({ ...options, detail: false })}>Minimal</button>
                  <button aria-pressed={options.detail} onClick={() => change({ ...options, detail: true })}>Full</button>
                </div>
              </div>
              {!hideRunSpeed && <div className="optionRow">Run speed
                <div className="switches">{[0.5, 1, 2].map((speed) => (
                  <button key={speed} aria-pressed={options.speed === speed} onClick={() => change({ ...options, speed })}>{speed}×</button>
                ))}</div>
              </div>}
              {reset && <div className="optionRow"><div>Saved progress<p>Clears campaign, lab, daily and arcade records. Saved circuits stay in your library.</p></div>
                <button className="quiet danger" onClick={() => { dialog.current?.close(); reset(); }}>Reset progress</button>
              </div>}
            </>
          ) : guide && sheet === "guide" ? guide.content : (
            <>
              <div className="switches">
                <button aria-pressed={sheet === "guide"} onClick={() => setSheet("guide")}>Basics</button>
                <button aria-pressed={sheet === "gates"} onClick={() => setSheet("gates")}>Gates</button>
                <button aria-pressed={sheet === "scoring"} onClick={() => setSheet("scoring")}>Scoring</button>
              </div>
              {sheet === "guide" && lab && (
                <>
                  <Lesson icon="flask" title="Start with the preset">Drag pulses into the sequence to preview the state. Drop between pulses to insert, onto a pulse to replace, or back on the toolbox to remove. In Pulse control, drag across samples to paint the field strength. Press Run to score the experiment.</Lesson>
                  <Lesson icon="orbit" title="Read the sphere">Cyan tracks the state or ensemble mean. The spokes sample the spread of 401 spins. Amber marks negative offsets and violet marks positive offsets.</Lesson>
                  <Lesson icon="pulse" title="Read the interferometer">The input splits equally between paths A and B. The spin on A stays at <Tex>|0⟩</Tex>. The sphere shows how your pulses rotate the spin on B. When the paths recombine, their relative phase affects the probability of detection at each port.</Lesson>
                  <Lesson icon="pulse" title="Inspect a moment">Pause or scrub the timeline. Drag the smaller graph to highlight a spin or preview a measurement axis or reference phase. This preview leaves the score unchanged.</Lesson>
                </>
              )}
              {sheet === "guide" && pairs && (
                <>
                  <Lesson icon="circuit" title="Build two wires">Drag a gate onto wire A or B to preview the joint state. A dot marks a control. Drop between columns to insert or onto a column to replace. Drag a column along the wires to move it or back to the toolbox to remove it. Press Run to record the result.</Lesson>
                  <Lesson icon="orbit" title="Read the pair">Each globe shows the local state of one qubit. As the pair becomes entangled, the local Bloch vectors shrink. Concurrence ranges from 0 for a product state to 1 for a maximally entangled pair.</Lesson>
                    <Lesson icon="target" title="Compare target">Two pairs can look identical on the spheres. Compare their predicted outcomes, then try the suggested detector axes to see where the probabilities differ most. In XY, A measures X and B measures Y.</Lesson>
                  <Lesson icon="pulse" title="Test a prediction">Select X, Y or Z for each detector. Measure one qubit on a copy, then check what you can predict about the other. Restore the copy to try again.</Lesson>
                </>
              )}
              {sheet === "guide" && rush && <>
                <Lesson icon="bolt" title="Make one turn">Pick the gate that carries the cyan Bloch vector to the gold point. Each choice runs immediately. You can also use keys 1–4.</Lesson>
                <Lesson icon="replay" title="Compare paths">After a miss, select See why. The dashed trail shows the path you tried while the correct move plays. The clock waits while you study the result.</Lesson>
              </>}
              {sheet === "guide" && !lab && !pairs && !rush && (
                <>
                  <Lesson icon="aim" title="Find your target">
                    The cyan Bloch vector shows your qubit. It starts at |0⟩, the north pole. In state transfer, aim for the gold point. Drag to orbit. The dashed half of the equator is behind the sphere’s center. A gold dashed line shows the active rotation axis.
                  </Lesson>
                  <Lesson icon="circuit" title="Build from left to right">
                    Drag a gate onto the wire to preview the rotation. Drop between gates to insert or onto a gate to replace. Drag along the wire to reorder or back to the toolbox to remove. Edit at any time to interrupt playback. Press RUN to record your result.
                  </Lesson>
                  <Lesson icon="replay" title="Learn from each shot">
                    Pause and drag the slider to inspect a turn. Open Extended HUD for the math, pulse error analysis or Sandbox measurements. Resume there or choose Finish at the end. After a scored shot, the curve shows fidelity from 0% to 100%. If it peaked earlier, tap Peak to see where. Only the finish counts.
                  </Lesson>
                  <Lesson icon="orbit" title="Compare and share">
                    Pin a path, run a second circuit and choose Compare paths to try both on different inputs. The bookmark saves drafts and exports Python. In Sandbox it also creates challenges. Use the crosshair by a Sandbox input to pick a point on the sphere.
                  </Lesson>
                  <p className="keys">Use 1–8 to add gates, R to run, P to pause or resume, Backspace to undo, ← or → to step, Alt + ← or → to move a focused gate, Delete to remove it, Esc to cancel a drag, I for the extended HUD and F for presentation mode.</p>
                  <p>θ measures tilt from north. ϕ measures the angle around the equator from +x toward +y. At the poles, any ϕ gives the same point.</p>
                </>
              )}
              {sheet === "gates" && lab && <p>The lab uses signed rotation pulses. A free interval <Tex>τ</Tex> advances the clock with the drive off. Open Systems uses <Tex>T₁</Tex> for relaxation and <Tex>T₂</Tex> for pure dephasing. In Pulse control each slice is 0.25 time units long, with strengths in radians per unit time divided by <Tex>π</Tex>.</p>}
              {sheet === "gates" && pairs && <>
                <Lesson icon="circuit" title="Controlled gates">CNOT flips the target bit in the branch with control bit 1. CZ changes the sign of |11⟩. SWAP exchanges A and B.</Lesson>
                <p>A is the first bit of each label. H can create a superposition on one wire. The controlled gates can then entangle the two.</p>
              </>}
              {sheet === "gates" && !lab && !pairs && <GateGuide />}
              {sheet === "scoring" && lab && (
                <>
                  <Lesson icon="target" title="Match the experiment">Meet the threshold and the pulse or wait constraints. Worst fidelity reports the least accurate spin. State fidelity compares the mean state to the target.</Lesson>
                  <Lesson icon="pulse" title="Interference">Bright and dark port scores use a reference phase of <Tex>0°</Tex>. Phase match uses the bright port probability at <Tex>+90°</Tex>. Changing the reference phase previews the outputs without changing your score.</Lesson>
                  <p>Lab records are separate from campaign XP. Open How it works below the editor for the physics behind each experiment.</p>
                </>
              )}
              {sheet === "scoring" && pairs && <p>Reach 99.9% joint-state fidelity within the gate limit. The two local states can match while the correlations differ. A common phase on all four amplitudes leaves the score unchanged. Measure a copy to explore the correlations.</p>}
              {sheet === "scoring" && rush && <p>You have 60 seconds of decision time. A hit earns 100 points plus up to 100 extra for a streak. A miss costs five seconds and ends the streak. Your best total is saved on this device.</p>}
              {sheet === "scoring" && !lab && !pairs && !rush && (
                <>
                  <Lesson icon="target" title="State-to-state transfer">Reach 99.9% fidelity. The squared overlap <Tex source="|\langle \psi_{\mathrm{target}} \mid \psi \rangle|^2">|⟨target|ψ⟩|²</Tex> is 1 for the same point and 0 for the opposite pole.</Lesson>
                  <Lesson icon="cube" title="Unitary design">Match the rotation on the whole sphere. Gate fidelity <Tex source="|\operatorname{Tr}(V^\dagger U)|/2">|Tr(V†U)| / 2</Tex> compares your circuit <Tex>U</Tex> with the target <Tex>V</Tex>, ignoring global phase. Aim for 99.9%.</Lesson>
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
      <div><h3>{title}</h3><p>{typeof children==="string"?prose(children):children}</p></div>
    </div>
  );
}
