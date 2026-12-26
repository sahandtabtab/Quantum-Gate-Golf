import { Component, createRef, lazy, Suspense } from "react";
import type { GameProps, LabProps, MenuProps } from "./BlochScene";
import type { PairProps } from "./PairView";
import { smoothstep } from "./quantum";

const Renderer = lazy(() => import("./BlochScene"));
const Twin = lazy(() => import("./PairView"));
const Fallback = lazy(() => import("./SceneFallback"));
export type SceneModel = GameProps | LabProps | MenuProps | PairProps;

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
  private last = 0;
  private position = 0;
  private revealed = false;

  load(p: GameProps) {
    this.nonce = p.replayNonce;
    this.running = !p.cinematic && p.gateSequence.length > 0;
    this.gate = -1;
    this.turns = this.last = this.position = 0;
    this.revealed = false;
  }

  tick(p: GameProps, now: number) {
    if (!this.running) return p.reviewStep ?? this.turns;
    const count = p.gateSequence.length;
    const duration = Math.max(1450, count * 1000);
    if (this.last) this.position = Math.min(count, this.position + (now - this.last) * p.speed * count / duration);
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

class Graphics extends Component<{ model: SceneModel }> {
  state = { fallback: typeof WebGL2RenderingContext === "undefined" };
  private host = createRef<HTMLDivElement>();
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
          {this.state.fallback ? <Fallback model={p} clock={this.clock} /> :
            "bases" in p ? <Twin {...p} /> : <Renderer {...p} clock={this.clock} />}
        </Suspense>
      </div>
    );
  }
}

export function View(props: GameProps | LabProps | MenuProps) {
  return <Graphics model={props} />;
}
export default function Scene(props: GameProps) { return <View {...props} />; }
export function LabScene(props: LabProps) { return <View {...props} />; }
export function MenuScene(props: MenuProps) { return <View {...props} />; }
export function PairScene(props: PairProps) { return <Graphics model={props} />; }
