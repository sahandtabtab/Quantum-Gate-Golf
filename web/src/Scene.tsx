import { Component, createRef, lazy, Suspense } from "react";
import type { PulseProps } from "./PulseScene";
import type { GameProps, LabProps, MenuProps } from "./BlochScene";
import type { PairProps } from "./PairView";
import { smoothstep } from "./quantum";
import type { Movie, Lens } from "./film";

const Renderer = lazy(() => import("./BlochScene"));
const Twin = lazy(() => import("./PairView"));
const Fallback = lazy(() => import("./SceneFallback"));
const GifButton = lazy(() => import("./GifButton"));
export type SceneModel = GameProps | LabProps | MenuProps | PulseProps | PairProps;
export type Recording = { movie?: Movie };
export const circuitSeconds = (count:number,speed:number)=>Math.max(1.45,count)/speed;

// Allocate the actual drawing surface once. A browser may expose WebGL2 yet
// deny this canvas a context due to driver policy or resource pressure.
export function drawingSurface(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  const options = { alpha: true, antialias: true, preserveDrawingBuffer: true };
  let context: WebGL2RenderingContext | null = null;
  try {
    context = canvas.getContext("webgl2", options) as WebGL2RenderingContext | null;
  } catch {
    // Some privacy settings throw when WebGL is blocked.
  }
  if (!context || context.isContextLost()) {
    host.dispatchEvent(new Event("webglcontextlost"));
    return null;
  }
  return { canvas, context, ...options };
}

// Playback belongs to the scene, so replacing a lost canvas never restarts
// a gate or dispatches a second completion event.
export class Playback {
  nonce?: number;
  running = false;
  gate = -1;
  turns = 0;
  private last: number | null = null;
  private position = 0;
  private revealed = false;

  // Apply seeks when React commits, even if the player resumes before the
  // next animation frame. A paused shot still owns the original run.
  sync(p: GameProps) {
    if (p.draftPreview) {
      this.running = false;
      this.gate = -1;
      return;
    }
    if (this.nonce !== p.replayNonce) {
      this.nonce = p.replayNonce;
      this.running = !p.cinematic && p.gateSequence.length > 0;
      this.gate = -1;
      this.last = null;
      this.turns = this.position = 0;
      this.revealed = false;
    }
    if (this.running && p.reviewStep !== null) {
      this.last = null;
      this.turns = p.reviewStep;
      this.gate = Math.ceil(this.turns) - 1;
      // The slider measures physical rotation. Invert smoothstep within
      // this gate so the first resumed frame has exactly the same angle.
      const fraction = this.turns % 1;
      this.position = fraction === 0 ? this.turns :
        Math.floor(this.turns) + .5 - Math.sin(Math.asin(1 - 2 * fraction) / 3);
    }
  }

  tick(p: GameProps, now: number) {
    if (!this.running || p.reviewStep !== null) return p.reviewStep ?? this.turns;
    const count = p.gateSequence.length;
    const duration = 1000*circuitSeconds(count,p.speed);
    if (this.last !== null) this.position = Math.min(count, this.position + (now - this.last) * count / duration);
    this.last = now;
    const gate = Math.min(count - 1, Math.floor(this.position));
    if (gate !== this.gate) {
      this.gate = gate;
      p.onGate(gate);
    }
    this.turns = gate + smoothstep(this.position - gate);
    p.onProgress?.(this.turns);
    if (!this.revealed && this.position >= count - .14) {
      this.revealed = true;
      p.onAnimationNearEnd();
    }
    if (this.position >= count) {
      this.running = false;
      p.onAnimationComplete();
    }
    return this.turns;
  }
}

class Graphics extends Component<{ model: SceneModel } & Recording> {
  state = { fallback: typeof WebGL2RenderingContext === "undefined" };
  private host = createRef<HTMLDivElement>();
  private lens = createRef<() => Lens>();
  private clock = new Playback();
  private lost = () => this.setState({ fallback: true });

  static getDerivedStateFromError(error: Error) {
    // A context can also fail during Three's initialization. Keep unrelated
    // application errors visible.
    if (!/webgl|graphics context/i.test(error.message) && error.name !== "SecurityError") throw error;
    return { fallback: true };
  }

  componentDidMount() {
    // This event does not bubble. Capture it only inside the affected scene.
    this.host.current?.addEventListener("webglcontextlost", this.lost, true);
  }

  componentWillUnmount() {
    this.host.current?.removeEventListener("webglcontextlost", this.lost, true);
  }

  render() {
    const p = this.props.model;
    return (
      <div ref={this.host} style={{ display: "contents" }}>
        <Suspense fallback={<div className="loadingGlobe" role="status">Loading scene…</div>}>
          {this.state.fallback ? <Fallback model={p} clock={this.clock} lensRef={this.lens} /> :
            "bases" in p ? <Twin {...p} lensRef={this.lens}/> : <Renderer {...p} clock={this.clock} lensRef={this.lens}/>}
        </Suspense>
        {this.props.movie && <Suspense fallback={null}>
          <GifButton model={p} movie={this.props.movie} lens={this.lens}/>
        </Suspense>}
      </div>
    );
  }
}

export function View({movie,...props}: (GameProps | LabProps | MenuProps | PulseProps) & Recording) {
  return <Graphics model={props} movie={movie}/>;
}
export default function Scene(props: GameProps & Recording) { return <View {...props} />; }
export function LabScene(props: LabProps & Recording) { return <View {...props} />; }
export function MenuScene(props: MenuProps) { return <View {...props} />; }
export function PairScene({movie,...props}: PairProps & Recording) { return <Graphics model={props} movie={movie}/>; }
