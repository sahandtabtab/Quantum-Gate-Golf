import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import Scene from "./Scene";
import { evaluatePuzzle, measureQubit, plusProbability, type PauliBasis, type Puzzle, type Vec3 } from "./quantum";

const LABELS = { Z: ["|0⟩", "|1⟩"], X: ["|+x⟩", "|−x⟩"], Y: ["|+y⟩", "|−y⟩"] };
const percent = (value: number) => (100 * value).toFixed(1) + "%";
type Reading = ReturnType<typeof measureQubit>;

function BasisPicker({ basis, select }: { basis: PauliBasis; select: (basis: PauliBasis) => void }) {
  return (
    <div className="switches" role="group" aria-label="Measurement basis">
      {(["Z", "X", "Y"] as const).map(item => (
        <button key={item} aria-label={`Measure in ${item} basis`} aria-pressed={item === basis} onClick={() => select(item)}>{item}</button>
      ))}
    </div>
  );
}

function Odds({ basis, probability }: { basis: PauliBasis; probability: number }) {
  const [plus, minus] = LABELS[basis];
  return <>
    <div className="row spread">
      <span>P({plus}) &nbsp;{percent(probability)}</span>
      <span>P({minus}) &nbsp;{percent(1 - probability)}</span>
    </div>
    <div className="meter"><i style={{ width: 100 * probability + "%" }} /></div>
  </>;
}

export function Measurement({ vector, sandbox, moving }: { vector: Vec3; sandbox: boolean; moving: boolean }) {
  const [basis, setBasis] = useState<PauliBasis>("Z");
  const probability = plusProbability(vector, basis);
  return (
    <div className="probability" aria-label={`Measurement probabilities in the ${basis} basis`}>
      {sandbox && (
        <div className="row spread">
          <h3>Measure</h3>
          <BasisPicker basis={basis} select={setBasis} />
        </div>
      )}
      <Odds basis={basis} probability={probability} />
      {sandbox && <Samples key={basis + vector.join(",")} vector={vector} basis={basis} moving={moving} />}
    </div>
  );
}

function Samples({ vector, basis, moving }: { vector: Vec3; basis: PauliBasis; moving: boolean }) {
  const [shots, setShots] = useState<boolean[]>([]);
  const [first, setFirst] = useState<Reading | null>(null);
  const [plus, minus] = LABELS[basis];
  const hits = shots.filter(Boolean).length;
  function sample() {
    const probability = plusProbability(vector, basis);
    setShots(Array.from({ length: 100 }, () => Math.random() < probability));
  }
  return (
    <>
      <div className="samples">
        <div className="sampleButtons">
          <button className="quiet" disabled={moving} aria-haspopup="dialog"
            onClick={() => setFirst(measureQubit(vector, basis))}>Measure one</button>
          <button className="quiet" disabled={moving} onClick={sample}>Sample 100</button>
        </div>
        {shots.length > 0 && <>
          <div className="row spread sampleCounts" role="status"><span>{plus} {hits}</span><span>{minus} {100 - hits}</span></div>
          <div className="shotDots" aria-hidden="true">
            {shots.map((hit, index) => <i key={index} className={hit ? "hit" : ""} style={{ animationDelay: index * 3 + "ms" }} />)}
          </div>
        </>}
        <p>{moving ? "Pause to measure at this angle." : "Follow one copy through repeated measurements or sample 100 fresh copies."}</p>
      </div>
      {first && <MeasuredCopy prepared={vector} first={first} close={() => setFirst(null)} />}
    </>
  );
}

