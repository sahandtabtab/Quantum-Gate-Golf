import { memo, useEffect, useState } from "react";
import { Tex } from "./Tex";
import { Equation, Hamiltonian, LarmorHz } from "./PulseMath";
import { axes, clamp, response, spinor, unitary, type Moment, type Pulse, type Spin, type Trace } from "./pulse";
import { channel } from "./WaveEditor";
import { frequency, pulseTime } from "./pulseUnits";
import type { Complex, Vec3 } from "./quantum";

export const decimal = (v: number) => Math.abs(v)<.0005 ? "0.000" : v.toFixed(3);
function complex({re,im}: Complex) {
  const a = Math.abs(re) < .0005, b = Math.abs(im) < .0005;
  return b ? decimal(re) : (a ? "" : decimal(re)) + (im>0 && !a?"+":"") + decimal(im) + "i";
}
export function Components({ v, field=false }: { v: Vec3; field?: boolean }) {
  return <div className="pulseComponents">{axes.map(k=><span data-axis={k} key={k}>
    <Tex>{channel(k)}</Tex> {field?frequency(v[k]):decimal(v[k])}
  </span>)}</div>;
}

const Curves = memo(function Curves({points, times}: {points:Vec3[]; times?:number[]}) {
  return <svg className="pulseCurves" viewBox="0 0 500 100" preserveAspectRatio="none" aria-hidden="true">
    {axes.map(k=><polyline key={k} data-axis={k} vectorEffect="non-scaling-stroke"
      points={points.map((v,i)=>(500*(times?times[i]:i/(points.length-1))).toFixed(3)+","+(50-48*v[k]).toFixed(3)).join(" ")}
      fill="none" stroke="currentColor" strokeWidth="1.45"/>)}
  </svg>;
});

function Sweep({p,omega}: {p: Pulse; omega: number}) {
  const e = p.ensemble;
  const [choice, set] = useState(e.kind==="offset"?"offset":"scale");
  const [component, select] = useState(2);
  const [index, hover] = useState(0);
  const map = choice==="map", horizontal = choice==="offset" || map;
  const width = map?33:101, height = map?21:1;
  const center = e.kind==="rabi" || e.kind==="global" ? 0 : e.center;
  const scale = e.kind==="offset"?1:e.scale;
  const span = e.distribution==="uniform"?1:3;
  const xAt = (i:number) => center + ((2*i/(width-1))-1)*span*(e.width||Math.PI);
  const yAt = (i:number) => scale + ((2*i/((map?height:width)-1))-1)*span*(e.spread||.2);
  const [points, publish] = useState<Vec3[]>([]);
  // Compute a few rows per frame only when the sweep is visible. Cleanup
  // invalidates unfinished work on the first preview of a new stroke.
  useEffect(()=>{
    const data: Vec3[] = [];
    let raf = requestAnimationFrame(fill);
    publish([]);
    hover(0);
    function fill() {
      const start = performance.now();
      do {
        const i = data.length;
        data.push(response(p, map?yAt(height-1-Math.floor(i/width)):horizontal?scale:yAt(i),
          horizontal?xAt(i%width):center, omega));
      } while (data.length < width*height && performance.now()-start < 5);
      if (data.length < width*height) raf=requestAnimationFrame(fill);
      else publish(data);
    }
    return ()=>cancelAnimationFrame(raf);
  },[p,omega,choice]);
  const x = horizontal?xAt:yAt;
  const tick = (i:number) => horizontal ? frequency(x(i)) : decimal(x(i));
  const point = points[index];
  return <section className="pulseSweep">
    <div className="pulseLine">
      <h3>Final response</h3>
      <select aria-label="Response sweep" value={choice} onChange={e=>set(e.target.value)}>
        <option value="offset">Offset</option>
        <option value="scale">{e.kind==="global"?"Calibration":"Rabi scale"}</option>
        {e.kind==="both" && <option value="map">Both · heatmap</option>}
      </select>
    </div>
    {map && <div className="pulseLine">
      <span>Scale ↑ {decimal(yAt(0))} to {decimal(yAt(height-1))}</span>
      <select aria-label="Heatmap component" value={component} onChange={e=>select(+e.target.value)}>
        <option value="0">x</option><option value="1">y</option><option value="2">z</option>
      </select>
    </div>}
    <div className={map?"pulseMap":"magnetizationPlot"} onPointerMove={e=>{
      const box=e.currentTarget.getBoundingClientRect();
      hover(Math.round(clamp((e.clientX-box.left)/box.width)*(width-1)) +
        width*Math.round(clamp((e.clientY-box.top)/box.height)*(height-1)));
    }}>
      {points.length === width*height && (map ?
        <svg viewBox={"0 0 "+width+" "+height} preserveAspectRatio="none" shapeRendering="crispEdges" role="img" aria-label={"Final magnetization "+channel(component)}>
          {points.map((v,i)=><rect x={i%width} y={Math.floor(i/width)} width={1} height={1} key={i}
            fill={v[component] < 0?"var(--warm)":"var(--cyan)"} opacity={Math.abs(v[component])}/>)}
        </svg> : <Curves points={points}/>)}
    </div>
    <div className="pulseLine"><span>{tick(0)}</span>{horizontal?"Static offset":e.kind==="global"?"Calibration":"Rabi scale"}<span>{tick(width-1)}</span></div>
    {map && <p><span data-axis="1">−1</span> · paper 0 · <span data-axis="0">+1</span></p>}
    <input type="range" min={0} max={width*height-1} value={index} aria-label="Inspect response" onChange={e=>hover(+e.target.value)}/>
    {point && <><p>{horizontal?"Offset ":"Scale "}{tick(index%width)}
      {map && " · Scale "+decimal(yAt(height-1-Math.floor(index/width)))}</p><Components v={point}/></>}
  </section>;
}

