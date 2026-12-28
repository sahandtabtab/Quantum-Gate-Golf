# Qubit Golf

A quantum puzzle game about reaching a target in as few gates as possible. It runs in a desktop or mobile browser. WebGL 2 powers the 3D view. If a graphics context is unavailable or lost, the game switches to an interactive SVG projection.

[Play the published game](https://sahandtabtab.github.io/Quantum-Gate-Golf/) · [Run a local copy](#development)

![Qubit Golf in the default minimal view](docs/qubit-golf.jpg)

The home screen cycles through six live simulations. Use the arrows to choose one, or pause and drag the sphere to examine a path. **Watch showcase** opens the selected demonstration with a timeline and explanation. Click the animation title in either view to try the activity in its lab or sandbox. The third demonstration, **Sketch a waveform. See the evolution**, shows the same inversion tracing a meridian and then a spiral.

**Game modes** lists three courses and six labs. The progress counter covers 60 challenges, with 31 course levels and 29 lab missions. Course levels unlock in sequence. You can try any lab immediately. **Continue** remembers where you were playing.

**Play now** starts the campaign. Drag gates from the toolbox onto the wire. Gates act from left to right. The sphere previews each edit immediately. Editing again interrupts the animation, even during playback. Press **RUN** to record and score your circuit. In the first course the initial state is |0⟩ and the gold point marks the target. Drag to orbit. Use the crosshair to return to the original view.

**How to play → Gates** lets you compare the physical path, complex amplitudes and Z probabilities for four inputs. Try S and its inverse on |+x⟩. Their measurement odds agree in Z even though the Bloch vectors turn in opposite directions.

### Display and sound

The save icon on a Bloch sphere exports a silent animated GIF in your browser. In a course, lab or circuit sandbox it captures the last run at the selected speed. In Showcase it captures the current demonstration. Pulse sandbox also offers **Focus mode** (F), an enlarged sphere with a live waveform inset. Choose whether to include the waveforms when exporting and set **Loop** for a repeating GIF.

In courses and the single-qubit circuit editor the **Simple** HUD keeps the labeled Bloch sphere, objective and circuit in view. Use **Extended HUD** in the top bar or press **I** for state and probe readouts and mode-specific tools. Switch during a shot to inspect the math. **F** enters presentation mode and hides the circuit too. The game remembers your HUD preference.

Music starts when the game opens. If your browser blocks autoplay, click, tap or press a key in the game to start it. The hum follows each gate and fades on pause. Use **Settings → Ambient music** and **Sound effects** to mix them separately. The speaker button mutes both.

## Sandbox

Choose **Sandbox** on the home screen to experiment without scores or gate targets. Switch modes at the top of the editor. The single-qubit circuit, pair circuit and waveform keep separate drafts while you switch.

- **Single state** starts from a preset or a point you choose on the sphere.
- **Unitary probes** runs the same circuit on three perpendicular vectors. Watch how one rotation moves all three.
- **Pair sandbox** gives you two wires, entangling gates and a choice of detector bases. Try H on A followed by A → B to prepare a Bell pair. You can also enter this editor through **Two-qubit lab**.
- **Pulse sandbox** lets you draw three control fields, then follow one spin, three probes or an ensemble. The [pulse guide](docs/pulse-sandbox.md) covers drawing tools, units, frame conventions, and response plots.

### Spin inversion

In **Pulse sandbox**, choose **Default pulse** for a 10 kHz rectangular drive and a 10 MHz Larmor frequency. The spin flips from $|0\rangle$ to $|1\rangle$ in 50 µs. For the showcase's 15-turn spiral, follow the [raised cosine example](docs/pulse-sandbox.md#try-a-spin-inversion).

## Campaign

| Course | Levels | Goal |
| --- | ---: | --- |
| State transfer | 18 | Reach 99.9% squared overlap with the target state. |
| Unitary design | 10 | Match a rotation on the whole sphere. Reach 99.9% gate fidelity measured by half the absolute trace of V†U. |
| Robust gate design | 3 | Use the specified number of pulses and reach 99.8% fidelity with 10% systematic overrotation. |

Prepare the first three equatorial states to earn your first milestone. Completing each course or lab earns a distinction and marks the mode with a trophy. Clear all 31 course levels and 29 lab missions in any order to earn the **Certified Quantum Engineer!** certificate. Open it again from the main menu. Daily puzzles, arcade modes and free play are optional.

First clears in the courses earn XP. **Gate hint** spends 220 XP to append one gate from a shortest solution that keeps your draft intact. If the draft already meets the goal or you need to edit a gate to finish within the limit, you keep your XP.

In **Unitary design**, select a probe below the sphere to follow its path. The gold point marks its target. **Match** shows that probe’s squared overlap with its target as you run or scrub. Select the same probe again to restore all three paths. This also works in Robust X and shared rotation challenges.

Try Z in **Design X gate**. Both gates take |+y⟩ to |−y⟩, so that probe matches perfectly. Now select |0⟩. Z leaves it at the north pole and X takes it to the south pole. Gate fidelity compares the whole rotation and gives this shot 0%.

**Settings → Theme** offers **Light** (default), **Dark**, **Minimal Light** and **Minimal Dark**. The two-tone button switches light and dark within your chosen color or monochrome pair. The game remembers your choice. On a course selection screen the diagram shows the angles of a pure state. The gold arc measures tilt from the north pole and the green arc measures azimuth from the positive x axis. Both match the colors in the equation.

On the sphere, the solid half of the equator faces you. The dashed half is behind the center. The gold dashed diameter marks the active gate axis, and the path follows the full signed rotation. Choose **Full** to add the other two coordinate great circles. **Settings** also lets you set playback speed, mute sound, or reset progress. Records, settings and saved drafts stay in local browser storage. Progress reset preserves saved circuits.

## Quantum lab

| Experiment | Missions | Try this |
| --- | ---: | --- |
| Two-qubit lab | 12 | Create a Bell pair, change detector bases, then measure A on a copy and inspect B. |
| Interference | 3 | Control the “Bright” and “Dark” probabilities by pulsing one branch of a superposition. |
| Ensemble | 3 | Steer 401 spins with a common pulse sequence. Scan individual offsets to see which spins miss. |
| Spin echo | 3 | Refocus phase spread caused by a static detuning. Contrast it with drift and irreversible decay. |
| Open systems | 3 | Use dephasing and relaxation to reach points *inside* the Bloch sphere. |
| Pulse control | 5 | Shape the driving field and test the same waveform across an ensemble of spins. |

The lab records best results separately from campaign XP. Most experiments start with an editable example. Gate and pulse sequences update the spheres and readouts as you edit. **Run** checks the mission and **Replay** plays the last recorded sequence. **How it works** explains each mission. Pause and scrub through a run, switch the comparison trace, and drag across the smaller graph to inspect the state or preview a measurement.

### Interference

The introduction explains how the two paths interfere. The setup selector above the diagram lets you change the physical realization. Run the preset in **The hidden sign**. Compare the interferometer, double slit, Stern–Gerlach, Ramsey and circuit diagrams. Switching setups keeps your pulse sequence and the same instant on the timeline.

**Conditional spin** follows the spin on path B. **Path qubit** shows how much interference remains. **Both qubits** shows the path and spin reductions of the same four-dimensional state. Expand **Amplitudes** to see its four complex coefficients as you scrub. The book icon opens the instructions, the physical realizations and a short derivation.

![Path and spin Bloch spheres with the four amplitudes during Quarter phase](docs/interference.jpg)

### Pulse control

Drag across the x, y or z row to shape a pulse. Each slice lasts 0.25 time units, so a unit drive on one axis turns the spin through π/4 per slice. Watch the worst fidelity as you edit, then run the waveform to score it.

**Rabi inhomogeneity** scales the transverse drive across the ensemble. **Resonance offsets** adds a constant offset along z for each spin, even during idle slices. Try comparing a simple pulse with a sequence that changes direction halfway through.

**Explore in Sandbox** copies the current drive, initial spin and error distribution into a free experiment. The top-left arrow returns to the same mission with its draft, replay and progress intact.

### Two-qubit lab

![A Bell pair in the two-qubit lab](docs/bell-pair.jpg)

The two spheres display the reduced states of A and B. A maximally entangled pure pair has concurrence 1 and both local Bloch vectors shrink to zero. The four joint amplitudes retain the phase information. Selecting detector bases changes the readout. A measurement collapses a copy, leaving the scored circuit untouched. The two-qubit Sandbox also lets you use a measurement outcome as a new input.

### Compare a pair with its target

In **The invisible sign**, run X on A alone. Both Bloch vectors reach the target rings, yet fidelity is zero. Choose **Compare target**. With both detectors set to Z, each state gives 01 or 10 with equal probability. Select **Try XX**. Now your pair always agrees and the target always disagrees. Changing the detector axes reveals the relative sign.

The table follows the displayed state, including a paused gate or a measured copy. The table compares its predictions with the target. The first letter in **XY** sets A to X and the second sets B to Y. A detector’s positive result is |+⟩ in X, |+i⟩ in Y and |0⟩ in Z.

When playback stops or pauses, the game suggests a setting only if it reveals a larger probability difference. It checks all nine X, Y and Z combinations, comparing the four outcome probabilities by total variation distance. Selecting **Joint state** brings back the amplitudes and measurement controls with your chosen axes. Changing axes leaves the circuit and score intact.

### Bell test

In the two-qubit lab, **Bell test** uses copies of the displayed state. Compare your circuit to a Bell pair or |00⟩. Adjust the four detector directions from +z toward +x. Select a column to see the corresponding two axes on the spheres.

Each correlation E is the probability of agreeing minus the probability of disagreeing. The CHSH combination S = E₀₀ + E₀₁ + E₁₀ − E₁₁ has a local bound of |S| ≤ 2. **How it works → Show maximum** sets up a Bell pair with |S| = 2√2. **Sample 400 pairs** draws 100 fresh copies per column. The measured value fluctuates and can cross a bound by chance. Only the exact prediction determines the result.

## Short games

- **Daily shot** generates a reachable state puzzle each local calendar day. Win once to extend the streak.
- **Gate Rush** gives you 60 seconds of decision time. Pick one of four gates to execute it immediately. A miss costs five seconds. **See why** overlays your attempt while the correct turn plays with the timer paused.
- **State Detective** gives you five unknown states to investigate. Measure fresh copies in X, Y or Z. Choose the best-supported candidate and rewind the evidence to see how the probabilities changed.

## Study and share a shot

Drag a gate or pulse from the toolbox to a gap to insert it, or onto the center of an existing gate to replace it. A full circuit still accepts replacements. Drag along the wire to reorder, or back to the toolbox to remove. Press **Esc** or drop elsewhere to cancel. In the two-qubit editor, aim at wire A or B for a single-qubit gate. Dropping midway uses the selected wire. Two-qubit gates move as a single column.

Click or tap a tool to append it. On a full wire, select a gate first to replace it. After a miss the last gate is ready to replace. Use **Delete** on a focused gate to remove it, or **Alt + ← / →** to move it. Extended HUD includes move and remove buttons. **Undo** and **Redo** treat each drop as one edit. The arrows at the ends of a long wire move between groups of eight gates. Hold a gate over an arrow to change pages. **Replay** uses the last run, including after you edit the draft. **Reset** clears the wire and its trail.

Choose **Pause** below the sphere to inspect a single-qubit run. Drag the slider through a rotation or use the arrows to stop at a gate boundary. Try pausing halfway through H on the first level. The Bloch vector has turned 90° around the diagonal axis and fidelity is 75%. **Resume** continues from the selected angle. If you scrub to the end, choose **Finish** to score the shot.

After a scored shot, the slider plots fidelity from 0% at the bottom to 100% at the top. Each interval spans one gate. Drag across the curve to follow the state. In Unitary design the curve tracks the whole gate even when you select one probe.

Try H then Z on **Find |+y⟩**. Choose **Peak** to see the Bloch vector meet the target 90° into Z. Choose **Finish** to see where the full 180° turn left it, at 50% fidelity. **Peak** appears when the shot reached a higher fidelity earlier. Only the finish counts toward your score.

In Sandbox, run X from |0⟩, select **Pin path**, append Z and run again. **Compare paths** shows a 100% state match and a 0% gate match. Both circuits send |0⟩ to the south pole. Select |+x⟩ to see the difference. X leaves that input in place and the extra Z sends it to |−x⟩.

In the comparison, the gold point marks the pinned output. The slider moves the Bloch vector through the last run. **State match** compares the two outputs for one input. **Gate match** uses the same trace overlap as Unitary design. Both ignore global phase. Robust comparisons apply the same overrotation to both paths. Closing the comparison leaves the main playhead, draft and score untouched.

![Three simultaneous probe trajectories and a scrubbed circuit](docs/three-probes.jpg)

The bookmark opens the **Circuit library**. Save and reload drafts, compare trajectories, or choose **Export Python** for a standalone NumPy script with your input states, gates and simulated outputs. In the single-qubit Sandbox, **Create challenge** converts a standard-gate draft to a link containing only the input, target and gate budget. Copy it or use **Pass & play** on the same device. Shared challenges award no campaign XP.

In Sandbox, enter initial angles or use the crosshair beside an input to select a state or rotation axis directly on the sphere.

### Explore pulse error

Select **Extended HUD**. In **Robust bit flip**, run a single 180° pulse around x. Open **Explore pulse error** and switch between **Ideal** and **Scored**. With ideal pulses the state reaches |1⟩. At ε = +0.1 the pulse turns through 198° and fidelity falls to 97.553%.

Close the experiment, choose **Pin path**, then use **Undo** and try a three-pulse circuit. Open the experiment again. Drag or tap the graph to vary the fractional error on every pulse in both circuits. The solid line follows your last run and the dashed line follows the pin. Both show fidelity against the ideal target. In **Robust X gate**, switching the probe changes the sphere while the graph keeps showing whole-gate fidelity.

The last column counts how many of 81 settings from −0.2 to +0.2 reach 99.8% fidelity. The single pulse reaches it at 11 settings. Can you widen the range? Only the run at ε = +0.1 with the required pulse count can clear the level.

The draft’s fidelity expansion estimates sensitivity near zero error. The smooth case uses centered differences with h = 0.001. At a simple zero of the trace overlap, an absolute-value term describes the cusp.

### Measure a single qubit

In Sandbox, select **Extended HUD** and run H from |0⟩. Start each experiment by selecting X in the readout.

- **Sample 100** measures 100 independently prepared copies. Every X result is |+x⟩. Switch to Z and sample again. Each copy has equal chances of giving |0⟩ and |1⟩.
- **Measure one** measures a single copy and opens its own sphere. The Bloch vector shows the copy and the gold point marks the original preparation. Select Z and press **Measure Z** twice. The first result has a 50% chance and the second always repeats it. Switch back to X. Both X outcomes now have a 50% chance because the Z measurement changed the state.

The table shows the last three outcomes and their probabilities just before each measurement. **Fresh copy** restores the original preparation. You can also pause during a gate and measure at that angle. Closing the experiment leaves the circuit and playhead untouched.

### Keyboard controls

| Key | Action |
| --- | --- |
| 1–8 | Add a gate in palette order |
| R | Run the draft |
| P | Pause or resume a single-qubit run, or finish at the endpoint |
| Backspace or Ctrl/Cmd + Z | Undo a circuit edit |
| Ctrl/Cmd + Shift + Z | Redo a circuit edit |
| Alt + ← / → | Move the focused gate one position |
| ← / → | Pause and step between gates, or fine-tune a focused slider |
| I | Toggle Simple and Extended HUD |
| F / Esc | Toggle or exit presentation |
| 1–4 in Gate Rush | Choose and run a gate |

## Play offline

From `web/`, run `npm ci` once and `npm run build:offline`. Open `offline/Qubit-Golf.html` from the repository root. The file includes the 3D engine, KaTeX, fonts and game code. You can copy it to another computer and open it in a browser without a server.

The browser may store progress for the local file separately from the hosted game. In offline mode, sharing gives you a challenge code beginning with `#` so your local file path stays private. Append the code to the game address on the other device or select **Pass & play**.

## Development

The live game is a React, TypeScript, Vite and Three.js app in `web/`. The Python files at the repository root are the original prototype. See [graphics, audio and font credits](web/ART.md).

Use a current Node.js 22 release with npm, as in CI. From the repository root, install the locked dependencies and start the local server.

```sh
cd web
npm ci
npm run dev
```

Open [the local game](http://127.0.0.1:5173/Quantum-Gate-Golf/). Keep the development server bound to the loopback address. The browser tests expect port 5173. With the server running, start a second terminal at the repository root.

```sh
cd web
npx playwright install chromium
npm run test:visual
npm run build
```

To verify the single-file build, run `npm run build:offline` followed by `npm run test:offline` in `web/`. The test runs Chromium with the network disabled.

The standard build writes the game and `THIRD_PARTY_NOTICES.txt` to `web/dist/`. GitHub Actions builds and publishes that directory to Pages on pushes to `main`. Git ignores dependencies, build outputs and test captures.

## Credits

Coding and documentation assistance by GPT-6.3 Astra.
