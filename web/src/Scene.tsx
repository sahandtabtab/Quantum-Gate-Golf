import { lazy, Suspense } from "react";
import type { GameProps, LabProps, MenuProps } from "./BlochScene";

const Renderer = lazy(() => import("./BlochScene"));

export function View(props: GameProps | LabProps | MenuProps) {
  return (
    <Suspense fallback={<div className="loadingGlobe" role="status">Loading sphere…</div>}>
      <Renderer {...props} />
    </Suspense>
  );
}
export default function Scene(props: GameProps) { return <View {...props} />; }
export function LabScene(props: LabProps) { return <View {...props} />; }
export function MenuScene(props: MenuProps) { return <View {...props} />; }

const Twin = lazy(()=>import("./PairView"));
export function PairScene(props: import("./PairView").PairProps) {
  return <Suspense fallback={<div className="loadingGlobe" role="status">Loading pair…</div>}>
    <Twin {...props}/>
  </Suspense>;
}
