// Interpolate in sample order in either direction. Both editors decide
// independently how to quantize amplitudes and checkpoint the gesture.
export type StrokePoint = { index: number; value: number };
export function connect(from: StrokePoint, to: StrokePoint, paint: (i: number, value: number) => void) {
  const distance = to.index - from.index;
  for (let k = 1; k < Math.abs(distance); k++) {
    paint(from.index + Math.sign(distance) * k, from.value + (to.value - from.value) * k / Math.abs(distance));
  }
  paint(to.index, to.value);
}
