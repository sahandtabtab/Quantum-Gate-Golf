import { useId, useState } from "react";
import { Tex } from "./Tex";
import { JointEquation } from "./StatePanel";

const topics = ["How to play", "Physical realizations", "Theory"];

export function InterferenceGuide() {
  const [topic, select] = useState(0);
  const id = useId();
  return <>
    <div role="tablist" className="interferenceTopics" aria-label="Interference guide">
      {topics.map((name, i) =>
        <button key={name} role="tab" id={id + i} aria-controls={id}
          aria-selected={i === topic} tabIndex={i === topic ? 0 : -1} onClick={() => select(i)}
          onKeyDown={event => {
            const last = topics.length - 1;
            const next = event.key === "ArrowRight" ? (i + 1) % topics.length
              : event.key === "ArrowLeft" ? (i + last) % topics.length
              : event.key === "Home" ? 0 : event.key === "End" ? last : undefined;
            if (next === undefined) return;
            event.preventDefault();
            select(next);
            document.getElementById(id + next)?.focus();
          }}>{name}</button>)}
    </div>
    <article className="interferenceChapter" role="tabpanel" key={topic} id={id}
      aria-labelledby={id + topic} tabIndex={0}>
      {topic === 0 ? <Play /> : topic === 1 ? <Realizations /> : <Theory />}
    </article>
  </>;
}

function Play() {
  return <>
    <h3>Read the two outputs</h3>
    <p>Start with the interferometer. An incoming particle can take either path. The two alternatives interfere when they meet. “Bright” and “Dark” are names for the outputs. Their percentages predict how often you would detect the particle at each one over many trials.</p>
    <h3>Try the preset</h3>
    <p>In <em>The hidden sign</em>, run the single pulse. You’ll see equal chances at both outputs. Your goal is to send the entire signal to “Dark”. What could a second pulse change?</p>
    <p>Drag pulses into the sequence. Drop between pulses to insert, onto a pulse to replace, or back on the toolbox to remove. Select <strong>Run</strong> to test your edits or <strong>Replay</strong> to repeat the last run.</p>
    <h3>Inspect the same instant three ways</h3>
    <p>Pause or drag the time trace. Switch the physical setup above the diagram or choose a sphere view below it. Your sequence and position stay the same.</p>
    <p><strong>Conditional spin</strong> shows the spin on path B. The spin on path A stays at <Tex>|0⟩</Tex>. Two spin states can point the same way yet have different phases.</p>
    <p><strong>Path qubit</strong> shows the coherence between the paths. A longer Bloch vector means stronger interference. At zero length the two outcomes are equally likely at every reference phase.</p>
    <p><strong>Both qubits</strong> shows the path and spin separately. They share one four-dimensional state. Open Amplitudes to see its four complex coefficients, ordered by path first and spin second. The spheres alone cannot show all their correlations.</p>
    <h3>Preview a different reference phase</h3>
    <p>The states are shown just before readout. Drag the phase graph to preview the output probabilities. The score always uses the angle printed below the graph, <Tex>0°</Tex> for the two port challenges and <Tex>+90°</Tex> for <em>Quarter phase</em>.</p>
  </>;
}

function Realizations() {
  return <>
    <p>In every view, two alternatives play the roles of A and B. Only B applies your pulse sequence <Tex>U</Tex> to the spin. Each setup compares the alternatives in a different way.</p>
    <h3>Interferometer</h3>
    <p>A beam splitter creates two paths of equal weight. A second splitter adds their amplitudes at “Bright” and subtracts them at “Dark”. A relative phase shift can exchange the outputs.</p>
    <h3>Double slit</h3>
    <p>The slits are the two paths. Different distances to the screen produce different relative phases. “Bright” samples the center and “Dark” samples half a fringe away. Drag the pattern to change the reference phase. If the spin perfectly identifies the slit, the stripes disappear.</p>
    <h3>Stern–Gerlach</h3>
    <p>In this ideal closed loop, a magnetic gradient separates two wave packets according to a second spin. That spin labels the paths. Your pulses act on the target spin in the lower packet. Once the packets overlap again, measuring the label along <Tex>x</Tex> distinguishes “Bright” <Tex>+x</Tex> from “Dark” <Tex>−x</Tex> at zero reference phase.</p>
    <h3>Ramsey</h3>
    <p>The two states of a probe take the place of spatial paths. A quarter turn prepares their superposition. The probe controls the pulses on the target spin. A final quarter turn converts interference into populations, up for “Bright” and down for “Dark”.</p>
    <h3>Circuit</h3>
    <p>The upper wire is the path qubit. The first Hadamard prepares both branches. A controlled <Tex>U</Tex> rotates the lower spin only on the <Tex>|1⟩</Tex> branch. After the final Hadamard, the upper qubit reads <Tex>|0⟩</Tex> for “Bright” or <Tex>|1⟩</Tex> for “Dark”.</p>
  </>;
}

