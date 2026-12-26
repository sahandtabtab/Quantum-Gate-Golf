import { Tex, prose } from "./Tex";
import { useEffect, useMemo, useRef, useState } from "react";
import { EXPERIMENTS, simulateExperiment, type Experiment } from "./dynamics";
import { blochVector, sequenceStates, smoothstep, stateFromBloch } from "./quantum";
import { Icon } from "./Icon";
import { PAIR_SANDBOX, simulatePair } from "./pairs";
import { View, PairScene } from "./Scene";
import type { Preferences } from "./Tools";
import { useSignal } from "./signal";
import "./showcase.css";

const sequence = ["H", "T", "X", "S", "H", "Z", "T", "Y"];
const probes = [[0,0],[Math.PI/2,0],[Math.PI/2,Math.PI/2]].map(([theta,phi]) =>
  sequenceStates(sequence,stateFromBloch(theta,phi)).map(blochVector));
const bell=simulatePair(PAIR_SANDBOX,["HA","CNOT_AB","ZA"]);
const exhibits = [
  { title: "Three probes", focus: "Unitary motion", duration: 12200, experiment: "", pulses: sequence,
    story: ["Three perpendicular arrows. One circuit.", "Each gate turns all three arrows together.", "Watch the angles between them. They stay at 90°."] },
  { title: "Entanglement", focus: "A Bell pair", duration: 14600, experiment: "pair", pulses: [],
    story: ["A Hadamard gate puts qubit A in a superposition. B stays at the north pole.", "Watch the arrows shrink as CNOT entangles the pair. At full entanglement the X outcomes agree.", "A phase flip on A changes agreement to disagreement in X. The local states stay the same."] },
  { title: "Spin echo", focus: "Static detuning", duration: 10300, experiment: "echo-static", pulses: ["WAIT","X180","WAIT"],
    story: ["401 spins start together. Small frequency differences pull them apart.", "A half-turn about x reverses the order of their phases.", "The faster spins catch up again. The signal returns."] },
  { title: "The hidden sign", focus: "Interference", duration: 11800, experiment: "phase-bright", pulses: ["X180","X180","X180","X180"],
    story: ["A reference arm stays at |0⟩ while the other spin rotates.", "After 360° the arrow returns, but the spinor has changed sign. The dark port lights up.", "Keep turning to 720°. The sign is restored and the bright port fills again."] },
  { title: "Off resonance", focus: "Ensemble control", duration: 11200, experiment: "ensemble-detuning", pulses: ["Y90","X180","Y180","YM90"],
    story: ["One field drives 401 spins with different detunings.", "Each spoke follows one sample of the frequency spread.", "Watch the central spin reach the south pole while its neighbours fall short."] },
];

type Props = Preferences & {
  pair: () => void;
  exit: () => void;
  experiment: (item: Experiment) => void;
  sandbox: (gates:string[]) => void;
};

