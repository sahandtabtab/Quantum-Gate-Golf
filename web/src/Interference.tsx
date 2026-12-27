import { memo, useId, useRef } from "react";
import { brightPort, probeCoherence, type Experiment, type ExperimentFrame } from "./dynamics";
import { Tex, prose } from "./Tex";
import { Icon } from "./Icon";
import "./interference.css";

const views = {
  paths: {
    title: "Interferometer",
    caption: "The spin on A stays at |0⟩. Your pulses rotate it on B.",
    detail: "The first splitter sends equal amplitudes down A and B. The second adds them at “Bright” and subtracts them at “Dark”. Two spin states can point the same way and have opposite signs. Conditional spin hides that sign. Switch to Path qubit to see how it changes interference.",
  },
  slits: {
    title: "Double slit",
    dark: "Make the center of the screen dark.",
    bright: "Restore a bright central fringe with exactly four pulses.",
    quarter: "Shift the pattern a quarter fringe to the right at full contrast.",
    caption: "Your pulses act at slit B. “Bright” samples the center and “Dark” samples half a fringe away. Drag the stripes to preview a phase shift.",
    detail: "For two ideal narrow slits, each point on the screen adds a different phase. The strip shows intensity relative to the maximum. The two marks sample phases 0° and 180°. When the two spin states are orthogonal, they identify the slit and the fringes vanish.",
  },
  magnet: {
    title: "Stern–Gerlach",
    dark: "Make the path spin point along -x when the paths rejoin.",
    bright: "Return the path spin to +x with exactly four pulses.",
    quarter: "Bring the path spin to +y as the packets rejoin.",
    caption: "A second spin labels the paths. A magnetic gradient separates them so your pulses U act only on the lower one. The label gives +x (“Bright”) or -x (“Dark”).",
    detail: "The path spin starts along +x. The magnetic field gradient G reverses to slow the packets, then the final segment matches their velocities as they reunite. In this ideal closed loop, changing the reference phase rotates the readout axis in the equatorial plane.",
  },
  ramsey: {
    title: "Ramsey",
    dark: "Make the probe point down after its second pulse.",
    bright: "Bring the probe back up using exactly four pulses on the target spin.",
    quarter: "Point the probe along +y just before the readout pulse.",
    caption: "A quarter turn prepares the probe. Your sequence changes its phase and contrast. A second turn reads out “Bright” (up) or “Dark” (down).",
    detail: "The probe controls your sequence on the spin below. The first two disks show its equatorial components. The last shows the probe from the side after subtracting the reference phase and rotating back. Up means “Bright” and down means “Dark”.",
  },
  circuit: {
    title: "Circuit",
    dark: "Make the top qubit read |1⟩ with certainty.",
    bright: "Make the top qubit read |0⟩ using exactly four pulses.",
    quarter: "Give the |1⟩ branch a phase of +π/2 and return the bottom spin to |0⟩.",
    caption: "The top qubit controls your sequence U on the bottom spin. After the last Hadamard, |0⟩ means “Bright” and |1⟩ means “Dark”.",
    detail: "In this Hadamard test the first H creates two branches. Only the |1⟩ branch applies U. A minus sign on that branch changes the control qubit from |+⟩ to |−⟩. The reference phase is subtracted just before the second H.",
  },
};

export type Perspective = keyof typeof views;
const order = Object.keys(views) as Perspective[];

export function viewMission(experiment: Experiment, view: Perspective) {
  if (view === "paths") return experiment.mission;
  const key = experiment.metric === "Phase match" ? "quarter" : experiment.metric === "Dark port" ? "dark" : "bright";
  return views[view][key];
}

export function InterferenceGoal() {
  return <div className="interferenceGoal">
    <strong>Design a pulse sequence to control quantum interference.</strong>
    <p>A quantum system is prepared in a superposition of two paths. Pulses on one path change the overlap and relative phase of the spin states. These determine the “Bright” and “Dark” probabilities when the paths recombine.</p>
  </div>;
}

