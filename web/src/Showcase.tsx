import { Tex, prose } from "./Tex";
import { useEffect, useMemo, useRef, useState } from "react";
import { EXPERIMENTS, simulateExperiment, type ExperimentMode } from "./dynamics";
import { blochVector, sequenceStates, smoothstep, stateFromBloch } from "./quantum";
import { Icon } from "./Icon";
import { PAIR_SANDBOX, simulatePair } from "./pairs";
import { View, PairScene, type SceneModel } from "./Scene";
import { ThemeToggle, type Preferences } from "./Tools";
import { useSignal } from "./signal";
import { evolvePulse, initialPulse, shape, TAU, tracePulse } from "./pulse";
import "./showcase.css";

const sequence = ["H", "T", "X", "S", "H", "Z", "T", "Y"];
const probes = [[0,0],[Math.PI/2,0],[Math.PI/2,Math.PI/2]].map(([theta,phi]) =>
  sequenceStates(sequence,stateFromBloch(theta,phi)).map(blochVector));
const bell=simulatePair(PAIR_SANDBOX,["HA","CNOT_AB","ZA"]);
// At 10 MHz this 1.5 µs inversion shows 15 resolved lab-frame turns.
const duration = 1.5e-6;
const inversion = evolvePulse({...initialPulse(), duration, fields: shape("Raised cosine", 256, duration)});
const labOmega = TAU * inversion.pulse.hz;
const rotation = tracePulse(inversion,0);
const spiral = tracePulse(inversion,labOmega);
const pulsePlot = {fields:inversion.pulse.fields,visible:[true,false,false],scales:[TAU/duration],duration};
const raisedCosine = inversion.pulse.fields.map(([x],i) => (i+.5) + "," + (38-35*x*duration/TAU)).join(" ");

function pulseAt(time:number) {
  const lab = time >= .51;
  const u = Math.min(1, Math.max(0, lab ? (time-.55)/.37 : (time-.15)/.30));
  const frame = inversion.at(u,lab ? labOmega : 0);
  return {cinematic:true,orbit:false,resetView:0,pulse:lab?spiral:rotation,vectors:frame.states,progress:u};
}

function pulseExhibit(time: number, u:number) {
  const lab = time >= .51;
  const drawn = Math.min(1,time/.145);
  const name = lab ? "Lab frame" : "Rotating frame";
  const readout = <div className="demonstration pulseDemo">
    <div>Pulse sandbox &ensp;·&ensp; {name}</div>
    <div className="demoWave">
      <Tex>b_x(t)</Tex>
      <svg viewBox="0 0 256 40" preserveAspectRatio="none" aria-label="Raised cosine pulse">
        <path stroke="currentColor" d="M0 38H256" opacity=".35"/>
        <polyline stroke="currentColor" strokeWidth="1.6" fill="none" points={raisedCosine}
          style={{clipPath:"inset(0 " + (100-100*drawn) + "% 0 0)"}}/>
        <path stroke="var(--ink)" d={"M"+256*(drawn<1?drawn:u)+" 0v40"}/>
      </svg>
    </div>
  </div>;
  const story = time < .15
    ? <>Draw a raised cosine. Its area is <Tex>π</Tex>.</>
    : lab ? <>In the lab frame, the same inversion winds many times around <Tex>+z</Tex>.</>
    : <>A positive <Tex>b_x</Tex> tips the spin toward <Tex>+y</Tex>, then down to <Tex>|1⟩</Tex>.</>;
  return {readout,story};
}

const exhibits = [
  { title: "Three probes", focus: "Unitary motion", duration: 12200, experiment: "", pulses: sequence,
    story: ["Three states. One circuit.", "Each gate turns all three states together.", "The three Bloch vectors stay 90° apart."] },
  { title: "Entanglement", focus: "A Bell pair", duration: 14600, experiment: "pair", pulses: [],
    story: ["A Hadamard gate puts qubit A in a superposition. B stays at the north pole.", "Watch the Bloch vectors shrink as CNOT entangles the pair. At full entanglement the X outcomes agree.", "A phase flip on A changes agreement to disagreement in X. The local states stay the same."] },
  { title: "Sketch a waveform. See the evolution", focus: "Pulse sandbox", duration: 14500, experiment: "pulse", pulses: [], story: [] },
  { title: "Spin echo", focus: "Static detuning", duration: 10300, experiment: "echo-static", pulses: ["WAIT","X180","WAIT"],
    story: ["401 spins start together. Small frequency differences pull them apart.", "A half-turn about x reverses the order of their phases.", "The faster spins catch up again. The signal returns."] },
  // Show both turns, then let players try the first turn in the matching mission.
  { title: "The hidden sign", focus: "Interference", duration: 11800, experiment: "phase-bright", mission: "phase-dark", pulses: ["X180","X180","X180","X180"],
    story: ["The input splits into two paths. One keeps the spin at |0⟩. The sphere shows the spin on the other path.", "After 360° the Bloch vector returns, but the spinor has changed sign. The dark port lights up.", "Keep turning to 720°. The sign is restored and the bright port fills again."] },
  { title: "Off resonance", focus: "Ensemble control", duration: 11200, experiment: "ensemble-detuning", pulses: ["Y90","X180","Y180","YM90"],
    story: ["One field drives 401 spins with different detunings.", "Each spoke follows one sample of the frequency spread.", "Watch the central spin reach the south pole while its neighbours fall short."] },
];

