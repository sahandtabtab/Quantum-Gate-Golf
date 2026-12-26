import { memo, useLayoutEffect, useRef } from "react";
import katex from "katex";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "qg-math": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>,HTMLElement>;
    }
  }
}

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
    .replace(/[₀₁]{2}/g, pair=>"_{" + pair.replaceAll("₀","0").replaceAll("₁","1") + "}")
    .replaceAll("√X","\\sqrt{X}").replaceAll("√2","\\sqrt{2}").replaceAll("⊗","\\otimes ").replaceAll("τ","\\tau ")
    .replaceAll("Ω","\\Omega ").replaceAll("Δ","\\Delta ").replaceAll("Φ","\\Phi ")
    .replace(/\b(sin|cos)\(/g,"\\$1(").replace(/^(CZ|SWAP|CNOT)$/,"\\mathrm{$1}")
    .replaceAll("₀", "_0").replaceAll("₁", "_1").replaceAll("₂", "_2")
    .replaceAll("°", "^{\\circ}").replaceAll("ϕ", "\\phi ")
    .replaceAll("φ", "\\phi ").replaceAll("ε", "\\varepsilon ")
    .replaceAll("π", "\\pi ").replaceAll("θ", "\\theta ").replaceAll("ψ", "\\psi ")
    .replaceAll("⟨", "\\langle ").replaceAll("⟩", "\\rangle ").replaceAll("†", "^{\\dagger}")
    .replaceAll("%", "\\%").replaceAll("→", "\\to ");
}

// Expose a single readable label per formula to text consumers. The
// font metrics, glyphs and zero-width spacers are private drawing details.
const drawings = new WeakMap<HTMLElement, ShadowRoot>();
export function typeset(node: HTMLElement, source: string) {
  let root = drawings.get(node);
  if (!root) {
    root = node.attachShadow({ mode: "closed" });
    root.adoptedStyleSheets = [sheet];
    drawings.set(node, root);
  }
  root.innerHTML = katex.renderToString(source, { output: "html", trust: false, strict: "ignore" });
}

export function Unitary({ spec }: { spec:string }) {
  const [axis,angle] = spec.split(", angle ");
  return <>{angle ? <><Tex>{axis.replace("axis ","")}</Tex>, <Tex>{angle}</Tex></> : prose(spec)}</>;
}

export const Tex = memo(function Tex({ children, source }: { children: string; source?: string }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => typeset(ref.current!, source ?? latex(children)), [source, children]);
  return <qg-math ref={ref} role="math" aria-label={children} className="tex">{children}</qg-math>;
});

// Split math embedded in explanatory text without italicising prose.
export function prose(text: string) {
  return text.split(/(\|[^|\s⟩]{1,12}⟩|√X(?:⁻¹)?|Φ⁺|[+-][xyz]\b|[A-Z]⁻¹|\b(?:[XYZHST]|CZ|CNOT|SWAP)\b|[A-Z][₀₁₂]|[θφϕπψετΩΔ](?:\/\d+|²)?|[−-]?\d+(?:\.\d+)?(?:°| deg\b)|\((?:2?π|π\/\d+)\)_(?:\{.+?\}|[xy]))/g)
    .map((part,i) => i%2 ? <Tex key={i}>{part}</Tex> : part);
}
