import type { Vec3 } from "./quantum";

// The title illustrates the two parameters in the pure-state equation.
// Each menu selection chooses a different example on the unit sphere.
export const examples = [[48,80],[74,126],[48,145],[116,108],[68,136],[46,109],[72,101],[120,136],[58,125]];
export function polar(theta:number,phi:number):Vec3 {
  return [Math.sin(theta)*Math.cos(phi),Math.sin(theta)*Math.sin(phi),Math.cos(theta)];
}
