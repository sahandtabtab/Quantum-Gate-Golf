import { HOME, initialView } from "./coordinates";
import { Tex, prose } from "./Tex";
import { useState } from "react";
import { describeTurn } from "./notation";
import {
  STANDARD_GATES, applyGate, blochVector, formatState, rotateBlochVector, stateFromBloch,
  type Gate, type Vec3,
} from "./quantum";
import "./gateGuide.css";

const GATES = ["X", "Y", "Z", "H", "S", "SDG", "T", "TDG"];
const INPUTS = [
  { label: "|0⟩", state: stateFromBloch(0, 0) },
  { label: "|1⟩", state: stateFromBloch(Math.PI, 0) },
  { label: "|+x⟩", state: stateFromBloch(Math.PI / 2, 0) },
  { label: "|+y⟩", state: stateFromBloch(Math.PI / 2, Math.PI / 2) },
];

// Orthographic projection with north up. Sample the physical path so that
// opposite phase gates draw opposite turns even at equal Z probabilities.
function project(v: Vec3) {
  return initialView.project(v,20);
}

function Turn({ gate, start, end }: { gate: Gate; start: Vec3; end: Vec3 }) {
  const from = project(start);
  const to = project(end);
  const path = Array.from({ length: 33 }, (_, i) => {
    const { x, y } = project(rotateBlochVector(start, gate.rotation, i / 32));
    return x.toFixed(2) + "," + y.toFixed(2);
  }).join(" ");
  return (
    <svg viewBox="-24 -24 48 48" aria-hidden="true" fill="none" stroke="currentColor">
      <circle r="20" opacity=".38" />
      <ellipse rx="20" ry={20*Math.sin(HOME.tilt)} opacity=".26" />
      <line x2={to.x} y2={to.y} />
      <polyline points={path} strokeWidth="2" />
      <circle cx={from.x} cy={from.y} r="2.7" fill="var(--panel)" stroke="var(--ink)" />
      <circle cx={to.x} cy={to.y} r="2.3" fill="currentColor" />
    </svg>
  );
}

export default function GateGuide() {
  const [name, select] = useState("H");
  const gate = STANDARD_GATES[name];
  return (
    <section className="gateReference" aria-label="Single-qubit gate reference">
      <div className="referenceKeys" role="group" aria-label="Select a gate">
        {GATES.map(key => (
          <button key={key} aria-pressed={key === name} title={STANDARD_GATES[key].description}
            onClick={() => select(key)}><Tex>{STANDARD_GATES[key].symbol}</Tex></button>
        ))}
      </div>
      <div className="referenceHeading row spread" aria-live="polite">
        <strong>{gate.description}</strong>
        <span>{prose(describeTurn(name))}</span>
      </div>
      <div className="referenceLabel row spread"><span>Input</span><span>Output &amp; Z probabilities</span></div>
      {INPUTS.map(({ label, state }) => {
        const result = applyGate(state, gate);
        const [alpha, beta] = formatState(result).split(" + ");
        const end = blochVector(result);
        const zero = (1 + end[2]) * 50;
        return (
          <div className="referenceExample" role="group" key={label} aria-label={"Input " + label}>
            <div className="referenceInput">
              <Tex>{label}</Tex>
              <Turn gate={gate} start={blochVector(state)} end={end} />
            </div>
            <div>
              <div className="referenceOutput"><Tex>{alpha+" +"}</Tex> <Tex>{beta}</Tex></div>
              <div className="referenceOdds">
                <span><Tex>P(0)</Tex> {zero.toFixed(1)}%</span>
                <i aria-hidden="true"><i style={{ width: zero + "%" }} /></i>
                <span><Tex>P(1)</Tex> {(100 - zero).toFixed(1)}%</span>
              </div>
            </div>
          </div>
        );
      })}
      <p>Look down the axis toward the center. Positive turns go counterclockwise. <Tex>(π/2)_y</Tex> means <Tex>90°</Tex> around <Tex>+y</Tex>.</p>
    </section>
  );
}
