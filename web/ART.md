# Graphics, audio and font credits

## Graphics

The interactive figure uses a right-handed Bloch frame with positive z up. The north and south poles are the computational basis states. Dragging rotates the camera and leaves the physical state unchanged.

- `src/Showcase.tsx` drives both the home preview and full demonstrations from the same simulated states. The preview pauses when the tab is hidden and starts still for people who prefer reduced motion. The Pulse sandbox exhibit draws a sampled raised cosine and uses the same rotating and laboratory trajectories as the free editor.
- `src/PulseScene.ts` shares the sphere, arrows and ensemble buffers with the other experiments. It draws the predicted path, its endpoint and the pinned comparison directly from `src/pulse.ts`. The four board palettes are defined in `src/ink.ts` and `src/lobby.css`.
- `src/Optics.ts` draws the unit contour, equator and axes in an orthographic projection. The view direction determines which half of a coordinate circle is hidden. Simple and Extended HUDs share the same labeled axes and camera framing. Presentation mode hides the axes and equator. Full detail adds the two vertical coordinate circles.
- `src/Polar.ts` illustrates a normalized pure state. The vertical dashed line ends at its projection on the equatorial plane. Gold marks the polar angle and green marks the azimuth. The equation uses the same colors.
- `src/Traces.ts` follows each gate around its physical axis through the signed pulse angle. Each dot in an ensemble corresponds to a simulated spin. The Interference lab uses `src/interferenceState.ts` and `src/StatePanel.tsx` to show the conditional spin, the path qubit or both reduced states.
- `src/SceneFallback.tsx` supplies a projected SVG diagram for browsers without WebGL.
- `src/Tex.tsx` typesets formulas with [KaTeX](https://katex.org/). Axis labels are projected from the 3D scene into screen coordinates so they stay upright and crisp during orbit.

The screenshots in [the README](../README.md) are browser captures of Qubit Golf. The game draws the setup diagrams in `src/Interference.tsx` and the interface icons in `src/Icon.tsx` using SVG. The site icon is in `public/icon.svg`.

The retired title and course illustrations (`fairway.webp` and `courses.webp`) were generated for this project with OpenAI’s image generation tool. Commit `2d55385` records the original prompts. Commit `a44e11f` removed the illustrations from the game.

## Audio

The project used OpenAI’s Sound tool to generate audio for the game. The three MP3 files in `src/audio/` play locally through the Web Audio API.

| File | Use in the game |
| --- | --- |
| `stillwater.mp3` | Ambient instrumental loop with a crossfade at the seam |
| `resonance.mp3` | Looped gate hum shaped by pulse progress |
| `arrival.mp3` | Short chord on completion |

The loop and hum entered the project in `24a47cb`, followed by the completion cue in `ee4e0fa`. The game also synthesizes short interface sounds in the browser. Playback and volume controls are in `src/signal.ts` and `src/App.tsx`.

## Fonts and third-party notices

The interface uses [CMU Serif](https://fontsource.org/fonts/cmu-serif) from the Computer Modern Unicode family. Vite bundles Fontsource's local WOFF2 subsets. The [SIL Open Font License](public/fonts/CMU-Serif-OFL.txt) accompanies the fonts.

Vite collects the installed licenses for React, React DOM, Scheduler, Three.js, KaTeX and CMU Serif in `THIRD_PARTY_NOTICES.txt` at the root of the built website. The standalone HTML embeds notices in its `third-party-notices` template.