type AnalysisProps = {p:Pulse; frame:Moment; inspect?:Spin; focus:number; v:Vec3; b:Vec3;
  lab:boolean; omega:number; trace:Trace; u:number; seek:(u:number)=>void; drawing:boolean};

export function PulseAnalysis({p,frame,inspect,focus,v,b,lab,omega,trace,u,seek,drawing}: AnalysisProps) {
  const ensemble = p.mode==="ensemble", pure = !ensemble || !!inspect;
  const matrix = pure ? unitary(p,u,omega,inspect) : null;
  const amplitudes = matrix && spinor(p,matrix,focus);
  const label = lab ? "Lab" : "Rotating";
  return <div className="pulseAnalysis">
    <section>
      <div className="pulseLine"><h3>{label} frame</h3><span>{pulseTime(frame.time)}</span></div>
      <Hamiltonian/><Equation/>
      <p>{lab?"Total lab field":"Effective rotating field"} <Tex source={String.raw`\mathbf b/(2\pi)`}>b/(2π)</Tex> {ensemble && !inspect && "· nominal"}</p>
      <Components v={b} field/>
      <p>Magnetization · {ensemble ? inspect ? "Member "+(inspect.id+1):"Mean" : p.mode==="single"?"Spin": "Probe "+(focus+1)}</p>
      <Components v={v}/>
      {!trace.limited && <div className="magnetizationPlot">
        <Curves points={trace.paths[focus]} times={trace.times}/>
        <i className="waveCursor" style={{left:u*100+"%"}}/>
        <input aria-label="Scrub magnetization" type="range" min={0} max={1} step="any" value={u}
          onChange={e=>seek(+e.target.value)}/>
      </div>}
      {trace.limited ? <p>Reduce the frequency or duration to see the full time plot.</p> :
        <div className="pulseLine"><span>0</span><span>−1 to +1</span><span>{pulseTime(p.duration)}</span></div>}
    </section>
    {ensemble && <section>
      <h3>Ensemble · {frame.states.length}</h3>
      <Components v={frame.mean}/>
      <p>Mean length {decimal(Math.hypot(...frame.mean))} · Transverse {decimal(Math.hypot(frame.mean[0],frame.mean[1]))}</p>
      {inspect ? <p>Scale {decimal(inspect.scale)} · Offset {frequency(inspect.delta)}</p> :
        <p>Inspect a member to see its amplitudes and unitary.</p>}
    </section>}
    <section>
      <h3>Measurement along <Tex>z</Tex></h3>
      {([0,1] as const).map(k=><div key={k} className="pulseLine">
        <Tex>{k?"|1⟩":"|0⟩"}</Tex>
        {amplitudes && <Tex>{complex(amplitudes[k])}</Tex>}
        <span>{clamp((1+(k?-1:1)*v[2])/2*100,0,100).toFixed(2)}%</span>
      </div>)}
      {matrix && <div className="pulseMatrix">
        <Tex source={"U(t)=\\begin{pmatrix}"+matrix.map(row=>row.map(complex).join("&")).join("\\\\")+"\\end{pmatrix}"}>U(t)</Tex>
      </div>}
    </section>
    {ensemble && !drawing && <Sweep key={p.ensemble.kind} p={p} omega={omega}/>}
  </div>;
}

