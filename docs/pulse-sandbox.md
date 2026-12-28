# Pulse sandbox

Open **Sandbox → Pulse sandbox**. Drag across any waveform row. The solid path ends at the tip of the Bloch vector for the selected time. The pale continuation ends at an open circle, the predicted final state. On a phone, the controls and analysis are below the drawing area.

The starting pulse is a resonant rectangular drive along $+x$. At a Rabi frequency of 10 kHz a half-turn takes $T_\pi=1/(2\times 10{,}000\,\mathrm{Hz})=50\,\mathrm{µs}$. The Larmor frequency is 10 MHz, so the lab frame shows 500 revolutions during that time. Set $\omega_0/(2\pi)$ to 60 kHz for three turns. **Default pulse** restores the starting settings. **Undo** brings your draft back.

Time and frequency fields choose a convenient SI prefix after each edit. A number alone uses the displayed unit. You can also type a different unit. For example, replace **50 µs** with **1.5 ms** or **1500**. Both entries give the same duration. You can type **us** for **µs**.

![The extended HUD with a lab-frame spiral, rotating-frame fields and synchronized magnetization plot](pulse-sandbox.jpg)

## Try a spin inversion

To reproduce **Sketch a waveform. See the evolution** from the showcase, use a raised cosine with 15 lab-frame revolutions.

1. Choose **Default pulse**. Change **Duration** to 1.5 µs and leave $\omega_0/(2\pi)$ at 10 MHz.
2. Choose **Raised cosine**, then **Apply preset**. Play in **Rotating frame**. At half time the spin points along $+y$.
3. Switch to **Lab frame** during playback or while paused. The spin makes 15 revolutions about the vertical axis during the inversion. At half time it points along $-y$.
4. Pin the waveform and change one row. The dashed lines retain the original path and field samples. The horizontal position in both waveforms represents the same fraction of their respective durations.

The example samples the following field at the midpoint of each slice. Its integrated area is $\pi$.

$$
b_x(t) = \frac{\pi}{T}\left[1-\cos\left(\frac{2\pi t}{T}\right)\right],
\qquad b_y(t)=b_z(t)=0,\quad 0\le t\le T.
$$

For any duration $T$ in seconds, choose $\omega_0/(2\pi)$ equal to $15/T$ Hz for 15 turns. Reapply the preset after changing duration if you want the same pulse area. Changing duration alone stretches the existing samples in time.

## Editing and playback

- Use **Freehand**, **Line**, **Rectangle** or **Erase** in either direction. One stroke is one undo. Escape cancels a stroke.
- Enable **Snap** to draw repeatable amplitudes. Select the step beside it and choose **0.1**, **0.25** or **0.5**, or enter a custom step and press **Set**. With **0.25**, try drawing rectangles at +1, −0.5 and +0.75. In Hz mode you can enter a frequency such as **250 Hz**. Each mode remembers its step during the session.
- While you draw, faint lines mark the available levels and a stronger line tracks your value. For very fine steps only a subset of lines is shown. The up and down keys move to the next level. Changing Snap leaves existing samples untouched.
- Focus a row with Tab. Left and right choose samples, up and down adjust the amplitude, and Delete zeros the sample. Use Home and End for the first and last sample. Ctrl or ⌘ with Z undoes an edit. Add Shift to redo.
- Set 2–1,024 samples. Regridding averages over the new time cells to preserve each component's area. Noncommuting rotations can still yield a different final state. The vertical range expands to show a larger waveform or pin.
- Open **Sample editor and transforms** for exact numeric entries, smoothing, scaling, time reversal, sign inversion and clearing. Press Enter or leave a numeric field to commit. Choose one channel or all three. All presets are editable.
- Choose **Extended HUD → Edit fields** to change **Field units**, **Min. range**, **Resonance offset** and **Channels**. The defaults are normalized values, a minimum range of ±1 and zero offset. Under **Channels**, **Show** controls visibility and **Drive** controls whether a row contributes to the Hamiltonian. The static offset is independent of the programmed rows.
- **Play** follows the current draft. Use Space to pause or resume, or drag the time slider. **Loop** repeats. **Replay** shows the last completed run even after edits. **Back to draft** restores the current editor.
- Edit parameters or redraw a waveform during playback to see the new trajectory at the same fraction of the pulse. Scrubbing pauses playback. A manual pause stays in effect while you edit.
- Press **F** or use the expand icon to enter **Focus mode**. Drag to orbit the enlarged sphere. The lower-left inset tracks the visible channels and any pinned pulse. Press **Esc** or use the collapse icon to return.
- Select the save icon to **Export GIF**. Each file shows one full pass and uses your camera, theme, frame, duration and loop setting. **Include waveforms** adds the plot below the sphere or in the corner in Focus mode. The browser generates the file locally.
- **Resolution** defaults to **2×**, giving 1280 × 1280 pixels for a single sphere, or 1280 × 1640 with waveforms below. Choose a preset or **Custom width** to set the width in pixels. The height follows the layout automatically. A smaller resolution uses less memory and exports faster.
- GIF timing is rounded to the nearest 10 ms. The exporter samples about 25 frames per second, up to 720 frames for a long pass. Fast precession can look slower or reversed between frames. Use a longer animation duration or the rotating frame to see the motion more clearly.
- **Animation duration** sets the viewing time for a full pass, including each loop and replay. For example, a 50 µs pulse plays in 4 seconds by default. Set a longer animation duration to resolve more turns during fast precession. This leaves the physical pulse and its final state unchanged.
- The working waveform saves locally. **Saved waveforms** lets you save a named version, update it, duplicate it or load a copy. Gate circuits use separate storage. Pins, undo history and completed runs last for the current editor session.

