# Visual design

The interactive figure uses a right-handed Bloch frame with positive z up. The north and south poles are the computational basis states. Dragging rotates the camera and leaves the physical state unchanged.

- `src/Showcase.tsx` drives both the home preview and full demonstrations from the same simulated states. The preview pauses when the tab is hidden and starts still for people who prefer reduced motion.
- `src/Optics.ts` draws the unit contour, equator and axes in an orthographic projection. The view direction determines which half of a coordinate circle is hidden. The simple HUD keeps just the equator and allows the sphere to fill more of the view. Extended HUD restores the labeled axes. Full detail adds the two vertical coordinate circles.
- `src/Polar.ts` illustrates a normalized pure state. The vertical dashed line ends at its projection on the equatorial plane. Gold marks the polar angle and green marks the azimuth. The equation uses the same colors.
- `src/Traces.ts` follows each gate around its physical axis through the signed pulse angle. Each dot in an ensemble corresponds to a simulated spin. Interference uses two vertical probability bars. A pair of local arrows shows the two reduced Bloch vectors.
- `src/SceneFallback.tsx` supplies a projected SVG diagram for browsers without WebGL.
- `src/Tex.tsx` typesets formulas with [KaTeX](https://katex.org/). Axis labels are projected from the 3D scene into screen coordinates so they stay upright and crisp during orbit.

The interface uses [CMU Serif](https://fontsource.org/fonts/cmu-serif) from the Computer Modern Unicode family. Vite bundles Fontsource's local WOFF2 subsets. The standalone build includes the font files, their SIL Open Font License, and the KaTeX license.
