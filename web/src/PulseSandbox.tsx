import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Tools, type Preferences } from "./Tools";
import { Tex } from "./Tex";
import { View } from "./Scene";
import { Icon } from "./Icon";
import { MiniWave } from "./MiniWave";
import { arrows, comparePulses, evolvePulse, field, polar, TAU, totalField, tracePulse,
  visibleTrace, type Evolution, type Pulse } from "./pulse";
import { defaultWave, extent, factor, useWaveDraft, type Wave } from "./pulseDraft";
import { EnsembleSettings, Quantity, Settings, SampleTools, SnapPicker, SpinSettings, WaveLibrary } from "./PulseControls";
import { Components, PulseAnalysis, PulseGuide } from "./PulseAnalysis";
import { LarmorHz } from "./PulseMath";
import WaveEditor, { pens, type Pen } from "./WaveEditor";
import { amplitude, pulseTime } from "./pulseUnits";
import type { Vec3 } from "./quantum";
import "./pulse.css";

type Props = Preferences & {
  children: ReactNode; exit: () => void; imported?: Pulse;
};
const modes = {single:"Single spin",probes:"Unitary probes",ensemble:"Ensemble"} as const;
const probeNames = ["|0⟩","|+x⟩","|+y⟩"];
const percentage = (x: number) => (100*x).toFixed(2)+"%";

function useEvolution(wave: Wave, drawing: boolean, inspect: number) {
  const full = useRef<Evolution | undefined>(undefined);
  const prev = useRef<Evolution | undefined>(undefined);
  const subset = drawing && wave.mode==="ensemble" && wave.ensemble.count>25;
  const selected = subset ? inspect : -1;
  const run = useMemo(()=>evolvePulse(wave,subset,subset ? prev.current : full.current,selected),
    [wave,subset,selected]);
  // Never publish caches for interrupted renders.
  useLayoutEffect(()=>{
    prev.current = run;
    if (!subset) full.current = run;
  },[run,subset]);
  return run;
}