type Activities = {
  lab: (mode: ExperimentMode | "pairs", id: string) => void;
  sandbox: (gates: string[]) => void;
  pulse: () => void;
};

// The menu and full player sample the same unitary or experiment at the
// same instant. Only the full player owns audio and keyboard shortcuts.
function useExhibit(chapter: number, time: number, playing: boolean, activities: Activities, exportable=false) {
  const exhibit=exhibits[chapter];
  const item=EXPERIMENTS.find(exp=>exp.id===exhibit.experiment);
  function launch() {
    if (item) return activities.lab(item.mode, exhibit.mission ?? item.id);
    if (exhibit.experiment==="pair") return activities.lab("pairs","pair-bell");
    if (exhibit.experiment==="pulse") return activities.pulse();
    activities.sandbox(sequence);
  }
  const title = <button className="exhibitTitle" onClick={launch} aria-label={"Play "+exhibit.title}
    title={item || exhibit.experiment==="pair" ? "Try in lab" : "Try in sandbox"}>{exhibit.title}</button>;
  const run=useMemo(()=>item&&simulateExperiment(item,exhibit.pulses),[item,exhibit]);
  function at(time:number):SceneModel {
    const t=Math.min(1,time/.89);
    if (exhibit.experiment==="pulse") return pulseAt(time);
    if (exhibit.experiment==="pair") {
      // Hold at maximum entanglement before the phase flip.
      const progress=t<.56 ? t/.84 : t<.72 ? 2/3 : 2/3+(t-.72)/.84;
      return {run:bell,progress,resetView:0,target:null,bases:["X","X"],orbit:playing};
    }
    if (item && run) {
      const progress=item.mode==="interference" ? t<.42?t/.84:t<.59?.5:.5+(t-.59)/.82 : t;
      return {cinematic:true,orbit:playing,mode:item.mode,target:item.target,resetView:0,run,progress};
    }
    const turns=t*sequence.length, i=Math.min(Math.floor(turns),sequence.length-1);
    return {cinematic:true,orbit:playing,replayNonce:0,solved:false,speed:1,
      gateSequence:sequence,keyVectors:probes[0],probeKeyVectors:probes,gateErrorEpsilon:0,
      reviewStep:i+smoothstep(turns-i),resetView:0,targetVector:null,
      onGate:()=>{},onAnimationNearEnd:()=>{},onAnimationComplete:()=>{}};
  }
  const model=at(time);
  const movie=exportable?{name:"showcase-"+(chapter+1),seconds:exhibit.duration/1000,at,
    plot:"pulse" in model?pulsePlot:undefined}:undefined;
  const scene="bases" in model ? <PairScene {...model} movie={movie}/> : <View {...model} movie={movie}/>;
  const t=Math.min(1,time/.89);
  const frame="run" in model ? run?.at(model.progress) : undefined;
  const linked="bases" in model ? bell.at(model.progress) : null;
  const turns=t*sequence.length;
  const i=Math.min(Math.floor(turns),sequence.length-1);
  const caption=linked ? (t<.28 ? 0 : t<.72 ? 1 : 2)
    : item?.mode==="echo" ? frame!.gateIndex
    : item?.mode==="interference" ? (t<.42 ? 0 : t<.74 ? 1 : 2)
    : t<.32 ? 0 : t<.7 ? 1 : 2;
  const motion = Math.sin(Math.PI * (turns-i));
  const ports = item?.mode==="interference";
  const percentage=(p:number)=>(p*100).toFixed(1)+"%";
  const readout = <div className="demonstration">
    {frame && (item?.mode==="interference" ?
      <><span>Dark &nbsp;{percentage(1-frame.probability)}</span>Bright &nbsp;{percentage(frame.probability)}</> :
      item?.mode==="echo" ? <>Coherence &nbsp;{percentage(frame.coherence)}</> :
      <>Worst fidelity &nbsp;{percentage(frame.score)}</>)}
    {linked && <><span><Tex>C</Tex> &nbsp;{linked.concurrence.toFixed(2)}</span> <Tex>⟨XX⟩</Tex> &nbsp;{linked.correlations[0].toFixed(2)}</>}
    {!linked && !frame && sequence.map((gate,j)=><b key={j} className={i===j?"on":""}><Tex>{gate}</Tex></b>)}
  </div>;
  const pulse = "pulse" in model ? pulseExhibit(time,model.progress) : undefined;
  return {exhibit,item,linked,scene,title,launch,readout:pulse?.readout ?? readout,
    caption,story:pulse?.story ?? prose(exhibit.story[caption]),ports,frame,motion,t};
}

