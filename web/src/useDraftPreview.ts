import { useLayoutEffect, useRef, useState } from "react";

type Cursor<T> = { gates: T[]; step: number };

// Move along the actual gate paths. Retract the part that changed, then
// draw the replacement from the common state, even mid-rotation. This also
// works for mixed states, where undoing a gate means reviewing earlier
// simulation samples, not applying a fictitious inverse quantum channel.
export function transition<T>(from: Cursor<T>, gates: T[]) {
  let shared = 0;
  while (shared < gates.length && gates[shared] === from.gates[shared]) shared++;
  const pivot = Math.min(shared, from.step);
  const back = from.step - pivot;
  const ahead = gates.length - pivot;
  const ease = (t: number) => t * t * (3 - 2 * t);
  const duration = Math.min(440, 260 * (back + ahead));
  return {
    duration,
    at(ms: number): Cursor<T> {
      if (ms >= duration) return {gates, step: gates.length};
      const distance = (back + ahead) * Math.max(0, ms) / duration;
      if (distance < back) return {gates: from.gates, step: from.step - back * ease(distance / back)};
      return {gates, step: ahead ? pivot + ahead * ease((distance - back) / ahead) : pivot};
    },
  };
}

// The lab timelines use elapsed time, while a draft edit is addressed by
// gate index. Short and long pulses need their own conversion intervals.
export function timeAtStep(times: number[], step: number) {
  const i = Math.floor(step);
  return i + 1 >= times.length ? times.at(-1)! : times[i] + (times[i + 1] - times[i]) * (step - i);
}

export function stepAtTime(times: number[], t: number) {
  const i = times.findIndex(time => time > t);
  return i < 0 ? times.length - 1 : i - 1 + (t - times[i - 1]) / (times[i] - times[i - 1]);
}

// Draft previews have no run callbacks. A new edit takes over the last
// displayed frame without queueing work or modifying the replay buffer.
export function useDraftPreview<T>(draft: T[], played: T[], step: number) {
  const [enabled, setEnabled] = useState(false);
  const [cursor, setCursor] = useState<Cursor<T>>({gates: played, step});
  const current = useRef(cursor);
  const request = useRef(0);
  useLayoutEffect(() => {
    if (!enabled) current.current = {gates: played, step};
  }, [enabled, played, step]);
  function show(frame: Cursor<T>) {
    current.current = frame;
    setCursor(frame);
  }
  useLayoutEffect(() => {
    if (!enabled) return;
    const path = transition(current.current, draft);
    if (!path.duration || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show(path.at(path.duration));
      return;
    }
    const start = performance.now();
    function tick(now: number) {
      show(path.at(now - start));
      if (now - start < path.duration) request.current = requestAnimationFrame(tick);
    }
    tick(start);
    return () => cancelAnimationFrame(request.current);
  }, [enabled, draft]);
  return {
    live: enabled ? cursor : null,
    preview: () => setEnabled(true),
    stop: () => setEnabled(false),
    seek: (step: number) => {
      cancelAnimationFrame(request.current);
      show({gates: draft, step: Math.max(0, Math.min(step, draft.length))});
    },
  };
}
