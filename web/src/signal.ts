import { useEffect, useRef } from "react";

let context: AudioContext | undefined;

export function getAudioContext() {
  try {
    const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    context ??= new Context();
    if (context.state === "suspended") void context.resume().catch(() => {});
    return context;
  } catch {
    return;
  }
}

// A band of filtered noise follows the motion of the instrument. The stereo
// field represents the two ports in interference and the direction otherwise.
function signal(ctx: AudioContext) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const channel = noise.getChannelData(0);
  for (let i=0; i<channel.length; i++) channel[i]=Math.random()*2-1;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 6;
  filter.frequency.value = 170;
  const pan = ctx.createStereoPanner();
  const level = ctx.createGain();
  level.gain.value = 0;
  source.connect(filter).connect(pan).connect(level).connect(ctx.destination);
  source.start();
  return {
    update(strength:number, position:number) {
      const now = ctx.currentTime;
      filter.frequency.setTargetAtTime(165+strength*670,now,.068);
      pan.pan.setTargetAtTime(.78*position,now,.06);
      level.gain.setTargetAtTime(document.hidden?0:.04+.16*strength,now,.034);
    },
    stop() {
      level.gain.setTargetAtTime(0,ctx.currentTime,.032);
      source.stop(ctx.currentTime+.2);
    },
  };
}

export function useSignal(active:boolean, strength:number, position:number) {
  const emitter = useRef<ReturnType<typeof signal> | null>(null);
  const current = useRef([strength,position]);
  useEffect(()=>{
    if (!active) return;
    const ctx=getAudioContext();
    if (!ctx?.createStereoPanner) return;
    const sound=signal(ctx);
    emitter.current=sound;
    const visibility=()=>sound.update(current.current[0],current.current[1]);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{
      document.removeEventListener("visibilitychange",visibility);
      sound.stop();
      emitter.current=null;
    };
  },[active]);
  useEffect(()=>{
    current.current=[strength,position];
    if (!document.hidden) emitter.current?.update(strength,position);
  },[active,strength,position]);
}