export function ViewGuide({ view, detail = false }: { view: Perspective; detail?: boolean }) {
  const copy = views[view][detail ? "detail" : "caption"];
  return <p className="labPaths">{copy.split(/\b([UG])\b/).map((part, i) =>
    i % 2 ? <Tex key={i}>{part}</Tex> : prose(part))}</p>;
}

type SwitchProps = { view: Perspective; changeView: (view: Perspective) => void };

function ViewSwitch({ view, changeView }: SwitchProps) {
  function step(by: number) {
    changeView(order[(order.indexOf(view) + by + order.length) % order.length]);
  }
  return (
    <div className="viewSwitch" role="group" aria-label="Interference views">
      {order.map(key => <button key={key} aria-pressed={view === key} onClick={() => changeView(key)}>
        {views[key].title}
      </button>)}
      <div className="compactSwitch">
        <button aria-label="Previous view" onClick={() => step(-1)}><Icon name="left" size={16} /></button>
        <select aria-label="Interference view" value={view} onChange={e => changeView(e.target.value as Perspective)}>
          {order.map(key => <option key={key} value={key}>{views[key].title}</option>)}
        </select>
        <button aria-label="Next view" onClick={() => step(1)}><Icon name="right" size={16} /></button>
      </div>
    </div>
  );
}

const Paths = memo(function Paths({ degrees }: { degrees: number }) {
  return <div className="splitPaths">
    <Tex>|0⟩</Tex>
    <div className="pathLines">
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 50H30C61 50 67 29 98 29H238C269 29 275 50 306 50S343 29 374 29H400" />
        <path className="labPulsePath" d="M30 50C61 50 67 71 98 71H238C269 71 275 50 306 50" />
        <path className="labDarkPort" d="M306 50C337 50 343 71 374 71H400" />
        <path d="M30 40V60M306 40V60" strokeWidth="3" />
      </svg>
      <span className="pathA"><Tex>A</Tex> <span className="pathReference">Reference <Tex>{degrees + "°"}</Tex></span></span>
      <span className="pathB labPulsePath"><Tex>B</Tex> <span>Your pulses</span></span>
    </div>
  </div>;
});

type Signal = { overlap: ExperimentFrame["overlap"]; degrees: number };
type Scan = { onScan: (index: number | undefined) => void };

