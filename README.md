# Qubit Golf

[Play Qubit Golf](https://sahandtabtab.github.io/Quantum-Gate-Golf/) in a desktop or mobile browser with WebGL 2.

Build a circuit from left to right, press **RUN**, and watch the qubit follow each gate’s rotation on a Bloch sphere. In the first course, the cyan arrow starts at |0⟩ and the coral rings mark the target. Drag the sphere to orbit it. Use the crosshair button to return to the starting view.

![Qubit Golf title screen with all three courses](docs/qubit-golf.jpg)

## Pick a challenge

| Course | Levels | Goal |
| --- | ---: | --- |
| State-to-state transfer | 18 | Land on a target state with at least 99.9% squared overlap. |
| Unitary design | 10 | Match a target rotation with at least 99.9% gate fidelity, measured by half the absolute trace of V†U. Follow the \|0⟩, \|+x⟩ and \|+y⟩ probes together. |
| Robust gate design | 3 | Use the exact number of pulses and reach 99.8% fidelity when every pulse runs 10% too long. |

Clear the 31 levels to earn the **Certified Quantum Engineer!** celebration. A first clear earns XP. A gate hint costs 220 XP and appends a gate to the draft. Campaign progress, daily streaks, the Gate Rush record and your preferences stay in local browser storage. Use **Settings** on the main menu to reset progress.

- **Daily shot** generates a reachable state puzzle for each local calendar day. A win extends your streak once per day.
- **Gate Rush** gives you 60 seconds of decision time. Choose one of four gates to run it immediately. Every hit earns 100 points plus a streak bonus up to 100. A miss costs five seconds. Select **See why** to play the correct turn with the timer paused.
- **Sandbox** supports initial states, three unitary probes, arbitrary Cartesian axes and signed rotations. It has no score or XP.

## Study a shot

Select a gate on the wire to move or remove it, or drag gates to rearrange them. The arrows at the ends of a long wire move between groups of eight gates. **Replay** always uses the last circuit you ran, even if you have edited the draft. **Reset** clears the circuit and its trail.

After a run, step backward and forward to inspect the path, state or probe outputs. The dashed line shows the rotation axis. Settings offers half, normal and double speed, plus a sound toggle.

![Three colored probes and their trajectories in Sandbox](docs/three-probes.jpg)

In Sandbox, try H from |0⟩ and press **Sample 100** in the Z basis. Then switch to X and sample again. The Z outcomes vary from shot to shot, while X always gives |+x⟩. Each dot uses a fresh copy of the prepared state.

In a robust challenge, the draft’s fidelity expansion estimates the leading dependence on the fractional error ε near zero using centered differences with h = 0.001. After a run, **Explore pulse error** plots fidelity from ε = −0.2 to +0.2. Scoring uses ε = 0.1. The curve and expansion are learning tools.

| Keyboard | Action |
| --- | --- |
| 1–8 | Add a gate in palette order |
| R | Run the draft |
| Backspace | Undo the last gate |
| ← / → | Review the last run |
| 1–4 in Gate Rush | Choose and run a gate |

## Development

The live game is a React, TypeScript, Vite and Three.js app in `web/`. The Python files at the repository root are the original prototype. [Artwork and font credits](web/ART.md) include the image prompts.

Use Node.js 22 as in CI. Start the local server in one terminal.

```sh
cd web
npm ci
npm run dev
```

Open the address printed by Vite, usually [the local game](http://127.0.0.1:5173/Quantum-Gate-Golf/). Run the checks from a second terminal with the server running on port 5173.

```sh
cd web
npx playwright install chromium
npm run test:visual
npm run build
```

The build writes to `web/dist/`. GitHub Actions publishes it to Pages on pushes to `main`.
