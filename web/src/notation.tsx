import type { ReactNode } from "react";
import { gateDescriptionForName, gateSymbolForName, gateRotation, isCustomRotationGate } from "./quantum";

const SUBSCRIPT_PATTERN = /_\{([^}]+)\}|_([^_\s{}()[\],;]+)/g;

function mathTextParts(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let lastIndex = 0;

  text.replace(SUBSCRIPT_PATTERN, (match, bracedSubscript: string | undefined, simpleSubscript: string | undefined, offset: number) => {
    if (offset > lastIndex) {
      parts.push(text.slice(lastIndex, offset));
    }
    parts.push(<sub key={`sub-${offset}`}>{bracedSubscript ?? simpleSubscript}</sub>);
    lastIndex = offset + match.length;
    return match;
  });

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : [text];
}

export function plainMathText(text: string): string {
  return text.replace(SUBSCRIPT_PATTERN, (_match, bracedSubscript: string | undefined, simpleSubscript: string | undefined) => bracedSubscript ?? simpleSubscript ?? "");
}

export function renderMathLabel(text: string, className = "") {
  return <span className={["mathLabel", className].filter(Boolean).join(" ")}>{mathTextParts(text)}</span>;
}

export function gateSymbolText(gateName: string): string {
  return gateSymbolForName(gateName);
}

export function isPulseGate(gateName: string): boolean {
  return Boolean(gateDescriptionForName(gateName).toLowerCase().includes("pulse"));
}

export function renderGateSymbol(gateName: string): ReactNode[] {
  return mathTextParts(gateSymbolText(gateName));
}


export function gateFamily(gate: string) {
  if (isCustomRotationGate(gate)) return "custom";
  return gate[0].toLowerCase();
}

export function describeTurn(gate: string, epsilon = 0, fraction = 1) {
  const { axis, angle } = gateRotation(gate);
  const degrees = Number((angle * fraction * (1 + epsilon) * 180 / Math.PI).toFixed(2));
  const i = axis.findIndex((v) => Math.abs(v) > .999999);
  const name = gate === "H" ? "x + z" : i < 0 ? "(" + axis.map((v) => v.toFixed(2)).join(", ") + ")" :
    (axis[i] < 0 ? "−" : "+") + "xyz"[i];
  return `${degrees}° around ${name}`;
}