// Ideal narrow slits in the far field. Position is measured in fringe
// spacings, with the two readouts at the center and half a period to its right.
function Slits({ overlap, degrees, onScan }: Signal & Scan) {
  const id = useId();
  const drag = useRef<{ x: number; phase: number; period: number } | null>(null);
  const visibility = Math.hypot(overlap.re, overlap.im);
  return <div className="slitExperiment">
    <div className="aperture">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 50L34 28L95 50" />
        <path className="labPulsePath" d="M0 50L34 72L95 50" />
        <path d="M34 8V23M34 33V67M34 77V92M95 8V92" strokeWidth="2.5" />
      </svg>
      <span><Tex>A</Tex></span><span className="labPulsePath"><Tex>B</Tex></span>
    </div>
    <div className="fringeScreen" title="Drag to change the reference phase"
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, phase: degrees, period: e.currentTarget.clientWidth / 4 };
      }}
      onPointerMove={e => {
        const start = drag.current;
        if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const phase = start.phase - Math.round(360 * (e.clientX - start.x) / start.period);
        onScan(((phase + 180) % 360 + 360) % 360);
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
        aria-label={`Double-slit intensity, visibility ${(100 * visibility).toFixed(1)}%`}>
        <defs>
          <linearGradient id={id} x2="25%" spreadMethod="repeat">
            {Array.from({ length: 33 }, (_, i) => <stop key={i} offset={i / 32} stopColor="currentColor"
              stopOpacity={brightPort(overlap, degrees + i * 360 / 32)} />)}
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
      </svg>
      <span className="centralSample"><Tex>0</Tex></span>
      <span className="sideSample labDarkPort"><Tex>π</Tex></span>
    </div>
  </div>;
}

// In constant gradient regions the packets follow parabolas. With durations
// 1 : 2 : 1, position and velocity coincide again at the exit.
const Magnet = memo(function Magnet() {
  return <div className="gradientLoop">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M10 5V77M30 5V77M70 5V77M90 5V77" strokeDasharray="2 3" opacity=".3" />
      <path d="M0 41H10Q20 41 30 30Q50 8 70 30Q80 41 90 41H100" />
      <path className="labPulsePath" d="M10 41Q20 41 30 52Q50 74 70 52Q80 41 90 41" />
    </svg>
    <span className="upperPacket"><Tex>↑</Tex></span>
    <span className="lowerPacket labPulsePath"><Tex>↓</Tex></span>
    <span className="packetGate labPulsePath"><Tex>U</Tex></span>
    <div><Tex>+G</Tex><Tex>−G</Tex><Tex>+G</Tex></div>
  </div>;
});

function Disk({ x, y, label }: { x: number; y: number; label: string }) {
  return <div>
    <svg viewBox="-25 -25 50 50" aria-hidden="true">
      <circle r="21" stroke="currentColor" strokeOpacity=".6" fill="var(--bg)" />
      <path d="M-21 0H21M0 -21V21" opacity=".24" />
      <path d={`M0 0L${x * 21} ${-y * 21}`} strokeWidth="2" className="labPulsePath" />
      <circle cx={x * 21} cy={-y * 21} r="2.1" fill="var(--cyan)" />
    </svg>
    <span>{label}</span>
  </div>;
}

function Ramsey({ overlap, degrees }: Signal) {
  const c = probeCoherence(overlap, degrees);
  return <div className="ramseyProbe" role="img"
    aria-label={`Ramsey probe after two pulses. Final z component ${c.re.toFixed(3)}`}>
    <Disk x={1} y={0} label="Prepare" />
    <Tex>→</Tex>
    <Disk x={overlap.re} y={overlap.im} label="Evolve" />
    <Tex>→</Tex>
    <Disk x={c.im} y={c.re} label="Read" />
  </div>;
}

function Circuit({ degrees }: { degrees: number }) {
  return <div className="hadamardTest">
    <div><Tex>|0⟩</Tex><Tex>|0⟩</Tex></div>
    <div className="testWires">
      <span><Tex>H</Tex></span>
      <div className="controlLink"><span className="labPulsePath"><Tex>U</Tex></span></div>
      {degrees !== 0 && <span><Tex>{`R_z(${-degrees}°)`}</Tex></span>}
      <span><Tex>H</Tex></span>
      <svg viewBox="0 0 24 24" role="img" aria-label="Measure control">
        <path d="M3 17a9 9 0 0 1 18 0M12 17l5-12" strokeWidth="1.5" />
      </svg>
    </div>
  </div>;
}

function Port({ name, fraction }: { name: string; fraction: number }) {
  const value = (100 * fraction).toFixed(2) + "%";
  return <span className={"labPort" + (name === "Dark" ? " labDarkPort" : "")}>
    {name} <b>{value}</b><i style={{ width: value }} />
  </span>;
}

export function Interferometer({ frame, scan = 180, onScan, view, changeView }: SwitchProps & Scan & { frame: ExperimentFrame; scan?: number }) {
  const degrees = scan - 180;
  const { overlap } = frame;
  const bright = brightPort(overlap, degrees);
  return <figure className="labInterferometer" aria-label={view === "paths" ? "Two-path interferometer" : views[view].title}>
    <figcaption>
      <InterferenceGoal />
      <p className="viewPrompt">Choose a physical setup or the equivalent quantum circuit to explore the same interference.</p>
    </figcaption>
    <div className="apparatus">
      <ViewSwitch view={view} changeView={changeView} />
      <div className="labSchematic">
        {view === "paths" && <Paths degrees={degrees} />}
        {view === "slits" && <Slits overlap={overlap} degrees={degrees} onScan={onScan} />}
        {view === "magnet" && <Magnet />}
        {view === "ramsey" && <Ramsey overlap={overlap} degrees={degrees} />}
        {view === "circuit" && <Circuit degrees={degrees} />}
        <div className="experimentPorts">
          <Port name="Bright" fraction={bright} />
          <Port name="Dark" fraction={1 - bright} />
          {degrees !== 0 && <small>Preview <Tex>{degrees + "°"}</Tex></small>}
        </div>
      </div>
    </div>
  </figure>;
}
