import { Tex, latex, prose } from "./Tex";
import { gateDescriptionForName, gateSymbolForName, gateRotation, isCustomRotationGate } from "./quantum";

const SUBSCRIPT_PATTERN = /_\{([^}]+)\}|_([^_\s{}()[\],;]+)/g;

export function plainMathText(text: string): string {
  return text.replace(SUBSCRIPT_PATTERN, (_match, bracedSubscript: string | undefined, simpleSubscript: string | undefined) => bracedSubscript ?? simpleSubscript ?? "");
}

export function renderMathLabel(text: string, className = "") {
  return <span className={["mathLabel", className].filter(Boolean).join(" ")}>{text.startsWith("R_n") ? <Tex>{text}</Tex> : prose(text)}</span>;
}

export function gateSymbolText(gateName: string): string {
  return gateSymbolForName(gateName);
}

export function isPulseGate(gateName: string): boolean {
  return Boolean(gateDescriptionForName(gateName).toLowerCase().includes("pulse"));
}

export function renderGateSymbol(gateName: string, compact = false) {
  const symbol = gateSymbolText(gateName);
  // Stack the fraction inside narrow circuit cells to leave the signed axis legible.
  const source = compact ? latex(symbol).replace(/\\pi \/([24])/, "\\tfrac{\\pi}{$1}") : latex(symbol);
  return <Tex source={source}>{plainMathText(symbol)}</Tex>;
}


export function gateFamily(gate: string) {
  if (isCustomRotationGate(gate)) return "custom";
  return gate[0].toLowerCase();
}

export function turnParts(gate: string, epsilon = 0, fraction = 1) {
  const { axis, angle } = gateRotation(gate);
  const degrees = Number((angle * fraction * (1 + epsilon) * 180 / Math.PI).toFixed(2));
  const i = axis.findIndex((v) => Math.abs(v) > .999999);
  const name = gate === "H" ? "x + z" : i < 0 ? "(" + axis.map((v) => v.toFixed(2)).join(", ") + ")" :
    (axis[i] < 0 ? "−" : "+") + "xyz"[i];
  return { angle: degrees + "°", axis: name };
}

export function describeTurn(gate: string, epsilon = 0, fraction = 1) {
  const { angle, axis } = turnParts(gate, epsilon, fraction);
  return `${angle} around ${axis}`;
}