function Theory() {
  return <>
    <h3>1. One state, two degrees of freedom</h3>
    <p>Path and spin each have two basis states. In the path register, <Tex>|A⟩</Tex> corresponds to <Tex>|0⟩</Tex> and <Tex>|B⟩</Tex> to <Tex>|1⟩</Tex>. The joint space has four dimensions.</p>
    <div><Tex source="\mathcal H=\mathbb C^2_{\rm path}\otimes\mathbb C^2_{\rm spin}">H = ℂ²path ⊗ ℂ²spin</Tex></div>
    <p>Each basis ket names one path and one spin value. For example, <Tex source="|B0\rangle=|B\rangle\otimes|0\rangle">|B0⟩ = |B⟩ ⊗ |0⟩</Tex>.</p>
    <h3>2. Preparation</h3>
    <p>A balanced splitter puts the particle on both paths with equal amplitudes. The spin starts at the north pole.</p>
    <div><Tex source="|\Psi_0\rangle=\frac{|A\rangle+|B\rangle}{\sqrt{2}}\otimes|0\rangle">|Ψ₀⟩ = (|A⟩ + |B⟩) ⊗ |0⟩ / √2</Tex></div>
    <h3>3. Conditional evolution</h3>
    <p>At any instant, <Tex>U</Tex> is the rotation accumulated so far. Only branch B undergoes this rotation. In <em>Both qubits</em> you see the joint state</p>
    <div><JointEquation /></div>
    <p>Write <Tex source="U|0\rangle=\alpha|0\rangle+\beta|1\rangle">U|0⟩ = α|0⟩ + β|1⟩</Tex>. In the order <Tex>|A0⟩</Tex>, <Tex>|A1⟩</Tex>, <Tex>|B0⟩</Tex>, <Tex>|B1⟩</Tex>, the four amplitudes are</p>
    <div><Tex source="\frac{1}{\sqrt{2}}(1,\;0,\;\alpha,\;\beta)^{\mathsf T}">(1, 0, α, β)ᵀ / √2</Tex></div>
    <h3>4. Recombination</h3>
    <p>The overlap <Tex source="\alpha=\langle 0|U|0\rangle">α = ⟨0|U|0⟩</Tex> carries the phase relative to A. A reference phase <Tex>φ</Tex> on A gives the recombiner the spin amplitudes</p>
    <div><Tex source="|\chi_\pm\rangle=\tfrac12(e^{i\phi}|0\rangle\pm U|0\rangle)">|χ±⟩ = (exp(iφ)|0⟩ ± U|0⟩)/2</Tex></div>
    <p>Squaring their lengths gives the probabilities for “Bright” <Tex>+</Tex> and “Dark” <Tex>−</Tex>.</p>
    <div><Tex source="P_\pm=\tfrac12[1\pm\operatorname{Re}(e^{-i\phi}\alpha)]">P± = (1 ± Re(exp(−iφ) α))/2</Tex></div>
    <h3>5. Reading the spheres</h3>
    <p>Tracing out spin gives the state of the path qubit before the reference phase. Its Bloch vector lies in the equatorial plane.</p>
    <div><Tex source="\rho_{\rm path}=\tfrac12\begin{pmatrix}1&\alpha^*\\\alpha&1\end{pmatrix}">ρpath = [[1, α*], [α, 1]] / 2</Tex></div>
    <div><Tex source="\vec r_{\rm path}=(\operatorname{Re}\alpha,\operatorname{Im}\alpha,0)">rpath = (Re α, Im α, 0)</Tex></div>
    <p>Tracing out path gives an equal mixture of the spin states on A and B. Compare this with Conditional spin, which shows only <Tex source="|\psi_B\rangle=U|0\rangle">|ψ_B⟩ = U|0⟩</Tex>.</p>
    <div><Tex source="\rho_{\rm spin}=\tfrac12(|0\rangle\langle0|+|\psi_B\rangle\langle\psi_B|)">ρspin = (|0⟩⟨0| + |ψ_B⟩⟨ψ_B|)/2</Tex></div>
    <h3>6. Visibility and entanglement</h3>
    <p>As you scan the reference phase, the difference between the highest and lowest “Bright” probabilities gives the visibility <Tex source="\mathcal V=|\alpha|">V = |α|</Tex>. For this balanced, pure joint state, both Bloch vectors have that length.</p>
    <p>For a pure two-qubit state, the concurrence is twice the square root of the determinant of either reduced density matrix. Substituting the path matrix gives</p>
    <div><Tex source="\mathcal C=\sqrt{1-|\alpha|^2}=|\beta|">C = √(1 − |α|²) = |β|</Tex></div>
    <p>The more information the spin stores about the path, the less visible the fringes become.</p>
    <div><Tex source="\mathcal V^2+\mathcal C^2=1">V² + C² = 1</Tex></div>
    <p>At maximum entanglement the spin states are orthogonal. They distinguish the two paths perfectly, so the interference disappears.</p>
    <h3>7. The hidden sign</h3>
    <p>A full turn of a spin-<Tex source="\tfrac12">½</Tex> state reverses its sign. Its Bloch vector returns to the same point.</p>
    <div><Tex source="R_x(2\pi)|0\rangle=-|0\rangle">Rₓ(2π)|0⟩ = −|0⟩</Tex></div>
    <p>Only branch B acquires that sign. The resulting relative phase of <Tex>π</Tex> swaps “Bright” and “Dark”. A second full turn restores the original amplitudes.</p>
  </>;
}
