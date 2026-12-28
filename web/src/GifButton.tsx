import { useContext, useEffect, useRef, useState } from "react";
import type { SceneModel } from "./Scene";
import { DiagramInk } from "./ink";
import { FullDetail } from "./Tools";
import { Icon } from "./Icon";
import { framing, gifLayout, gifSize, maxGifWidth, type LensRef, type Movie, type Shot } from "./film";
import "./gif.css";

type Props = { movie: Movie; model: SceneModel; lens: LensRef };
const presets=[.5,1,1.5,2,3];

export default function GifButton({movie,model,lens}:Props) {
  const ink=useContext(DiagramInk), full=useContext(FullDetail);
  const dialog=useRef<HTMLDialogElement>(null);
  const job=useRef<AbortController | null>(null);
  const [shot,setShot]=useState<Shot>();
  const [include,waves]=useState(false);
  const [preset,setPreset]=useState("2");
  const [customWidth,setWidth]=useState("");
  const layout=shot && gifLayout(shot,include);
  const custom=preset==="custom";
  const scale=custom && layout ? Number(customWidth)/layout.width : Number(preset);
  const limit=layout ? maxGifWidth(layout) : 0;
  const valid=!custom || (Number.isInteger(Number(customWidth)) && Number(customWidth)>=128 && Number(customWidth)<=limit);
  const [progress,report]=useState<number>();
  const [error,fail]=useState(false);

  useEffect(()=>()=>{job.current?.abort();},[]);
  function close() {
    job.current?.abort();
    job.current=null;
    dialog.current?.close();
    setShot(undefined);
  }
  async function download(source:Shot) {
    const task=new AbortController();
    job.current=task;
    report(0);
    fail(false);
    try {
      const {renderGif}=await import("./renderGif");
      const blob=await renderGif(source,include,scale,task.signal,report);
      if (task.signal.aborted) return;
      const link=document.createElement("a");
      const url=URL.createObjectURL(blob);
      link.href=url;
      link.download="qubit-golf-"+source.movie.name+".gif";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      close();
    } catch (reason) {
      if (task.signal.aborted) return;
      console.error("GIF export failed",reason);
      report(undefined);
      fail(true);
    }
  }
  function open() {
    if (!lens.current) return;
    const paper=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    const snapshot={movie,model,lens:lens.current(),ink,full,paper,
      ...framing(dialog.current!.parentElement!,"bases" in model,!!movie.focus)};
    setShot(snapshot);
    report(undefined);
    fail(false);
    waves(!!movie.focus);
    dialog.current!.showModal();
  }
  return <>
    <button type="button" className="gifButton" title="Export GIF" aria-label="Export GIF" onClick={open}>
      <Icon name="save" size={17}/>
    </button>
    <dialog ref={dialog} className="gifDialog" aria-label="Export GIF" onKeyDown={e=>e.stopPropagation()}
      onCancel={e=>{e.preventDefault();close();}}>
      {shot && layout && <>
        <h2>Export GIF</h2>
        <p>Full animation · {Number(shot.movie.seconds.toFixed(3))} s · {shot.movie.loop?"Loop":"Play once"}</p>
        {progress===undefined ? <>
          <label className="gifResolution">Resolution
            <select aria-label="GIF resolution" value={preset} onChange={e=>{
              if (e.target.value==="custom") setWidth(String(gifSize(layout,scale).width));
              setPreset(e.target.value);
            }}>
              {presets.map(ratio=>{
                const {width,height}=gifSize(layout,ratio);
                return <option key={ratio} value={ratio}>{ratio}× · {width} × {height} px</option>;
              })}
              <option value="custom">Custom width</option>
            </select>
          </label>
          {custom && <label className="gifDimensions">Width
            <input type="number" inputMode="numeric" aria-label="GIF width in pixels"
              min={128} max={limit} value={customWidth} aria-invalid={!valid}
              onChange={e=>setWidth(e.target.value)}/>
            <span aria-live="polite">{valid ? "× "+gifSize(layout,scale).height : "128–"+limit} px</span>
          </label>}
          {shot.movie.plot?.visible.some(Boolean) && <label>
            <input type="checkbox" checked={include} onChange={e=>waves(e.target.checked)}/> Include waveforms
          </label>}
          {error && <p role="alert">Couldn’t create the GIF. Try again or reload the game.</p>}
        </> : <div role="status">
          Rendering {Math.floor(progress*100)}%
          <progress max={1} value={progress}/>
        </div>}
        <footer>
          <button className="quiet" onClick={close}>Cancel</button>
          {progress===undefined && <button className="primaryButton" disabled={!valid} onClick={()=>download(shot)}>Download GIF</button>}
        </footer>
      </>}
    </dialog>
  </>;
}