export function MenuShowcase({chapter,select,activities}: {chapter:number;select:(i:number)=>void;activities:Activities}) {
  const [time,setTime]=useState(.215);
  const clock=useRef(time);
  const [playing,play]=useState(()=>!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const {scene,readout,exhibit,story,title}=useExhibit(chapter,time,playing,activities);

  function jump(next:number) {
    const index = (next+exhibits.length)%exhibits.length;
    clock.current=exhibits[index].experiment==="pulse" ? (playing ? 0 : .8) : .08;
    setTime(clock.current);
    select(index);
  }
  useEffect(()=>{
    if (!playing) return;
    let previous=performance.now();
    let raf=requestAnimationFrame(tick);
    function tick(now:number) {
      const dt=Math.max(0, Math.min(100,now-previous));
      previous=now;
      if (!document.hidden && !document.querySelector("dialog[open]")) {
        clock.current+=dt/exhibit.duration;
        if (clock.current>=1) {
          jump(chapter+1);
          return;
        }
        setTime(clock.current);
      }
      raf=requestAnimationFrame(tick);
    }
    return ()=>cancelAnimationFrame(raf);
  },[playing,chapter]);

  return (
    <section className="resonator homeShow" aria-label="Live showcase">
      <div className="homeStage">{scene}</div>
      <div className="homeCaption">
        <div className="row">
          <button aria-label="Previous preview" onClick={()=>jump(chapter-1)}><Icon name="left" size={16}/></button>
          <button className="previewPlay" aria-label={playing?"Pause preview":"Play preview"} onClick={()=>play(!playing)}>
            <Icon name={playing?"pause":"play"} size={16}/>
          </button>
          {title}
          <button aria-label="Next preview" onClick={()=>jump(chapter+1)}><Icon name="right" size={16}/></button>
        </div>
        {readout}
        <p>{story}</p>
      </div>
    </section>
  );
}

type Props = Preferences & {
  initialChapter: number;
  activities: Activities;
  exit: () => void;
};

// The gallery has its own transport. Seeking or looping never launches a
// scored run, reveals a solution in the editor or changes stored progress.
export default function Showcase({exit,activities,options,change,initialChapter}:Props) {
  const [chapter,select]=useState(initialChapter);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [time,setTime]=useState(reduced && exhibits[initialChapter].experiment === "pulse" ? .8 : 0);
  const [playing,play]=useState(!reduced);
  const clock=useRef(time);
  const {exhibit,item,linked,scene,title,launch,readout,caption,story,ports,frame,motion,t}=useExhibit(chapter,time,playing,activities,true);


  function seek(t:number) {
    clock.current=t;
    setTime(t);
  }
  function jump(i:number) {
    seek(0);
    select((i+exhibits.length)%exhibits.length);
    play(!reduced);
  }
  useEffect(()=>{
    if(!playing) return;
    let previous=performance.now();
    let raf=requestAnimationFrame(tick);
    function tick(now:number) {
      const dt=Math.max(0,Math.min(160,now-previous));
      previous=now;
      if (document.querySelector(".gifDialog[open]")) { raf=requestAnimationFrame(tick); return; }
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

  useSignal(options.sound && playing, ports ? .75 : linked?.concurrence ?? frame?.coherence ?? motion,
    ports ? 2*frame!.probability-1 : Math.sin(t*2*Math.PI));
  return (
    <main className="showcase">
      <header>
        <button className="tool" onClick={exit} aria-label="Close showcase"><Icon name="back" /> Menu</button>
        <span>Qubit Golf &ensp; / &ensp; Showcase</span>
        <div className="row">
          <ThemeToggle options={options} change={change} />
          <button className="tool" aria-label={options.sound?"Mute sound":"Enable sound"}
            onClick={()=>change({...options,sound:!options.sound})}>
            <Icon name={options.sound?"sound":"muted"}/>
          </button>
          {exhibit.experiment !== "pulse" && <button className="quiet" onClick={launch}>
            {item || linked ? "Try in lab" : "Try in sandbox"} <Icon name="arrow" size={16} />
          </button>}
        </div>
      </header>
      <div className={"exhibit"+(linked?" twinExhibit":"")}>
        <div className="exhibitStage">
          {scene}
        </div>
        <section className="exhibitCopy" key={chapter}>
          <small className="eyebrow">0{chapter+1} &nbsp; / &nbsp; {exhibit.focus}</small>
          <h1 aria-label={exhibit.title}>{title}</h1>
          <p key={caption}>{story}</p>
          {readout}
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
        <nav aria-label="Demonstrations">{exhibits.map((x,k)=><button key={x.title} data-exhibit={x.experiment}
          aria-pressed={k===chapter} onClick={()=>jump(k)}>{x.title}</button>)}</nav>
      </footer>
    </main>
  );
}