// The gallery has its own transport. Seeking or looping never launches a
// scored run, reveals a solution in the editor or changes stored progress.
export default function Showcase({exit,experiment,sandbox,options,change,pair}:Props) {
  const [chapter,select]=useState(0);
  const [time,setTime]=useState(0);
  const [playing,play]=useState(true);
  const clock=useRef(0);
  const exhibit=exhibits[chapter];
  const item=EXPERIMENTS.find(exp=>exp.id===exhibit.experiment);
  const run=useMemo(()=>item&&simulateExperiment(item,exhibit.pulses),[item,exhibit]);

  function seek(t:number) {
    clock.current=t;
    setTime(t);
  }
  function jump(i:number) {
    seek(0);
    select((i+exhibits.length)%exhibits.length);
    play(true);
  }
  useEffect(()=>{
    if(!playing) return;
    let previous=performance.now();
    let raf=requestAnimationFrame(tick);
    function tick(now:number) {
      const dt=Math.max(0,Math.min(160,now-previous));
      previous=now;
      const elapsed=clock.current+dt/exhibit.duration;
      if(elapsed>=1) jump(chapter+1);
      else {
        seek(elapsed);
        raf=requestAnimationFrame(tick);
      }
    }
    return ()=>cancelAnimationFrame(raf);
  },[playing,chapter]);
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if(e.repeat||e.altKey||e.ctrlKey||e.metaKey) return;
      if(e.key==="Escape") exit();
      if(e.target instanceof HTMLInputElement) return;
      if(e.key==="ArrowLeft") jump(chapter-1);
      if(e.key==="ArrowRight") jump(chapter+1);
      if(e.code==="Space" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        play(!playing);
      }
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[playing,chapter,exit]);

  const t=Math.min(1,time/.89);
  // Briefly hold on the physically distinct halfway point in the interferometer.
  const progress=item?.mode==="interference" ?
    t<.42?t/.84:t<.59?.5:.5+(t-.59)/.82 : t;
  const frame=run?.at(progress);
  // Pause at maximum entanglement to compare identical local states before
  // and after a single-qubit phase flip.
  const pairTime=t<.56 ? t/.84 : t<.72 ? 2/3 : 2/3+(t-.72)/.84;
  const linked=exhibit.experiment==="pair" ? bell.at(pairTime) : null;
  const turns=t*sequence.length;
  const i=Math.min(Math.floor(turns),sequence.length-1);
  const caption=linked ? (t<.28 ? 0 : t<.72 ? 1 : 2)
    : item?.mode==="echo" ? frame!.gateIndex
    : item?.mode==="interference" ? (t<.42 ? 0 : t<.74 ? 1 : 2)
    : t<.32 ? 0 : t<.7 ? 1 : 2;
  const motion = Math.sin(Math.PI * (turns-i));
  const ports = item?.mode==="interference";
  useSignal(options.sound && playing, ports ? .75 : linked?.concurrence ?? frame?.coherence ?? motion,
    ports ? 2*frame!.probability-1 : Math.sin(t*2*Math.PI));
  const percentage=(p:number)=>(p*100).toFixed(1)+"%";
  return (
    <main className="showcase">
      <header>
        <button className="tool" onClick={exit} aria-label="Close showcase"><Icon name="back" /> Menu</button>
        <span>Qubit Golf &ensp; / &ensp; Showcase</span>
        <div className="row">
          <button className="tool" aria-label={options.sound?"Mute sound":"Enable sound"}
            onClick={()=>change({...options,sound:!options.sound})}>
            <Icon name={options.sound?"sound":"muted"}/>
          </button>
          <button className="quiet" onClick={()=>linked ? pair() : item ? experiment(item) : sandbox(sequence)}>
            {item || linked ? "Try in lab" : "Try in sandbox"} <Icon name="arrow" size={16} />
          </button>
        </div>
      </header>
      <div className={"exhibit"+(linked?" twinExhibit":"")}>
        <div className="exhibitStage">
          {linked ?
            <PairScene run={bell} progress={pairTime} resetView={0} target={null} bases={["X","X"]} orbit={playing} /> :
            item&&run ?
            <View cinematic orbit={playing} mode={item.mode} target={item.target} resetView={0} run={run} progress={progress} /> :
            <View cinematic orbit={playing} presentation replayNonce={0} solved={false} speed={1}
              gateSequence={sequence} keyVectors={probes[0]} probeKeyVectors={probes} gateErrorEpsilon={0}
              reviewStep={i+smoothstep(turns-i)} resetView={0} targetVector={null}
              onGate={()=>{}} onAnimationNearEnd={()=>{}} onAnimationComplete={()=>{}} />}
        </div>
        <section className="exhibitCopy" key={chapter}>
          <small className="eyebrow">0{chapter+1} &nbsp; / &nbsp; {exhibit.focus}</small>
          <h1>{exhibit.title}</h1>
          <p key={caption}>{prose(exhibit.story[caption])}</p>
          <div className="demonstration">
            {frame && (item?.mode==="interference" ?
              <><span>Dark &nbsp;{percentage(1-frame.probability)}</span>Bright &nbsp;{percentage(frame.probability)}</> :
              item?.mode==="echo" ? <>Coherence &nbsp;{percentage(frame.coherence)}</> :
              <>Worst fidelity &nbsp;{percentage(frame.score)}</>)}
            {linked && <><span><Tex>C</Tex> &nbsp;{linked.concurrence.toFixed(2)}</span> <Tex>⟨XX⟩</Tex> &nbsp;{linked.correlations[0].toFixed(2)}</>}
            {!linked && !frame && sequence.map((gate,j)=><b key={j} className={i===j?"on":""}><Tex>{gate}</Tex></b>)}
          </div>
        </section>
      </div>
      <footer>
        <div className="transport">
          <button aria-label="Previous demonstration" onClick={()=>jump(chapter-1)}><Icon name="left" /></button>
          <button aria-label={playing?"Pause showcase":"Play showcase"} onClick={()=>play(!playing)}>
            {playing?<i />:<Icon name="play" size={17} />}
          </button>
          <button aria-label="Next demonstration" onClick={()=>jump(chapter+1)}><Icon name="right" /></button>
          <input aria-label="Showcase timeline" type="range" min={0} max={1} step={.001} value={time}
            onChange={e=>{play(false);seek(Number(e.currentTarget.value));}} />
        </div>
        <nav aria-label="Demonstrations">{exhibits.map((x,k)=><button key={x.title}
          aria-pressed={k===chapter} onClick={()=>jump(k)}>{x.title}</button>)}</nav>
      </footer>
    </main>
  );
}
