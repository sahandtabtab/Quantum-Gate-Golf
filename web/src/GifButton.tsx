import { useContext, useEffect, useRef, useState } from "react";
import type { SceneModel } from "./Scene";
import { DiagramInk } from "./ink";
import { FullDetail } from "./Tools";
import { Icon } from "./Icon";
import { framing, type LensRef, type Movie, type Shot } from "./film";
import "./gif.css";

type Props = { movie: Movie; model: SceneModel; lens: LensRef };

export default function GifButton({movie,model,lens}:Props) {
  const ink=useContext(DiagramInk), full=useContext(FullDetail);
  const dialog=useRef<HTMLDialogElement>(null);
  const job=useRef<AbortController | null>(null);
  const [shot,setShot]=useState<Shot>();
  const [include,waves]=useState(false);
  const [progress,report]=useState<number>();
  const [error,fail]=useState(false);

  useEffect(()=>()=>{job.current?.abort();},[]);
  function close() {
    job.current?.abort();
    job.current=null;
    dialog.current?.close();
    setShot(undefined);
  }
  async function download(source:Shot,withWaves:boolean) {
    const task=new AbortController();
    job.current=task;
    report(0);
    fail(false);
    try {
      const {renderGif}=await import("./renderGif");
      const blob=await renderGif(source,withWaves,task.signal,report);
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
    const optional=movie.plot?.visible.some(Boolean);
    setShot(snapshot);
    report(undefined);
    fail(false);
    waves(!!movie.focus);
    dialog.current!.showModal();
    if (!optional) void download(snapshot,false);
  }
  return <>
    <button type="button" className="gifButton" title="Export GIF" aria-label="Export GIF" onClick={open}>
      <Icon name="save" size={17}/>
    </button>
    <dialog ref={dialog} className="gifDialog" aria-label="Export GIF" onKeyDown={e=>e.stopPropagation()}
      onCancel={e=>{e.preventDefault();close();}}>
      {shot && <>
        <h2>Export GIF</h2>
        <p>Full animation · {Number(shot.movie.seconds.toFixed(3))} s · {shot.movie.loop?"Loop":"Play once"}</p>
        {progress===undefined ? <>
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
          {progress===undefined && <button className="primaryButton" onClick={()=>download(shot,include)}>Download GIF</button>}
        </footer>
      </>}
    </dialog>
  </>;
}
