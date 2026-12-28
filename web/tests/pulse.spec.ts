import { test, expect } from "@playwright/test";
import { EXPERIMENTS, simulateExperiment, waveformGate } from "../src/dynamics";
import { blochVector, rotateBlochVector, type Vec3 } from "../src/quantum";
import { comparePulses, evolvePulse, field, importPulse, initialPulse, members, resample,
  response, shape, spinor, TAU, totalField, tracePulse, unitary, visibleTrace, type Pulse } from "../src/pulse";
import { connect, snapAmplitude } from "../src/stroke";
import { frequency, parseQuantity, pulseTime, quantity } from "../src/pulseUnits";

test("snap amplitudes symmetrically and step from off-grid samples without skipping levels",()=>{
  for (const sign of [1,-1]) {
    expect(snapAmplitude(sign*.15,.1,1)).toBeCloseTo(sign*.2);
    expect(snapAmplitude(sign*.049,.1,1)).toBe(0);
    expect(snapAmplitude(sign*1,.3,1)).toBeCloseTo(sign*.9);
    expect(snapAmplitude(sign*.29,.1,.3,sign)).toBeCloseTo(sign*.3);
    expect(snapAmplitude(sign*.3,.1,1,sign)).toBeCloseTo(sign*.4);
    expect(snapAmplitude(sign*.29,.1,1,-sign)).toBeCloseTo(sign*.2);
  }
});

test("adaptive units round trip across prefixes and preserve the displayed unit while editing",()=>{
  expect(pulseTime(50e-6/256)).toBe("195.31 ns");
  expect(frequency(-1250*TAU)).toBe("-1.25 kHz");
  expect(frequency(0)).toBe("0 Hz");
  expect(quantity(999.9999,"Hz")).toBe("1 kHz");
  expect(parseQuantity("1.5","s",50e-6)).toBe(1.5e-6);
  expect(parseQuantity("60 kHz","Hz",10e6)).toBe(60000);
  expect(parseQuantity("−15.2 mHz","Hz",0)).toBe(-.0152);
  for (const unit of ["us","µs","μs"]) expect(parseQuantity("25 "+unit,"s",1)).toBe(25e-6);
  for (const value of [-1e9, -1e6, -1e-6, 0, 1e-9, .1, 1, 999, 1000, 1e7+1]) {
    expect(parseQuantity(quantity(value,"Hz",12),"Hz",0)).toBe(value);
  }
  for (const bad of ["", "-", "1.2.3", "5 ms", "Inf", "10 MHz Hz", "1e400"]) {
    expect(parseQuantity(bad,"Hz",10)).toBeUndefined();
  }
});

function close(v: Vec3, expected: Vec3) {
  v.forEach((x, i) => expect(x).toBeCloseTo(expected[i], 10));
}

test("default 10 kHz rectangular π pulse inverts in 50 µs with 500 lab revolutions", () => {
  const p = initialPulse();
  expect(p.duration).toBe(50e-6);
  expect(p.hz).toBe(10_000_000);
  for (const [x,y,z] of p.fields) close([x/TAU,y,z],[10_000,0,0]);
  const run = evolvePulse(p);
  const omega = TAU*p.hz;
  close(run.at(.5).mean, [0,1,0]);
  close(run.at(1).mean, [0,0,-1]);
  close(run.at(1,omega).mean, [0,0,-1]);
  const trace = tracePulse(run,omega);
  expect(trace.limited).toBe(true);
  for (const u of [0,.5005,1]) {
    const visible = visibleTrace(trace,run,omega,-1,u);
    expect(visible.times).toContain(u);
    expect(visible.times.length).toBeGreaterThanOrEqual(41);
    visible.times.forEach((t,i)=>{
      const phase = -TAU*500*t;
      close(visible.paths[0][i],[-Math.sin(Math.PI*t)*Math.sin(phase),Math.sin(Math.PI*t)*Math.cos(phase),Math.cos(Math.PI*t)]);
    });
  }
});

test("a positive x field tips north toward +y and the raised cosine has area π", () => {
  const p = {...initialPulse(), duration:1, fields:shape("Raised cosine",256,1)};
  expect(p.fields.reduce((s, v) => s + v[0] * p.duration / p.fields.length, 0)).toBeCloseTo(Math.PI, 12);
  const run = evolvePulse(p);
  close(run.at(.5).mean, [0, 1, 0]);
  close(run.at(1).mean, [0, 0, -1]);
  close(run.at(.5, TAU * 3).mean, [0, -1, 0]);
  expect(run.at(.89, 0)).toEqual(run.at(.89));
  const resized = resample(p.fields, 73);
  expect(resized.reduce((v, b) => v + b[0] / 73, 0)).toBeCloseTo(Math.PI, 12);
});

