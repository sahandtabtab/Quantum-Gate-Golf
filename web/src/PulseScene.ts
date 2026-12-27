import * as T from "three";
import type { PickOptions } from "./Picking";
import type { Ink } from "./ink";
import type { Trace } from "./pulse";
import type { Vec3 } from "./quantum";
import { beam, release, rotationAxis, UP, world } from "./Optics";
import { ensembleCloud } from "./Traces";

export type PulseProps = PickOptions & {
  pulse: Trace;
  progress: number;
  vectors: Vec3[];
  cloud?: Vec3[];
  pinned?: Trace;
  focus?: number;
  fieldVector?: Vec3;
  guideAxis?: Vec3;
  resetView: number;
  cinematic?: boolean;
  orbit?: boolean;
};

// Positions update only on an edit or a frame change. During playback
// share the same vertices between the forecast and the traversed path.
function trajectory(root: T.Group, color: string, dashed: boolean) {
  const geometry = new T.BufferGeometry();
  const options = {color, transparent:true, depthWrite:false};
  const path = new T.Line(geometry, dashed
    ? new T.LineDashedMaterial({...options,opacity:.74,dashSize:.035,gapSize:.03})
    : new T.LineBasicMaterial(options));
  path.frustumCulled = false;
  path.renderOrder = 3;
  root.add(path);
  const future = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({...options,opacity:.46}));
  future.frustumCulled = false;
  if (!dashed) root.add(future);
  let saved: Vec3[] | undefined;
  let capacity = 0;
  return (points: Vec3[], count: number, predict: boolean) => {
    path.visible = points.length > 1;
    future.visible = path.visible && predict;
    if (!path.visible) return;
    if (saved !== points) {
      saved = points;
      if (capacity < points.length) {
        geometry.dispose();
        future.geometry.dispose();
        capacity = 2 ** Math.ceil(Math.log2(points.length));
        const attr = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
        geometry.setAttribute("position",attr);
        if (dashed) geometry.setAttribute("lineDistance",new T.BufferAttribute(new Float32Array(capacity),1));
        else future.geometry.setAttribute("position",attr);
      }
      const pos = geometry.getAttribute("position"), dist = geometry.getAttribute("lineDistance");
      let length = 0;
      for (let i = 0; i < points.length; i++) {
        const [x, y, z] = points[i];
        pos.setXYZ(i, x, z, -y);
        if (dashed) {
          if (i) {
            const [a,b,c] = points[i-1];
            length += Math.hypot(x-a,y-b,z-c);
          }
          dist.setX(i, length);
        }
      }
      pos.needsUpdate = true;
      if (dashed) dist.needsUpdate = true;
    }
    geometry.setDrawRange(0,count);
    future.geometry.setDrawRange(Math.max(0,count-1),points.length - count + 1);
  };
}

export function pulseDrawing(root: T.Group, ink: Ink) {
  const field = beam(ink.phase);
  const axis = rotationAxis(ink);
  const ensemble = new T.Group();
  root.add(field.root, axis, ensemble);
  let size = 0, cloud: ReturnType<typeof ensembleCloud> | undefined;
  const probes = ink.probes.map((color,i) => {
    const group = new T.Group();
    root.add(group);
    const vector = beam(color);
    const trail = trajectory(group, color, false);
    const ghost = trajectory(group, ink.pinned[i], true);
    const end = new T.Mesh(new T.RingGeometry(.026,.039,32),
      new T.MeshBasicMaterial({color,transparent:true,depthTest:false,side:T.DoubleSide}));
    end.renderOrder=6;
    group.add(vector.root, end);
    return { group, vector, trail, ghost, end };
  });
  let last: PulseProps | undefined;
  return (p: PulseProps, camera: T.Camera, moved: boolean) => {
    if (!moved && last === p) return false;
    last = p;
    const { pulse, pinned, vectors } = p;
    let count = 0;
    while (count < pulse.times.length && pulse.times[count] <= p.progress) count++;
    probes.forEach(({group,vector,trail,ghost,end},i) => {
      group.visible = !!vectors[i] && (p.focus === undefined || p.focus === i);
      if (!group.visible) return;
      vector.point(vectors[i]);
      trail(pulse.paths[i], count, !p.cinematic);
      const reference = pinned?.paths[i] ?? [];
      ghost(reference, reference.length, false);
      end.visible = !p.cinematic;
      end.position.copy(world(pulse.end[i]));
      end.quaternion.copy(camera.quaternion);
    });
    const n = p.cloud?.length ?? 0;
    if (size !== n) {
      size = n;
      release(ensemble);
      cloud = n ? ensembleCloud(ensemble,n,ink) : undefined;
    }
    if (p.cloud) cloud?.move(p.cloud);
    field.root.visible = !!p.fieldVector;
    if (p.fieldVector) field.point(p.fieldVector);
    axis.visible = !!p.guideAxis;
    if (p.guideAxis) axis.quaternion.setFromUnitVectors(UP,world(p.guideAxis).normalize());
    return true;
  };
}
