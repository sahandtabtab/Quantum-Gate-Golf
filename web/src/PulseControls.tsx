import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { Tex } from "./Tex";
import { axes, clamp, presets, resample, shape, TAU, type Preset } from "./pulse";
import { factor, representation, setMultiplier, type Wave, type useWaveDraft } from "./pulseDraft";
import { B, channel } from "./WaveEditor";
import { amplitude, parseQuantity, pulseTime, quantity, type Unit } from "./pulseUnits";
import type { Vec3 } from "./quantum";

type NumericProps = {
  name: string; value: number; set: (n: number) => void;
  min?: number; max?: number; integer?: boolean;
};
// A typed decimal (including incomplete signs and exponents) commits once.
function Numeric({ name, value, set, min=-1e6, max=1e6, integer=false }: NumericProps) {
  const [text, type] = useState<string>();
  return <input type="number" step={integer ? 1 : "any"} aria-label={name} min={min} max={max}
    title={String(value)} value={text ?? Number(value.toPrecision(7))}
    onChange={e=>type(e.target.value)} onKeyDown={e=>{
      if (e.key === "Enter") e.currentTarget.blur();
      if (e.key === "Escape") { e.currentTarget.value = ""; e.currentTarget.blur(); }
    }}
    onBlur={e=>{
      const x = e.currentTarget.valueAsNumber;
      type(undefined);
      if (text === undefined || !Number.isFinite(x)) return;
      const next = clamp(integer ? Math.round(x) : x, min, max);
      if (next !== value) set(next);
    }} />;
}

export function Quantity({name,value,set,unit,min=-1e9,max=1e9}:NumericProps & {unit:Unit}) {
  const [text,type] = useState<string>();
  const display = quantity(value,unit,12);
  const hint = unit==="Hz" ? "Hz, kHz or MHz" : "s, ms or µs";
  const parsed = text===undefined ? value : parseQuantity(text,unit,value);
  const valid = parsed!==undefined && parsed>=min && parsed<=max;
  return <input className="pulseQuantity" type="text" aria-label={name} spellCheck={false}
    title={"Enter a number in the displayed unit or include a unit ("+hint+")."}
    value={text ?? display} aria-invalid={!valid}
    onFocus={e=>e.currentTarget.select()}
    onChange={e=>{e.currentTarget.setCustomValidity(""); type(e.target.value);}}
    onKeyDown={e=>{
      if (e.key==="Escape") { e.currentTarget.setCustomValidity(""); type(undefined); }
      if (e.key!=="Enter") return;
      if (valid) e.currentTarget.blur();
      else {
        e.currentTarget.setCustomValidity("Enter a value between "+quantity(min,unit)+" and "+quantity(max,unit)+".");
        e.currentTarget.reportValidity();
      }
    }}
    onBlur={e=>{
      e.currentTarget.setCustomValidity("");
      type(undefined);
      if (valid && text!==undefined && text!==display && parsed!==value) set(parsed);
    }}/>;
}

// Stored samples, offsets and ranges keep their angular units for simulation.
function Frequency({value,set,...props}:NumericProps) {
  return <Quantity {...props} unit="Hz" value={value/TAU} set={hz=>set(hz*TAU)}/>;
}