## Field and frame conventions

The three programmed channels always specify the rotating-frame field. Enter the channel multipliers $\Omega_x/(2\pi)$, $\Omega_y/(2\pi)$ and $\Omega_z/(2\pi)$ in Hz. In **Normalized** mode a value of 0.5 on a 10 kHz channel gives 5 kHz. **Hz** shows each component $b_i(t)/(2\pi)$ directly. Switching units preserves the physical waveform. Editing a multiplier rescales its entire row in either mode.

$$
\mathbf b(t) = b_x(t)\hat{\mathbf x} + b_y(t)\hat{\mathbf y} + b_z(t)\hat{\mathbf z}
$$

$$
H(t)=-\mathbf b(t)\cdot\boldsymbol{\sigma}/2,\qquad
\hbar=1,\qquad \dot{\mathbf M}(t)=\mathbf M(t)\times\mathbf b(t).
$$

During each slice all components act together. A constant field gives a signed rotation of $-|\mathbf b|\Delta t$ about its direction. A positive $b_x$ tips a north-pole spin toward $+y$.

Enter $\omega_0/(2\pi)$ and all resonance offsets in Hz. The simulator multiplies frequencies by $2\pi$ for the angular frequencies in the equations. The frames coincide at $t=0$. With active right-handed rotations,

$$
\mathbf M_{\mathrm{lab}}(t)=R_z(-\omega_0 t)\mathbf M_{\mathrm{rot}}(t),
\qquad
\mathbf b_{\mathrm{lab}}(t)=R_z(-\omega_0 t)\mathbf b_{\mathrm{rot}}(t)+\omega_0\hat{\mathbf z}.
$$

The field vector uses the frame on screen. **Extended HUD** shows its components, the magnetization plot, probabilities and, for a pure input, complex amplitudes and the full unitary at the playhead. The sphere and time plot share a cursor. Axis labels stay fixed when switching frames. The renderer samples at least 40 points per turn along the path using an upper bound on rotation speed. If more than 16,384 intervals would be needed, the sphere shows only the turns near the playhead. You can still scrub the entire pulse. Lower the frequency or shorten the pulse to see the full magnetization plot.

## Comparing experiments

- **Single spin** accepts presets, polar and azimuthal angles in degrees, or a point selected on the visible hemisphere. Orbit to expose the far side.
- **Unitary probes** sends $|0\rangle$, $|+x\rangle$ and $|+y\rangle$ through the same field. Select a ket to isolate it. Select it again to restore all three. With a pin, state match is $|\langle\psi_{\rm pin}|\psi\rangle|^2$ and gate match is $|\operatorname{Tr}(U_{\rm pin}^\dagger U)|/2$. Without an isolated probe, the state comparison uses the first input.
- **Ensemble** supports up to 401 members. Rabi inhomogeneity multiplies the transverse components only. Static resonance offsets add to the longitudinal component, including in idle slices. Each member keeps the same offset for the whole sequence. All members use one reference frequency.
- Uniform spread is a half-width. Gaussian spread is one standard deviation. A combined sweep pairs deterministic samples from both distributions. During a stroke the editor previews up to 25 representative members plus the inspected member. Release to recompute the complete ensemble.
- Dots represent members, spokes sample the distribution and the main vector shows mean magnetization. **Inspect member** adds that spin's trajectory. **Extended HUD** shows final components versus offset or drive scale. For combined errors, choose **Both · heatmap** to inspect one final component across the two-dimensional sweep.

## Importing a mission

In **Pulse control**, choose **Explore in Sandbox**. The mission convention is a positive angle of $\pi d\Delta t$ for a drive $d$ along one axis. The sandbox therefore imports each component as $-d/2$ Hz and keeps each 250 ms slice. It converts the static detuning with the same minus sign. **Broadband inversion** retains calibration error on all three axes, distinct from transverse Rabi error.

Return with **Pulse control** at the top left. The transfer leaves mission results, draft and replay untouched. The previous sandbox waveform is the first undo point after importing.
