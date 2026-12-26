import { useEffect, useRef } from "react";
import type { Options } from "./Tools";
import score from "./audio/stillwater.mp3";
import hum from "./audio/resonance.mp3";
import arrival from "./audio/arrival.mp3";

let context: AudioContext | undefined;
let effects: GainNode | undefined;
const buffers = new Map<string, Promise<AudioBuffer>>();

function load(ctx: AudioContext, url: string) {
  let pending = buffers.get(url);
  if (!pending) {
    pending = fetch(url).then(response => response.arrayBuffer()).then(data => ctx.decodeAudioData(data));
    buffers.set(url, pending);
    pending.catch(() => buffers.delete(url));
  }
  return pending;
}

export function getAudioContext() {
  try {
    const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    if (!context) {
      context = new Context();
      effects = context.createGain();
      effects.connect(context.destination);
    }
    if (context.state === "suspended" || context.state === "interrupted") {
      void context.resume().catch(() => {});
    }
    return context;
  } catch {
    return;
  }
}

export function effectOutput(ctx: AudioContext) {
  return effects ?? ctx.destination;
}

// Give the two result cues a 3 dB lift without changing clicks or the gate hum.
export const RESULT_GAIN = 10 ** (3 / 20);

export function playClear() {
  const ctx = getAudioContext();
  if (!ctx) return;
  void load(ctx, arrival).then(buffer => {
    if (document.hidden) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const level = ctx.createGain();
    level.gain.value = .3 * RESULT_GAIN;
    source.connect(level).connect(effectOutput(ctx));
    source.start();
  }).catch(() => {});
}

// Keep one music loop across navigation, scrubbing, mute and volume changes.
export function useSoundtrack({ sound, music, effects: volume }: Options) {
  const mix = useRef({ sound, music, volume });
  const update = useRef<() => void>(() => {});
  useEffect(() => {
    let live = true, loading = false;
    let source: AudioBufferSourceNode | undefined;
    let level: GainNode | undefined;
    function sync() {
      if (!context || !effects) return;
      const ctx = context;
      const audible = mix.current.sound && !document.hidden;
      effects.gain.setTargetAtTime(audible ? mix.current.volume / 100 : 0, ctx.currentTime, .025);
      const amplitude = audible ? mix.current.music * .0022 : 0;
      if (level) level.gain.setTargetAtTime(amplitude, ctx.currentTime, amplitude ? .32 : .045);
      if (amplitude && ctx.state === "running" && !loading && !source) {
        loading = true;
        load(ctx, score).then(buffer => {
          loading = false;
          if (!live || !mix.current.sound || !mix.current.music || document.hidden || ctx.state !== "running") return;
          source = ctx.createBufferSource();
          source.loop = true;
          source.buffer = buffer;
          level = ctx.createGain();
          level.gain.value = 0;
          source.connect(level).connect(ctx.destination);
          source.start();
          sync();
        }).catch(() => { loading = false; });
      }
    }
    // Try on mount and when the page returns. A browser may leave resume()
    // pending until a trusted gesture, so listen for the actual state change.
    function wake() {
      const { sound, music, volume } = mix.current;
      if (sound && (music || volume) && !document.hidden) {
        const ctx = getAudioContext();
        ctx?.addEventListener("statechange", sync);
        if (ctx && volume) {
          void load(ctx, hum).catch(() => {});
          void load(ctx, arrival).catch(() => {});
        }
      }
      sync();
    }
    function unlock() {
      if (context?.state !== "running" || (!source && !loading && mix.current.music)) wake();
    }

    update.current = wake;
    // Touch activation may come on release. Capture it even inside the 3D view.
    const gestures = ["pointerdown", "pointerup", "touchend", "click", "keydown"];
    for (const type of gestures) document.addEventListener(type, unlock, true);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("focus", wake);
    return () => {
      live = false;
      for (const type of gestures) document.removeEventListener(type, unlock, true);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("focus", wake);
      context?.removeEventListener("statechange", sync);
      source?.stop();
      level?.disconnect();
    };
  }, []);
  useEffect(() => {
    mix.current = { sound, music, volume };
    update.current();
  }, [sound, music, volume]);
}

// A steady pitched resonance. Pulse progress controls its envelope, and the
// rotation axis (or port imbalance) sets the stereo position.
export function useSignal(active: boolean, strength: number, position: number) {
  const emitter = useRef<{ level: GainNode; pan: StereoPannerNode } | null>(null);
  useEffect(() => {
    if (!active) return;
    const ctx = getAudioContext();
    if (!ctx?.createStereoPanner) return;
    let stopped = false;
    const level = ctx.createGain();
    const pan = ctx.createStereoPanner();
    const source = ctx.createBufferSource();
    level.gain.value = 0;
    source.connect(pan).connect(level).connect(effectOutput(ctx));
    emitter.current = { level, pan };
    load(ctx, hum).then(buffer => {
      if (stopped) return;
      source.buffer = buffer;
      source.loop = true;
      source.start();
    }).catch(() => {});
    return () => {
      emitter.current = null;
      stopped = true;
      if (source.buffer) {
        level.gain.setTargetAtTime(0,ctx.currentTime,.035);
        source.stop(ctx.currentTime+.24);
      }
    };
  }, [active]);
  useEffect(() => {
    if (!emitter.current) return;
    const { pan, level } = emitter.current;
    const now = level.context.currentTime;
    pan.pan.setTargetAtTime(.38 * position, now, .08);
    level.gain.setTargetAtTime(.16 + .38 * strength, now, .055);
  }, [active,strength,position]);
}