function MeasuredCopy({ prepared, first, close }: { prepared: Vec3; first: Reading; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [basis, setBasis] = useState(first.basis);
  const [history, setHistory] = useState([{ ...first, number: 1 }]);
  const last = history.at(-1);
  const current = last?.vector ?? prepared;
  const count = last?.number ?? 0;

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  function measure() {
    const reading = measureQubit(current, basis);
    setHistory([...history.slice(-2), { ...reading, number: count + 1 }]);
  }

  return (
    <dialog ref={dialog} className="sheet copyExperiment" aria-labelledby="copyTitle" onClose={close}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="sheetContent">
        <div className="row spread">
          <h2 id="copyTitle">One copy</h2>
          <button className="tool" aria-label="Close experiment" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        <div className="copyGrid">
          <div className="copyView">
            <div className="copySphere">
              <Scene keyVectors={[current]} targetVector={prepared} gateSequence={[]} gateErrorEpsilon={0}
                replayNonce={count} resetView={0} reviewStep={null} speed={1} solved={false}
                onGate={() => {}} onAnimationNearEnd={() => {}} onAnimationComplete={() => {}} />
            </div>
            <div className="legend">
              <span><i className="dot" />Copy</span><span><i className="dot goalDot" />Prepared</span>
            </div>
          </div>
          <div>
            <div className="copyHistory" aria-live="polite" aria-atomic="true">
              <table aria-label="Last three measurements">
                <thead><tr><th>Step</th><th>Outcome</th><th>Chance</th></tr></thead>
                <tbody>
                  {history.map(item => (
                    <tr key={item.number}>
                      <td>{item.number} · {item.basis}</td>
                      <td>{LABELS[item.basis][item.plus ? 0 : 1]}</td>
                      <td>{percent(item.probability)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!last && <p>Fresh copy of the prepared state.</p>}
            </div>
            <div className="row spread">
              <h3>Next basis</h3>
              <BasisPicker basis={basis} select={setBasis} />
            </div>
            <Odds basis={basis} probability={plusProbability(current, basis)} />
            <p>{!last ? "Choose a basis and measure to start a new sequence."
              : last.basis === basis ? `Repeating ${basis} gives the same outcome. Try another basis.`
              : `The ${basis} and ${last.basis} axes are perpendicular, so the odds are 50/50.`}</p>
            <div className="sampleButtons">
              <button className="primaryButton" onClick={measure}>Measure {basis}</button>
              <button className="quiet" disabled={!last} onClick={() => setHistory([])}>Fresh copy</button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function Sensitivity({ puzzle, gates, epsilon }: { puzzle: Puzzle; gates: string[]; epsilon: number }) {
  const points = useMemo(() => Array.from({ length: 81 }, (_, i) =>
    evaluatePuzzle(puzzle, gates, (i - 40) / 200).fidelity,
  ), [puzzle, gates]);
  const [cursor, setCursor] = useState<number | null>(null);
  const liveIndex = Math.round(40 + 200 * epsilon);
  const index = cursor ?? liveIndex;
  const floor = Math.min(.99, Math.floor(Math.min(...points) * 100) / 100);
  const y = (v: number) => 8 + 82 * (1 - v) / (1 - floor);
  const curve = points.map((v, i) => (i === 0 ? "M" : "L") + i * 4 + " " + y(v)).join(" ");
  return (
    <details className="sensitivity">
      <summary>Explore pulse error</summary>
      <div className="row spread">
        <span>ε = {((index - 40) / 200).toFixed(3)}</span>
        <b>{(points[index] * 100).toFixed(3)}% fidelity</b>
      </div>
      <svg viewBox="-5 0 330 99" role="slider" tabIndex={0} aria-label="Inspect last run at different pulse errors" aria-valuemin={-.2} aria-valuemax={.2}
        aria-valuenow={(index - 40) / 200}
        aria-valuetext={`Error ${(index - 40) / 200}, fidelity ${(points[index] * 100).toFixed(3)}%`}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.stopPropagation();
            e.preventDefault();
            setCursor(Math.max(0, Math.min(80, index + (e.key === "ArrowLeft" ? -1 : 1))));
          }
        }}
        onBlur={() => setCursor(null)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const localX = 330 * (event.clientX - rect.left) / rect.width - 5;
          setCursor(Math.max(0, Math.min(80, Math.round(localX / 4))));
        }}
        onPointerLeave={() => setCursor(null)}>
        <path d="M0 8H320M0 90H320M160 8V90" stroke="#7ea7e857" />
        <path d={`M0 ${y(puzzle.successThreshold ?? .999)}h320`} stroke="#ffb55c" strokeDasharray="6 4" />
        <path d={curve} stroke="#3fe7ff" strokeWidth="2.5" fill="none" />
        <circle cx={liveIndex * 4} cy={y(points[liveIndex])} r="4" fill="#ffb55c" />
        {cursor !== null && <circle cx={index * 4} cy={y(points[index])} r="4" fill="white" />}
      </svg>
      <div className="row spread"><span>−0.2</span><span>0</span><span>+0.2</span></div>
      <p>Last run, {(floor * 100).toFixed(0)}–100% fidelity. The dot marks your shot. The dashed line marks the solve threshold.</p>
    </details>
  );
}
