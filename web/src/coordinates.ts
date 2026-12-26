import type { Vec3 } from "./quantum";

// View from the positive octant. This keeps a Hadamard's midpoint
// visible and the positive x and y directions on opposite sides.
export const eye:Vec3=[5,3.45,2.55];

// The title illustrates the two parameters in the pure-state equation.
// Each menu selection chooses a different example on the unit sphere.
export const examples = [[48,80],[74,126],[48,145],[116,108],[68,136],[46,109],[72,101],[120,136],[58,125]];
export function polar(theta:number,phi:number):Vec3 {
  return [Math.sin(theta)*Math.cos(phi),Math.sin(theta)*Math.sin(phi),Math.cos(theta)];
}

export const HOME = { yaw: Math.atan2(eye[1],eye[0]), tilt: Math.asin(eye[2]/Math.hypot(...eye)) };

// Orthographic projection in the same positive-z-up Bloch frame as the game.
export function camera({ yaw, tilt }: typeof HOME) {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(tilt), b = Math.sin(tilt);
  const project = ([x, y, z]: Vec3, scale = 100) => ({
    x: (c * y - s * x) * scale,
    y: (b * (c * x + s * y) - a * z) * scale,
  });
  function surface(x: number, y: number): Vec3 | null {
    const r = 1 - x * x - y * y;
    if (r < 0) return null;
    const depth = Math.sqrt(r);
    return [-s * x + c * (b * y + a * depth), c * x + s * (b * y + a * depth), b * depth - a * y];
  }
  function point(v: Vec3, scale = 100) {
    const { x, y } = project(v, scale);
    return x.toFixed(2) + "," + y.toFixed(2);
  }
  const depth = ([x,y,z]:Vec3)=>a*(c*x+s*y)+b*z;
  return { project, surface, point, depth };
}
export type Camera = ReturnType<typeof camera>;

export const initialView = camera(HOME);