export default function PulseSandbox({options,change,exit,children,imported}: Props) {
  const book = useWaveDraft(imported);
  const [preview, setPreview] = useState<Wave>();
  const [penTime, setPenTime] = useState(0);
  const [last, complete] = useState<Wave>();
  const [replay, reviewing] = useState(false);
  const [pin, setPin] = useState<Wave>();
  const [visible, show] = useState([true,true,true]);
  const [selected, select] = useState(0);
  const [pen, tool] = useState<Pen>("Freehand");
  const [snap, snapping] = useState(false);
  const [normalizedStep,setNormalizedStep] = useState(.25);
  const [frequencyStep,setFrequencyStep] = useState<number>();
  const [picking, pick] = useState(false);
  const [focus, isolate] = useState<number>();
  const [enlarged, enlarge] = useState(false);
  const [member, inspect] = useState(-1);
  const [lab, setLab] = useState(false);
  const [resetView, reset] = useState(0);
  const [analysis, showAnalysis] = useState(true);
  const showReadouts = options.extended && analysis;
  const [axis, guide] = useState(false);
  const [arrow, showField] = useState(false);
  const [dialog, opened] = useState(false);
  const [loop, repeat] = useState(false);
  const [animationSeconds, setAnimationSeconds] = useState(4);
  const [playing, play] = useState(false);
  const [paused, pause] = useState(false);
  const [u, position] = useState(0);
  const playhead = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const wave = replay && last ? last : preview ?? book.draft;
  const ensemble = wave.mode==="ensemble", trio = wave.mode==="probes";
  const inspected = ensemble ? Math.min(wave.ensemble.count-1,member) : -1;
  const probe = trio ? focus ?? 0 : inspected>=0 ? 1 : 0;
  const omega = lab ? TAU * wave.hz : 0;
  const run = useEvolution(wave,!!preview,inspected);
  const trace = useMemo(()=>tracePulse(run,omega,inspected),[run,omega,inspected]);
  const reference = useMemo(()=>pin && evolvePulse(pin),[pin]);
  const ghost = useMemo(()=>reference && tracePulse(reference,omega,inspected),[reference,omega,inspected]);
  const comparison = useMemo(()=>pin && !ensemble && pin.mode!=="ensemble" ?
    comparePulses(wave,pin,omega,probe):undefined,[pin,wave,omega,probe,ensemble]);
  const frame = run.at(u,omega);
  const spin = run.spins.find(s=>s.id===inspected);
  const b = totalField(field(wave,frame.index,spin),omega,frame.time);
  // Keep the amplitude scale fixed throughout a stroke, even when
  // painting over the tallest sample. Direct mode stores steps in rad/s.
  const extentBeforeStroke = extent(preview ? book.draft : wave,pin);
  const base = wave.normalized ? 1 : TAU * 10 ** Math.floor(Math.log10(extentBeforeStroke/TAU));
  const interval = wave.normalized ? normalizedStep : frequencyStep ?? base*.25;
  const step = snap ? interval : 0;
  const range = Math.max(extentBeforeStroke,step);
  const plot = {fields:wave.fields,pin:pin?.fields,visible,enabled:wave.enabled,duration:wave.duration,
    scales:[0,1,2].map(k=>range*factor(wave,k))};
  // Sample the exact same evolution for the live figure and every GIF frame.
  function sceneAt(t:number,moment=run.at(t,omega),fieldNow=totalField(field(wave,moment.index,spin),omega,moment.time)) {
    const magnitude = Math.hypot(...fieldNow);
    const direction = magnitude > 1e-10 ? fieldNow.map(v=>v/magnitude) as Vec3 : undefined;
    const vector = direction?.map(x=>x*.95*magnitude/Math.max(trace.peak,magnitude)) as Vec3 | undefined;
    return {resetView,pulse:visibleTrace(trace,run,omega,inspected,t),
      pinned:reference && ghost && visibleTrace(ghost,reference,omega,inspected,t),
      vectors:arrows(run,moment,inspected),guideAxis:axis?direction:undefined,
      fieldVector:arrow?vector:undefined,cloud:ensemble?moment.states:undefined,
      progress:t,focus:trio?focus:undefined};
  }
  const scene=sceneAt(u,frame,b);
  const vectors=scene.vectors;
  const snapHint = "Draw repeatable pulse heights by rounding to steps of "+amplitude(interval,wave.normalized)+
    ". Choose the step next to Snap when enabled.";
  function move(t: number) {
    playhead.current = t;
    position(t);
  }
  function seek(t: number, k=selected) {
    play(false); pause(t>0 && t<1);
    move(t);
    select(k);
  }
  function toggle() {
    if (playing) { play(false); pause(true); return; }
    if (!paused || u===1) move(0);
    pause(false); play(true); pick(false);
  }
  function edit(updates: Partial<Wave>) {
    reviewing(false); pick(false);
    setPreview(undefined);
    book.commit({...book.draft,...updates});
  }
  function adjust(k:number,i:number,value:number) {
    const fields = [...wave.fields];
    fields[i] = [...fields[i]];
    fields[i][k] = value;
    edit({fields});
    if (!playing) move((i+.5)/fields.length);
    select(k);
  }
  function draw(next:Wave,t:number,k:number,done:boolean) {
    if (done) edit(next);
    else { setPreview(next); setPenTime(t); }
    select(k);
    if (!playing) move(t);
  }
  function history(redo=false) {
    if (preview || replay) return;
    pick(false);
    book.undo(redo);
  }
  function pinWave() {
    if (pin) setPin(undefined);
    else setPin(wave);
  }
  function toggleHUD() { showAnalysis(true); change({...options,extended:!options.extended}); }
  function toggleFocus() { pick(false); enlarge(!enlarged); }

  // Read the latest experiment without restarting the clock on every edit.
  // Only publish a committed waveform for Replay, never a partial pen stroke.
  const advance = useEffectEvent((dt: number) => {
    const next = playhead.current + dt/animationSeconds;
    if (next >= 1) {
      if (!replay) complete(book.draft);
      if (!loop) { move(1); play(false); pause(false); return false; }
    }
    move(next%1);
    return true;
  });
  useEffect(()=>{
    if (!playing || dialog) return;
    let before = performance.now();
    let raf = requestAnimationFrame(tick);
    function tick(now: number) {
      const dt = Math.max(0,now-before)/1000;
      before = now;
      if (advance(dt)) raf = requestAnimationFrame(tick);
    }
    return ()=>cancelAnimationFrame(raf);
  },[playing,dialog]);
  useEffect(()=>{
    function key(e: KeyboardEvent) {
      if (dialog || e.defaultPrevented || e.repeat || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key==="Escape") pick(false);
      if (preview) return;
      if (e.key==="Escape" && enlarged) { enlarge(false); return; }
      if (!e.ctrlKey && !e.metaKey && e.key.toLowerCase()==="f") { toggleFocus(); return; }
      if (enlarged) {
        if (e.code==="Space" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); toggle(); }
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        if (["z","y"].includes(e.key.toLowerCase())) {e.preventDefault();history(e.shiftKey||e.key.toLowerCase()==="y");}
      } else if (e.code==="Space" && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLElement && e.target.tagName==="SUMMARY")) {
        e.preventDefault(); toggle();
      } else if (e.key.toLowerCase()==="i") toggleHUD();
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  });

  return <main className={"lab pulseLab"+(enlarged?" pulseFocus":"")}>
    <header className="labHeader">
      <button className="labBack" aria-label={imported?"Back to Pulse control":"Main menu"} onClick={exit}>
        <Icon name="back"/>{imported?"Pulse control":"Sandbox"}
      </button>
      {children}
      <div className="row pulseTools">
        <button className="tool" aria-label={options.extended?"Simple HUD":"Extended HUD"} onClick={toggleHUD}>
          <Icon name="panel" size={17}/><span>{options.extended?"Simple":"Extended"} HUD</span>
        </button>
        <Tools compact hideRunSpeed options={options} change={change} onDialog={opened} guide={{title:"Pulse sandbox",content:<PulseGuide/>}}/>
      </div>
    </header>
    <div className="pulseBench">
      <div className="pulseStage" ref={stage}>
        <div className="frameBar">
          <div className="pulseTabs" role="group" aria-label="Reference frame">
            <button aria-pressed={!lab} onClick={()=>setLab(false)}>Rotating frame</button>
            <button aria-pressed={lab} onClick={()=>setLab(true)}>Lab frame</button>
          </div>
          {lab && <small className="polarizationNote">Circularly polarized field</small>}
          <label className="larmor"><LarmorHz/>
            <Quantity name="ω₀/(2π)" value={wave.hz} unit="Hz" set={hz=>{
              if (replay) reviewing(false);
              book.commit({...book.draft,hz});
            }}/>
          </label>
        </div>
        <div className="pulseViewport">
          <View {...scene} movie={preview?undefined:{name:"pulse",seconds:animationSeconds,loop,at:sceneAt,plot,focus:enlarged}}
            picking={picking?"state":null} onPick={v=>{
              const [theta,phi] = polar(v);
              edit({theta:theta*360/TAU,phi:phi*360/TAU});
              if (!playing) move(0);
            }}/>
          <div className="pulseLegend">
            <span>{ensemble? "Mean · "+run.spins.length:trio?"Probes":"Spin"}</span>
            <span>Final</span>
            {arrow && <span className="fieldKey">Field</span>}
            {spin && <span data-axis="1">#{spin.id+1}</span>}
            {pin && <span className="pinKey">Pinned</span>}
          </div>
          <button className="labOrbit" aria-label="Reset view" onClick={()=>reset(resetView+1)}><Icon name="orbit"/></button>
          {trio && <div className="pulseProbes">
            {probeNames.map((name,i)=><button key={i} data-axis={i} aria-pressed={focus===i}
              title="Isolate probe" onClick={()=>isolate(focus===i?undefined:i)}><Tex>{name}</Tex></button>)}
          </div>}
          {options.extended && !enlarged && <Components v={vectors[probe]}/>}
          {enlarged && visible.some(Boolean) && <MiniWave u={u} plot={plot}/>}
          <div className="focusActions">
            {enlarged && <button aria-label={playing?"Pause":paused?"Resume":"Play"} title="Play or pause (Space)" onClick={toggle}>
              <Icon name={playing?"pause":"play"} size={15}/>
            </button>}
            <button aria-label={enlarged?"Exit focus mode":"Focus mode"} disabled={!!preview}
              title={enlarged?"Exit focus mode (Esc)":"Focus mode (F)"} onClick={e=>{toggleFocus();e.currentTarget.blur();}}>
              <Icon name={enlarged?"collapse":"expand"} size={18}/>
            </button>
          </div>
          {picking && <span className="pickNote">Tap the sphere to set the initial spin</span>}
        </div>
        {(trace.limited || ghost?.limited || comparison || pin || replay) && <div className="pulseCompare">
          {replay && <button className="pulseLink" onClick={()=>{ reviewing(false); play(false); seek(0); }}>Back to draft</button>}
          {(trace.limited || ghost?.limited) && <span>Dense path · showing nearby turns</span>}
          {comparison && <><span>State match {percentage(comparison.state)}</span><span>Gate match {percentage(comparison.gate)}</span></>}
          {pin && <span>Pin · {pulseTime(pin.duration)}</span>}
        </div>}
        <section className="pulseDesk" aria-label="Rotating frame waveform">
          <div className="penBar">
            <div className="pulseTabs" role="group" aria-label="Drawing tools">
              {pens.map(name=><button key={name} aria-pressed={pen===name} onClick={()=>tool(name)}>{name}</button>)}
            </div>
            <div className="pulseGuides">
              <div className="snapControl" inert={!!preview}>
                <label title={snapHint}><input type="checkbox" title={snapHint} aria-description={snapHint}
                  checked={snap} onChange={e=>snapping(e.target.checked)}/> Snap</label>
                {snap && <SnapPicker key={String(wave.normalized)} step={step} base={base} normalized={wave.normalized}
                  choose={wave.normalized?setNormalizedStep:setFrequencyStep}/>}
              </div>
              <label><input type="checkbox" checked={arrow} onChange={e=>showField(e.target.checked)}/> Field vector</label>
              <label><input type="checkbox" checked={axis} onChange={e=>guide(e.target.checked)}/> Rotation axis</label>
            </div>
            <div className="row">
              <button aria-label="Undo" title="Undo" disabled={!!preview||replay||!book.canUndo} onClick={()=>history()}><Icon name="undo" size={16}/></button>
              <button aria-label="Redo" title="Redo" disabled={!!preview||replay||!book.canRedo} onClick={()=>history(true)}><Icon name="redo" size={16}/></button>
              <button aria-label="Clear all channels" title="Clear all channels" disabled={replay||!!preview}
                onClick={()=>edit({fields:wave.fields.map(()=>[0,0,0])})}><Icon name="reset" size={16}/></button>
            </div>
            <button className="pulseLink pinWave" aria-pressed={!!pin} onClick={pinWave} disabled={!!preview}>
              <Icon name="flag" size={15}/>{pin?"Unpin":"Pin waveform"}
            </button>
          </div>
          <div className="pulseUnits"><span><span className="unitsPrefix">Rotating frame · </span>±{amplitude(range,wave.normalized)}{wave.normalized?" normalized":""}</span>
            <button className="waveJump" onClick={()=>panel.current?.scrollIntoView({block:"start"})}>
              {showReadouts?"Analysis":"Controls"} <Icon name="settings" size={14}/>
            </button>
            <span>Sample {frame.index+1} / {wave.fields.length}</span>
          </div>
          <WaveEditor wave={wave} pin={pin} u={preview ? penTime : u} pen={pen} step={step} range={range} drawing={!!preview}
            visible={visible} selected={selected}
            locked={replay} draw={draw} cancel={()=>setPreview(undefined)} seek={seek} adjust={adjust}/>
          <div className="pulseTime">
            <span>0</span>
            <div>
              <input type="range" aria-label="Scrub pulse" min={0} max={1} step="any" value={u}
                aria-valuetext={pulseTime(frame.time)+" of "+pulseTime(wave.duration)} onChange={e=>seek(+e.target.value)}/>
              <i className="waveCursor" style={{left:u*100+"%"}}/>
            </div>
            <span>{pulseTime(wave.duration)}</span>
          </div>
          <div className="pulseTransport">
            <button className="primaryButton" disabled={!!preview} onClick={toggle}>
              <Icon name={playing?"pause":"play"} size={14}/>{playing?"Pause":paused?"Resume":"Play"}
            </button>
            <button aria-label="Replay" title="Replay last completed pulse" disabled={!last||!!preview} onClick={()=>{
              reviewing(true); move(0); play(true); pause(false); pick(false);
            }}><Icon name="replay" size={17}/><span>Replay</span></button>
            <output><Tex>t</Tex> = {pulseTime(frame.time)}</output>
            <label><input type="checkbox" checked={loop} onChange={e=>repeat(e.target.checked)}/> Loop</label>
            <label className="animationDuration" title="Viewing time for one full pass. The physical pulse stays the same.">
              <span>Animation<span> duration</span></span>
              <Quantity name="Animation duration" unit="s" value={animationSeconds} min={.01} max={3600}
                set={setAnimationSeconds}/>
            </label>
          </div>
        </section>
      </div>
      <aside ref={panel} className="pulsePanel">
        <div className="pulseLine pulsePanelTitle">
          <h1>Pulse sandbox</h1>
          {options.extended && <button className="pulseLink" onClick={()=>showAnalysis(!analysis)}>
            {analysis?"Edit fields":"Analysis"}<Icon name="right" size={15}/>
          </button>}
        </div>
        {imported && <p>Copied from Pulse control. Each drive unit corresponds to −0.5 Hz.</p>}
        <p>Draw the waveforms on the plot and see the resulting trajectory.</p>
        {book.storageError && <p role="alert">Storage unavailable. Changes are in memory only.</p>}
        <fieldset disabled={replay || !!preview}>
          <div className="pulseTabs" role="group" aria-label="Pulse exploration">
            {(Object.keys(modes) as Wave["mode"][]).map(mode=><button key={mode} aria-label={mode==="probes"?"Unitary probes exploration":undefined}
              aria-pressed={wave.mode===mode} onClick={()=>{edit({mode});isolate(undefined);inspect(-1);}}>
              {modes[mode]}</button>)}
          </div>
          <div hidden={showReadouts}>
            <SpinSettings wave={wave} edit={edit} picking={picking} pick={()=>{
              pick(!picking); if (!playing) move(0);
              stage.current?.scrollIntoView({block:"start"});
            }}/>
            <Settings wave={wave} edit={edit} extended={options.extended} visible={visible} show={show} restore={()=>{
              edit(defaultWave()); if (!playing) move(0); show([true,true,true]); select(0); isolate(undefined); inspect(-1);
            }}/>
            <EnsembleSettings wave={wave} edit={edit} inspect={inspected} inspectSpin={inspect}/>
            <SampleTools wave={wave} edit={edit} selected={selected} u={u} seek={seek} adjust={adjust}/>
            <WaveLibrary book={book} load={saved=>{edit(saved);if (!playing) move(0);}}/>
          </div>
        </fieldset>
        {showReadouts && <PulseAnalysis p={wave} frame={frame} inspect={spin} focus={probe} v={vectors[probe]} b={b}
          lab={lab} omega={omega} trace={trace} u={u} seek={seek} drawing={!!preview}/>}
      </aside>
    </div>
  </main>;
}