test("lab axes stay fixed, idle spin and active fields precess with the same sign", () => {
  const p: Pulse = { ...initialPulse(), duration:1, theta: 90, fields: [[0,0,0]] };
  const run = evolvePulse(p);
  close(run.at(.25, TAU).mean, [0,-1,0]);
  close(totalField([1,0,-1], TAU, .25), [0,-1,TAU-1]);
  const trace = tracePulse(run, 50 * TAU);
  expect(trace.times.length).toBeGreaterThanOrEqual(2001);
  const phase = 50 * TAU * trace.times[500];
  close(trace.paths[0][500], [Math.cos(phase), -Math.sin(phase), 0]);
  expect(tracePulse(run, 99999).limited).toBeTruthy();
});

test("simultaneous fields, full turns, noncommuting slices and probe gate match", () => {
  const p: Pulse = { ...initialPulse(), mode: "probes", duration: 2, fields: [[3,4,0],[0,0,TAU]] };
  const run = evolvePulse(p);
  close(run.at(.5).mean, rotateBlochVector([0,0,1], {axis:[.6,.8,0],angle:-5}));
  close(run.at(1).mean, run.at(.5).mean);
  close(run.at(.75).mean, rotateBlochVector(run.at(.5).mean, {axis:[0,0,1],angle:-Math.PI}));
  for (const u of [1,.8,.1,.33]) {
    const matrix = unitary(p,u,TAU*3);
    run.at(u,TAU*3).states.forEach((v,i) => close(v,blochVector(spinor(p,matrix,i))));
  }
  const zero: Pulse = { ...p, fields:[[0,0,0]] };
  const match = comparePulses(zero,{ ...zero, fields:[[0,0,Math.PI/2]] },0);
  expect(match.state).toBeCloseTo(1);
  expect(match.gate).toBeCloseTo(0);
});

test("inhomogeneity only scales transverse fields, fixed offsets persist in idle intervals", () => {
  const p: Pulse = { ...initialPulse(), mode:"ensemble", theta:90, fields:[[1,2,3],[0,0,0]] };
  p.ensemble.kind="both";
  p.ensemble.width=Math.PI;
  const spin = members(p)[0];
  close(field(p,0,spin),[.8,1.6,3+Math.PI]);
  close(field(p,1,spin),[0,0,Math.PI]);
  const run = evolvePulse(p);
  close(run.at(1,TAU).states[0],response(p,.8,Math.PI,TAU));
  const preview = evolvePulse(p,true,run,7);
  expect(preview.spins.length).toBeLessThanOrEqual(26);
  expect(preview.spins.some(s=>s.id===7)).toBeTruthy();
  expect(evolvePulse(p,false,preview).spins.length).toBe(101);
});

test("all five control imports reproduce individual spins between slice boundaries", () => {
  const missions = EXPERIMENTS.filter(e=>e.mode==="control");
  expect(missions).toHaveLength(5);
  for (const exp of missions) {
    const gates = [...exp.preset];
    gates[1] = waveformGate(.45,-.25,.15);
    const source = simulateExperiment(exp, gates);
    const run = evolvePulse(importPulse(exp,gates));
    expect(run.pulse.duration).toBe(source.duration);
    for (const u of [...source.boundaries, .215, .709]) {
      const at = run.at(u), ref = source.at(u);
      close(at.mean, ref.mean);
      expect(at.states.length).toBe(ref.vectors.length);
      let worst = 0;
      at.states.forEach((v,i) => v.forEach((value,k) => worst = Math.max(worst, Math.abs(value-ref.vectors[i][k]))));
      expect(worst).toBeLessThan(1e-10);
    }
  }
});

test("backward strokes and partial recalculation agree with a fresh run", () => {
  const p = initialPulse(), fields = p.fields.slice();
  connect({index:239,value:-5},{index:230,value:4},(i,x)=>fields[i]=[0,x,0]);
  expect(fields[233]).toEqual([0,1,0]);
  const before = evolvePulse(p);
  const next = {...p,fields};
  const after = evolvePulse(next,false,before);
  expect(after.prefix).toBe(230);
  expect(after.boundaries[230]).toBe(before.boundaries[230]);
  close(after.at(1).mean,evolvePulse(next).at(1).mean);
  close(before.at(1).mean,[0,0,-1]);
  expect(shape("Sinc",9,1)[4][0]).toBeCloseTo(4*Math.PI);
});
