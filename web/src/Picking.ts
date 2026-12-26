import * as T from "three";
import type { Vec3 } from "./quantum";
import { UP, line, glow } from "./Optics";

export type PickMode = "state" | "axis";
export type PickOptions = {
  picking?: PickMode | null;
  onPick?: (point: Vec3) => void;
};

// Picking happens on release so a drag still belongs to OrbitControls.
// The visible hemisphere can be changed by orbiting either before or
// during a pick. The math frame is the inverse of world() in Optics.
export function surfacePicker(canvas: HTMLCanvasElement, camera: T.Camera, texture:T.Texture,
  options: () => PickOptions, redraw: () => void) {
  const guide = new T.Group();
  const ray = new T.Raycaster();
  const shell = new T.Sphere(new T.Vector3(),1);
  const down = new T.Vector2();
  const location = new T.Vector2();
  const color = 0xffcf78;
  const segment = line([new T.Vector3(),UP],color,1,true);
  const ring = new T.Mesh(new T.TorusGeometry(.054,.006,8,36), new T.MeshBasicMaterial({color}));
  ring.position.y = 1;
  ring.rotation.x = Math.PI/2;
  const spot = glow(texture,color,.33);
  spot.position.y = 1;
  guide.visible = false;
  guide.add(segment,ring,spot);
  let dragging = false;
  let pointer: number | null = null;

  function point(event:PointerEvent) {
    const box = canvas.getBoundingClientRect();
    location.set((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2);
    ray.setFromCamera(location,camera);
    return ray.ray.intersectSphere(shell,new T.Vector3());
  }
  function start(e:PointerEvent) {
    if (!options().picking || e.button!==0) return;
    if (!e.isPrimary) { dragging=true; return; }
    down.set(e.clientX,e.clientY);
    dragging=false;
    pointer=e.pointerId;
  }
  function hide() {
    if (!guide.visible) return;
    guide.visible=false;
    redraw();
  }
  function move(e:PointerEvent) {
    if (!options().picking) return;
    if(pointer!==null&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>5) dragging=true;
    const v=point(e);
    if (!v || (dragging&&pointer!==null)) return hide();
    guide.visible=true;
    guide.quaternion.setFromUnitVectors(UP,v.normalize());
    redraw();
  }
  function end(e:PointerEvent) {
    const {picking,onPick}=options();
    if (picking&&pointer===e.pointerId&&!dragging&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<=5) {
      const v=point(e);
      if(v) onPick?.([v.x,-v.z,v.y]);
    }
    pointer=null;
    hide();
  }
  const events = { pointerdown:start, pointermove:move, pointerleave:hide, pointercancel:hide, pointerup:end };
  const names = Object.keys(events) as (keyof typeof events)[];
  names.forEach(name=>canvas.addEventListener(name,events[name]));
  return {
    guide, hide,
    dispose:()=>names.forEach(name=>canvas.removeEventListener(name,events[name])),
  };
}