export function SnapPicker({step,base,normalized,choose}: {
  step:number; base:number; normalized:boolean; choose:(step:number)=>void;
}) {
  const [open,show] = useState(false);
  const [text,setText] = useState("");
  const host = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const format = (value:number)=>amplitude(value,normalized);
  const custom = normalized ? Number(text) : parseQuantity(text,"Hz",0);
  const valid = custom!==undefined && custom>=1e-9 && custom<=(normalized?1e6:1e9);

  useEffect(()=>{
    if (!open) return;
    function dismiss(e:Event) {
      if (!host.current?.contains(e.target as Node)) show(false);
    }
    document.addEventListener("pointerdown",dismiss);
    document.addEventListener("focusin",dismiss);
    return ()=>{
      document.removeEventListener("pointerdown",dismiss);
      document.removeEventListener("focusin",dismiss);
    };
  },[open]);
  function close() {
    show(false);
    trigger.current?.focus({preventScroll:true});
  }
  function apply(value:number) {
    choose(value);
    close();
  }
  return <div className="snapPicker" ref={host} onKeyDown={e=>{
    if (open && e.key==="Escape") { e.stopPropagation(); close(); }
  }}>
    <button ref={trigger} className="pulseLink" aria-label={"Snap interval: "+format(step)}
      aria-expanded={open} title={"Change the amplitude step ("+format(step)+")"} onClick={()=>{setText("");show(!open);}}>
      <span>{format(step)}</span><Icon name="right" size={12}/>
    </button>
    {open && <form aria-label="Snap interval" onSubmit={e=>{
      e.preventDefault();
      if (valid) apply(normalized?custom:custom*TAU);
    }}>
      <strong>Amplitude step</strong>
      <div className="pulseChips">
        {[.1,.25,.5].map(f=>{
          const v = base*f;
          return <button key={f} type="button" aria-pressed={Math.abs(step/v-1)<1e-12}
            onClick={()=>apply(v)}>{format(v)}</button>;
        })}
      </div>
      <div className="pulseLine">
        <input type="text" aria-label="Custom snap interval" spellCheck={false}
          placeholder={normalized?"Custom step":"Custom step (Hz)"} value={text}
          onChange={e=>setText(e.target.value)} aria-invalid={!!text && !valid}/>
        <button className="pulseLink" disabled={!valid}>Set</button>
      </div>
    </form>}
  </div>;
}

type Change = (updates: Partial<Wave>) => void;
type Panel = { wave: Wave; edit: Change };
const states = [["|0⟩",0,0],["|1⟩",180,0],["|+x⟩",90,0],["|+y⟩",90,90]] as const;

export function SpinSettings({wave:p, edit, picking, pick}: Panel & {
  picking: boolean; pick: () => void;
}) {
  if (p.mode==="probes") return null;
  return <section>
      <div className="pulseLine">
        <h3>Initial state</h3>
        <button className="pulseLink" aria-pressed={picking} onClick={pick}>
          <Icon name="aim" size={16}/>{picking ? "Cancel pick" : "Pick on sphere"}
        </button>
      </div>
      <div className="pulseChips">
        {states.map(([name,theta,phi]) => <button key={name} aria-pressed={theta===p.theta && phi===p.phi}
          onClick={()=>edit({theta,phi})}><Tex>{name}</Tex></button>)}
      </div>
      <div className="waveInputs">
        <label><Tex>θ</Tex> (°)<Numeric name="Initial theta" value={p.theta} set={theta=>edit({theta})} min={0} max={180}/></label>
        <label><Tex>φ</Tex> (°)<Numeric name="Initial phi" value={p.phi} set={phi=>edit({phi})}/></label>
      </div>
    </section>;
}

export function EnsembleSettings({wave:p, edit, inspect, inspectSpin}: Panel & {
  inspect: number; inspectSpin: (i: number)=>void;
}) {
  if (p.mode!=="ensemble") return null;
  const e = p.ensemble;
  const update = (change: Partial<typeof e>) => edit({ensemble:{...e,...change}});
  return <section>
      <h3>Ensemble</h3>
      <select aria-label="Ensemble errors" value={e.kind} onChange={event=>update({kind:event.target.value as typeof e.kind})}>
        <option value="rabi">Rabi inhomogeneity</option>
        <option value="offset">Resonance offsets</option>
        <option value="both">Rabi and resonance offsets</option>
        <option value="global">Calibration · all three axes</option>
      </select>
      <div className="waveInputs">
        <label>Members<Numeric name="Member count" integer min={1} max={401} value={e.count} set={count=>update({count})}/></label>
        <label>Distribution<select value={e.distribution} onChange={ev=>update({distribution:ev.target.value as typeof e.distribution})}>
          <option value="uniform">Uniform</option><option value="gaussian">Gaussian</option>
        </select></label>
        {e.kind !== "offset" && <>
          <label>Scale center<Numeric name="Scale center" value={e.scale} set={scale=>update({scale})}/></label>
          <label>Spread {e.distribution==="uniform"?"(±)":<Tex source={String.raw`(\sigma)`}>(σ)</Tex>}<Numeric name="Scale spread" value={e.spread} min={0} set={spread=>update({spread})}/></label>
        </>}
        {(e.kind==="offset" || e.kind==="both") && <>
          <label>Offset center<Frequency name="Offset center" value={e.center} set={center=>update({center})}/></label>
          <label>Offset spread<Frequency name="Offset spread" value={e.width} min={0} set={width=>update({width})}/></label>
        </>}
      </div>
      <p>{e.distribution==="uniform"?"Spread is the half-width.":"Spread is one standard deviation."}
        {e.kind==="global"?" Calibration scales all three channels.":e.kind!=="offset"?" Scale 1 is the programmed transverse drive.":""}</p>
      <div className="pulseLine">
        <label><input type="checkbox" checked={inspect>=0} onChange={ev=>inspectSpin(ev.target.checked?0:-1)}/> Inspect member</label>
        {inspect>=0 && <Numeric name="Member number" value={inspect+1} set={v=>inspectSpin(v-1)} min={1} max={e.count} integer/>}
      </div>
    </section>;
}

