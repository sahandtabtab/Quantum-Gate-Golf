import { createContext } from "react";

// Use the same inks for the WebGL and SVG diagrams, their labels and the
// equation. The second and third probes keep their identities on both papers.
export const boardNames = {
  light: "Light", charcoal: "Dark", minimalLight: "Minimal Light", minimalDark: "Minimal Dark",
};

export const palettes = {
  minimalLight: {
    ink: "#171717", probes: ["#171717", "#595959", "#868686"],
    target: "#393939", phase: "#575757", axis: "#575757",
    pinned: ["#575757", "#737373", "#909090"],
  },
  minimalDark: {
    ink: "#f2f2f2", probes: ["#f2f2f2", "#b2b2b2", "#858585"],
    target: "#c4c4c4", phase: "#aaaaaa", axis: "#aaaaaa",
    pinned: ["#aaaaaa", "#999999", "#808080"],
  },
  charcoal: {
    ink: "#f2f4ea", probes: ["#72d6f5", "#ffb680", "#d3a9fc"],
    target: "#ffda62", phase: "#79e3b0", axis: "#ffd469",
    pinned: ["#cceeff","#ffd580","#f4c3ff"],
  },
  light: {
    ink: "#172535", probes: ["#005ba3", "#b44b1a", "#74359c"],
    target: "#ad5800", phase: "#08765e", axis: "#a45503",
    pinned: ["#506d8b","#925620","#805984"],
  },
};

export type Board = keyof typeof palettes;
export type Ink = typeof palettes[Board];
export const DiagramInk = createContext<Ink>(palettes.light);
