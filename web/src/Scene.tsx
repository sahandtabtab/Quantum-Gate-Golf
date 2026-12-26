import { lazy, Suspense, type ComponentProps } from "react";

const Renderer = lazy(() => import("./BlochScene"));

export default function Scene(props: ComponentProps<typeof Renderer>) {
  return (
    <Suspense fallback={<div className="loadingGlobe" role="status">Loading sphere…</div>}>
      <Renderer {...props} />
    </Suspense>
  );
}