export function Settings({wave:p,edit, extended, visible, show, restore}: Panel & {extended:boolean;visible:boolean[];show:(v:boolean[])=>void;restore:()=>void}) {
  const [preset, choose] = useState<Preset>("Rectangular");
  const update = (a: boolean[], i: number) => a.map((v,k)=>k===i?!v:v);
  return <>
    <section>
      <div className="pulseLine">
        <h3>Channel multipliers</h3>
        <button className="pulseLink" onClick={()=>{choose("Rectangular");restore();}}>Default pulse</button>
      </div>
      <div className="waveInputs three pulseScales">
        {axes.map(k=>{
          const label = "Ω_"+channel(k)+"/(2π)";
          return <label key={k} data-axis={k}>
            <Tex>{label}</Tex>
            <Frequency name={label} value={p.factors[k]} min={1e-9} set={v=>edit(setMultiplier(p,k,v))}/>
          </label>;
        })}
      </div>
    </section>
    <section>
      <h3>Waveform</h3>
      <div className="pulseLine">
        <select aria-label="Pulse preset" value={preset} onChange={e=>choose(e.target.value as Preset)}>
          {presets.map(name=><option key={name}>{name}</option>)}
        </select>
        <button className="quiet" onClick={()=>edit({fields:shape(preset,p.fields.length,p.duration)})}>Apply preset</button>
      </div>
      <div className="waveInputs">
        <label>Duration<Quantity name="Pulse duration" unit="s" value={p.duration} min={.000001} max={1000} set={duration=>edit({duration})}/></label>
        <label>Samples<Numeric name="Samples" value={p.fields.length} integer min={2} max={1024} set={n=>edit({fields:resample(p.fields,n)})}/></label>
        {extended && <>
          <label>Field units<select aria-label="Field units" value={p.normalized?"normalized":"direct"}
            onChange={e=>edit(representation(p,e.target.value==="normalized"))}>
            <option value="direct">Hz</option><option value="normalized">Normalized</option>
          </select></label>
          <label title="Minimum vertical range. The graph expands to fit a larger pulse or pin.">Min. range (±)
            {p.normalized ? <Numeric name="Amplitude range" min={.000001} value={p.range} set={range=>edit({range})}/> :
              <Frequency name="Amplitude range" min={1e-9} value={p.range} set={range=>edit({range})}/>}
          </label>
        </>}
      </div>
    </section>
    {extended && <section>
      <div className="pulseLine">
        <h3>Resonance offset</h3><label className="pulseOffset">
          <Frequency name="Resonance offset" value={p.offset} set={offset=>edit({offset})}/></label>
      </div>
    </section>}
    {extended && <details>
      <summary>Channels</summary>
      <div className="channelGrid">
        <span>Field</span><span>Show</span><span>Drive</span>
        {axes.map(k=><div key={k} data-axis={k}>
          <B k={k}/>
          <input type="checkbox" checked={visible[k]} aria-label={"Show "+channel(k)+" channel"} onChange={()=>show(update(visible,k))}/>
          <input type="checkbox" checked={p.enabled[k]} aria-label={"Drive "+channel(k)+" channel"} onChange={()=>edit({enabled:update(p.enabled,k)})}/>
        </div>)}
      </div>
      <p>Show controls visibility. Drive includes the field in the simulation. The static offset always applies.</p>
    </details>}
  </>;
}

