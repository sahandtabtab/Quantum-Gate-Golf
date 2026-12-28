import { TAU } from "./pulse";

export type Unit = "Hz" | "s";
const prefixes = ["p","n","µ","m","","k","M","G","T"];

// Pick the prefix after rounding so a value just below 1 kHz never reads
// "1000 Hz". Zero has no scale and uses the base unit.
function scaled(value: number, digits: number) {
  const rounded = Number(value.toPrecision(digits));
  const index = rounded === 0 ? 4 :
    Math.max(0, Math.min(prefixes.length - 1, 4 + Math.floor(Math.log10(Math.abs(rounded)) / 3)));
  return { number: Number((rounded / 10 ** (3*(index-4))).toPrecision(digits)), prefix: prefixes[index] };
}

export function quantity(value: number, unit: Unit, digits = 5) {
  const {number, prefix} = scaled(value,digits);
  return number + " " + prefix + unit;
}

// A bare number uses the unit that was on screen when editing started.
// An explicit suffix allows a direct jump from e.g. 10 MHz to 60 kHz.
export function parseQuantity(text: string, unit: Unit, previous: number) {
  const match = text.trim().replace("−","-").replace(/[uμ]/,"µ").match(
    /^([+-]?(?:\d+\.?\d*|\.\d+))(?:[eE]([+-]?\d+))?\s*([pnµmkMGT]?)(Hz|s)?$/);
  if (!match || (match[4] && match[4] !== unit)) return undefined;
  const prefix = match[3] || match[4] ? match[3] : scaled(previous,12).prefix;
  const exponent = Number(match[2] ?? 0) + 3*(prefixes.indexOf(prefix)-4);
  const result = Number(match[1]+"e"+exponent);
  return Number.isFinite(result) ? result : undefined;
}

export const pulseTime = (seconds: number) => quantity(seconds,"s");
export const frequency = (angular: number) => quantity(angular/TAU,"Hz");
export const amplitude = (value: number, normalized: boolean) =>
  normalized ? String(Number(value.toPrecision(5))) : frequency(value);
