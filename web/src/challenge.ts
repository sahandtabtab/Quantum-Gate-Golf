import {
  SANDBOX_PUZZLE, blochVector, customRotationGateName, puzzleCases, sequenceMatrix, sequenceStates,
  stateFromBloch, unitaryAxisAngle, type Puzzle, type QubitState, type Vec3,
} from "./quantum";

// A challenge contains only the preparation, goal and gate budget. The URL
// fragment stays in the browser. The recipient gets no copy of the circuit.
export const CHALLENGE_PREFIX = "#shot-v1=";

function compact(...fields: number[]) {
  return fields.map(v => Number(v.toFixed(8))).join(",");
}

function output(gates:string[], state:QubitState) {
  return sequenceStates(gates,state).at(-1)!;
}

export function makeChallenge(puzzle:Puzzle, gates:string[]) {
  if (puzzle.kind !== "sandbox" || !gates.length || gates.length>SANDBOX_PUZZLE.gateLimit ||
      gates.some(g => !SANDBOX_PUZZLE.allowedGates!.includes(g))) return null;
  const probes=puzzleCases(puzzle);
  const prefix=CHALLENGE_PREFIX+gates.length+",";
  if(probes.length===3) {
    const {axis,angleDegrees}=unitaryAxisAngle(sequenceMatrix(gates));
    return prefix+"u,"+compact(...axis,angleDegrees);
  }
  const start=probes[0].startState;
  return prefix+"s,"+compact(...blochVector(start),...blochVector(output(gates,start)));
}

function unit(values:number[]):Vec3|null {
  if(values.length!==3 || Math.abs(Math.hypot(...values)-1)>.000001) return null;
  return values as Vec3;
}

function ket([x,y,z]:Vec3) {
  return stateFromBloch(Math.atan2(Math.hypot(x,y),z),Math.atan2(y,x));
}

function direction(state:QubitState) {
  const [x,y,z]=blochVector(state);
  const points=["+x","−x","+y","−y","0","1"];
  const i=[x,-x,y,-y,z,-z].findIndex(v=>v>.999999);
  return i>=0 ? "|"+points[i]+"⟩" : "("+[x,y,z].map(v=>Number(v.toFixed(2))).join(", ")+")";
}

export function readChallenge(hash:string):Puzzle|null {
  if(!hash.startsWith(CHALLENGE_PREFIX)||hash.length>190) return null;
  const [raw,mode,...numbers]=hash.slice(CHALLENGE_PREFIX.length).split(",");
  if(!/^[1-9]\d?$/.test(raw)||Number(raw)>SANDBOX_PUZZLE.gateLimit||
    numbers.some(v=>!/^[-+]?\d+(?:\.\d+)?(?:e-?\d+)?$/.test(v)||!Number.isFinite(Number(v)))) return null;
  const fields=numbers.map(Number);
  const first=unit(fields.slice(0,3));
  if(!first) return null;
  const base = {
    id:"shared-"+hash.slice(CHALLENGE_PREFIX.length), gateLimit:Number(raw), solution:[],
    allowedGates:SANDBOX_PUZZLE.allowedGates, gateSetLabel:"Standard gates",
  };
  if(mode==="s") {
    const target=unit(fields.slice(3));
    if(!target) return null;
    const startState=ket(first), targetState=ket(target);
    return {
      ...base, title:"Match the state", targetState,
      cases:[{label:"State", startLabel:"|ψ₀⟩", startState, targetLabel:direction(targetState), targetState}],
    };
  }
  if(mode!=="u" || fields.length!==4 || fields[3]<0 || fields[3]>180) return null;
  const targetOperation=[customRotationGateName(first,fields[3])];
  const cases=[[0,0],[Math.PI/2,0],[Math.PI/2,Math.PI/2]].map(([theta,phi])=>{
    const startState=stateFromBloch(theta,phi);
    const targetState=output(targetOperation,startState);
    const startLabel=direction(startState);
    return {label:startLabel+" probe", startLabel, startState, targetLabel:direction(targetState), targetState};
  });
  return {...base, title:"Match the rotation", kind:"gate-design", targetOperation, cases, targetState:cases[0].targetState};
}
