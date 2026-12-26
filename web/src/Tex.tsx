import { memo, useLayoutEffect, useRef } from "react";
import katex from "katex";

// Share font faces with the whole page, but isolate the generated spans
// from the layout rules for buttons, readouts and diagrams.
let sheet: CSSStyleSheet;
export function installMathStyles(styles: string) {
  sheet = new CSSStyleSheet();
  sheet.replaceSync(styles + "\n.katex{font-size:1em;line-height:1.2;letter-spacing:normal;text-transform:none}");
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

// Plain strings stay useful for speech, copy, saved puzzles and exports.
export function latex(label: string) {
  return label.replaceAll(" deg", "°").replace(/\|([^|\s⟩]*)⟩/g, "\\lvert $1\\rangle ")
    .replaceAll("−", "-").replaceAll("⁻¹", "^{-1}")
    .replaceAll("⁺", "^+").replaceAll("²", "^2").replaceAll("³", "^3")
    .replaceAll("₀", "_0").replaceAll("₁", "_1").replaceAll("₂", "_2")
    .replaceAll("°", "^{\\circ}").replaceAll("ϕ", "\\phi ")
    .replaceAll("φ", "\\phi ").replaceAll("ε", "\\varepsilon ")
    .replaceAll("π", "\\pi ").replaceAll("θ", "\\theta ").replaceAll("ψ", "\\psi ")
    .replaceAll("⟨", "\\langle ").replaceAll("⟩", "\\rangle ").replaceAll("†", "^{\\dagger}")
    .replaceAll("%", "\\%").replaceAll("→", "\\to ");
}

export function typeset(node: HTMLElement, source: string) {
  const root = node.shadowRoot ?? node.attachShadow({ mode: "open" });
  if (!root.adoptedStyleSheets.length) root.adoptedStyleSheets = [sheet];
  root.innerHTML = katex.renderToString(source, { output: "html", trust: false, strict: "ignore" });
}

export function Unitary({ spec }: { spec:string }) {
  const [axis,angle] = spec.split(", angle ");
  return <>{angle ? <><Tex>{axis.replace("axis ","")}</Tex>, <Tex>{angle}</Tex></> : prose(spec)}</>;
}

export const Tex = memo(function Tex({ children, source }: { children: string; source?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => typeset(ref.current!, source ?? latex(children)), [source, children]);
  return <span ref={ref} role="math" aria-label={children} className="tex">{children}</span>;
});

// Split math embedded in explanatory text without italicising prose.
export function prose(text: string) {
  return text.split(/(\|[^|\s⟩]{1,12}⟩|[A-Z]⁻¹|[A-Z][₀₁₂]|[θφϕπψετΩΔ](?:\/\d+|²)?|[−-]?\d+(?:\.\d+)?°|\((?:2?π|π\/\d+)\)_(?:\{.+?\}|[xy]))/g)
    .map((part,i) => i%2 ? <Tex key={i}>{part}</Tex> : part);
}
