// Interpolate in sample order in either direction. Both editors decide
// independently how to quantize amplitudes and checkpoint the gesture.
export type StrokePoint = { index: number; value: number };

// Allow for floating point noise at exact multiples of a decimal step.
export function snapLevels(range: number, step: number) {
  return Math.floor(Number((range / step).toPrecision(13)));
}

// Symmetric about zero, including ties. Only complete steps fit on the plot.
// Directional edits land on the next grid line even from an unsnapped sample.
export function snapAmplitude(value: number, step: number, range: number, direction = 0) {
  const limit = snapLevels(range,step);
  const units = Number((value / step).toPrecision(13));
  const index = direction > 0 ? Math.floor(units)+1 :
    direction < 0 ? Math.ceil(units)-1 : Math.sign(units)*Math.round(Math.abs(units));
  return index === 0 ? 0 : Math.max(-limit,Math.min(limit,index))*step;
}

export function connect(from: StrokePoint, to: StrokePoint, paint: (i: number, value: number) => void) {
  const distance = to.index - from.index;
  for (let k = 1; k < Math.abs(distance); k++) {
    paint(from.index + Math.sign(distance) * k, from.value + (to.value - from.value) * k / Math.abs(distance));
  }
  paint(to.index, to.value);
}