export function PulseGuide() {
  return <article className="pulseGuide">
    <h3>Draw a field, follow the spin</h3>
    <p>Drag across a row in either direction. The Bloch vector shows the state at the time under your pointer.
      The pale path and open circle predict the rest of the motion and its endpoint. Play follows the draft.
      Replay recalls the last completed run. Pin keeps a dashed reference while you edit.</p>
    <p>In normalized mode each row scales its channel frequency. For example, enter 10 kHz for <Tex>Ω_x/(2π)</Tex>.
      Holding the <Tex>x</Tex> row at 1 for 50 µs gives a resonant <Tex>π</Tex> pulse.
      The spin moves from the north pole through <Tex>+y</Tex> to the south pole. Choose Default pulse to try it.</p>
    <p>Each slice holds all three components constant. Changing a multiplier rescales the whole row.
      Switching field units preserves the physical waveform.</p>
    <div><Tex source={String.raw`\mathbf b(t)=b_x(t)\hat{\mathbf x}+b_y(t)\hat{\mathbf y}+b_z(t)\hat{\mathbf z}`}>b(t) = bₓ(t)x̂ + bᵧ(t)ŷ + b_z(t)ẑ</Tex></div>
    <div><Hamiltonian/></div><div><Equation/></div>
    <p>The signed angle about a constant field is <Tex source={String.raw`-\lvert\mathbf b\rvert\Delta t`}>−|b|Δt</Tex>.
      Pulse control missions use positive rotations in multiples of <Tex>π</Tex>. Each imported drive unit gives −0.5 Hz.</p>
    <h3>Reference frames</h3>
    <p>Edit in the rotating frame. The lab and rotating axes coincide at zero time.
      Enter <LarmorHz/> as a frequency. The equations use angular frequencies, so the simulator multiplies Hz by <Tex>2π</Tex>.</p>
    <div><Tex source={String.raw`\mathbf M_{\mathrm{lab}}(t)=R_z(-\omega_0 t)\mathbf M_{\mathrm{rot}}(t)`}>M_lab(t) = R_z(−ω₀t) M_rot(t)</Tex></div>
    <p>At 10 MHz the lab frame shows 500 revolutions in 50 µs. Only the turns near the playhead are drawn.
      Set <LarmorHz/> to 60 kHz to see a three-turn spiral instead.
      The lab field includes the nominal longitudinal bias. All spins share one reference. Each fixed offset enters once, even in silence.</p>
    <h3>Inspect and compare</h3>
    <p>Choose a probe to isolate it. State match compares final pure states by squared overlap.
      Gate match uses <Tex source={String.raw`|\mathrm{Tr}(V^\dagger U)|/2`}>|Tr(V†U)|/2</Tex> for the full operations. Pinned plots share the fraction of each pulse's duration.</p>
    <p>In Ensemble, Rabi scaling changes only the transverse field. Dots are members, spokes show a sample of the distribution, and the central vector shows their mean.
      Select a member for its own Bloch vector and trace. Extended HUD shows components, probabilities and response scans.</p>
    <h3>Controls</h3>
    <p>Type a number in the displayed unit or include a unit, such as 2 ms or 500 Hz.
      Choose Extended HUD → Edit fields for field units, minimum range, resonance offset and channel switches.</p>
    <p>Use Snap to draw repeatable pulse heights. Select the step beside Snap or enter a custom value.
      A step of 0.25 lets you draw levels such as 0.5 and −0.75 exactly. Faint lines guide your stroke.
      Existing samples stay unchanged until you edit them.</p>
    <p>Focus a waveform and use left and right to move, up and down to edit or Delete to zero a sample.
      Escape cancels a stroke. Ctrl or ⌘ with Z undoes it. Add Shift to redo. Space plays or pauses.
      Edits keep playback running. Animation duration sets the viewing time for a full pass.</p>
    <p>Press F for an enlarged sphere with a read-only waveform inset. Press Esc to return.
      The save icon exports a GIF of the full pulse at the current camera angle.
      Set Animation duration and Loop before exporting. Choose whether to include the waveforms.</p>
  </article>;
}
