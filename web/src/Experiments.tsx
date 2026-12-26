import { useMemo, useState } from "react";
import { evaluatePuzzle, type Puzzle, type Vec3 } from "./quantum";

const BASES = [
  { name: "Z", component: 2, plus: "|0⟩", minus: "|1⟩" },
  { name: "X", component: 0, plus: "|+x⟩", minus: "|−x⟩" },
  { name: "Y", component: 1, plus: "|+y⟩", minus: "|−y⟩" },
];

export function Measurement({ vector, sandbox }: { vector: Vec3; sandbox: boolean }) {
  const [basis, setBasis] = useState(BASES[0]);
  // Projective measurements on independently prepared copies of this state.
  const probability = (1 + vector[basis.component]) / 2;
  return (
    <div className="probability" aria-label={`Measurement probabilities in the ${basis.name} basis`}>
      {sandbox && (
        <div className="row spread">
          <h3>Measure</h3>
          <div className="switches" role="group" aria-label="Measurement basis">
            {BASES.map((item) => (
              <button key={item.name} aria-label={`Measure in ${item.name} basis`} aria-pressed={item === basis} onClick={() => setBasis(item)}>{item.name}</button>
            ))}
          </div>
        </div>
      )}
      <div className="row spread">
        <span>P({basis.plus}) &nbsp;{(probability * 100).toFixed(1)}%</span>
        <span>P({basis.minus}) &nbsp;{((1 - probability) * 100).toFixed(1)}%</span>
      </div>
      <div className="meter"><i style={{ width: 100 * probability + "%" }} /></div>
      {sandbox && <Samples key={basis.name + vector.join(",")} probability={probability} plus={basis.plus} minus={basis.minus} />}
    </div>
  );
}

function Samples({ probability, plus, minus }: { probability: number; plus: string; minus: string }) {
  const [shots, setShots] = useState<boolean[]>([]);
  const hits = shots.filter(Boolean).length;
  function sample() {
    setShots(Array.from({ length: 100 }, () => Math.random() < probability));
  }
  return (
    <div className="samples">
      <div className="row spread">
        <button className="quiet" onClick={sample}>Sample 100</button>
        <span aria-live="polite">{shots.length > 0 && <>{plus} {hits} &nbsp; {minus} {100 - hits}</>}</span>
      </div>
      {shots.length > 0 && <div className="shotDots" aria-hidden="true">
        {shots.map((hit, index) => <i key={index} className={hit ? "hit" : ""} style={{ animationDelay: index * 3 + "ms" }} />)}
      </div>}
      <p>Each dot measures a fresh copy. The sphere shows the prepared state.</p>
    </div>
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