type Operation = "reverse" | "clear" | "smooth" | "scale" | "invert";
export function SampleTools({wave:p, edit, selected, u, seek, adjust}:Panel & {
  selected: number; u:number; seek:(u:number, k:number)=>void;
  adjust:(k:number,i:number,v:number)=>void;
}) {
  const [scale,multiply] = useState(.5);
  const [all,setAll] = useState(false);
  const n = p.fields.length, i = Math.min(n-1,Math.floor(u*n));
  function apply(op: Operation) {
    const f = p.fields;
    const fields = f.map((v,j) => {
      const next: Vec3 = [...v];
      for (const k of axes) {
        if (!all && k !== selected) continue;
        if (op === "clear") next[k] = 0;
        if (op === "invert") next[k] = -v[k];
        if (op === "scale") next[k] *= scale;
        if (op === "reverse") next[k] = f[n-1-j][k];
        if (op === "smooth") next[k] = ((f[j-1]??v)[k] + 2*v[k] + (f[j+1]??v)[k])/4;
      }
      return next;
    });
    edit({fields});
  }
  return <details>
    <summary>Sample editor and transforms</summary>
    <div className="pulseLine">
      <label>Sample <Numeric name="Sample number" integer value={i+1} min={1} max={n} set={j=>seek((j-.5)/n,selected)}/></label>
      <small><Tex>Δt</Tex> = {pulseTime(p.duration/n)}</small>
    </div>
    <div className="waveInputs three">
      {axes.map(k=><label key={k} data-axis={k}><B k={k}/>
        {p.normalized ? <Numeric name={channel(k)+" sample value"} value={p.fields[i][k]/factor(p,k)}
          set={v=>adjust(k,i,v*factor(p,k))}/> :
          <Frequency name={channel(k)+" sample value"} value={p.fields[i][k]} set={v=>adjust(k,i,v)}/>}
      </label>)}
    </div>
    <div className="pulseLine">
      <select aria-label="Transform channels" value={all?"all":String(selected)} onChange={e=>{
        setAll(e.target.value==="all");
        if(e.target.value!=="all") seek(u,Number(e.target.value));
      }}>
        {axes.map(k=><option value={k} key={k}>{channel(k)} channel</option>)}
        <option value="all">All channels</option>
      </select>
      <Numeric name="Scale factor" value={scale} set={multiply}/>
      <button className="quiet" onClick={()=>apply("scale")}>Scale</button>
    </div>
    <div className="pulseChips">
      <button onClick={()=>apply("reverse")}>Reverse</button>
      <button onClick={()=>apply("invert")}>Invert</button>
      <button onClick={()=>apply("smooth")}>Smooth</button>
      <button onClick={()=>apply("clear")}>Clear</button>
    </div>
  </details>;
}

export function WaveLibrary({book,load}: {book: ReturnType<typeof useWaveDraft>; load:(p:Wave)=>void}) {
  const [name,type] = useState("");
  const [notice,say] = useState("");
  function save(duplicate: boolean) {
    const title = book.save(name,duplicate);
    type(title);
    say("Saved “"+title+"”");
  }
  return <details>
    <summary>Saved waveforms · {book.library.length}</summary>
    <input aria-label="Waveform name" type="text" maxLength={64} placeholder="Waveform name" value={name} onChange={e=>{type(e.target.value);say("");}}/>
    <div className="pulseChips">
      <button onClick={()=>save(false)}>{book.library.some(x=>x.name===(name.trim()||"Waveform"))?"Update":"Save"}</button>
      <button onClick={()=>save(true)}>Duplicate</button>
    </div>
    <p role="status">{!book.storageError && notice}</p>
    {book.library.map(x=><div key={x.name} className="pulseLine"><span>{x.name}</span>
      <button className="pulseLink" aria-label={"Load "+x.name} onClick={()=>{type(x.name); say("Loaded “"+x.name+"”"); load(x.wave);}}>Load</button>
    </div>)}
  </details>;
}
