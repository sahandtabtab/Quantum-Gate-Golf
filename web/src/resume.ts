type Track = "campaign" | "lab";

const key = (track: Track) => "qubit-golf-resume-" + track;

const activeTrack="qubit-golf-last-track";

export function lastTrack(): Track {
  try {
    const saved=localStorage.getItem(activeTrack);
    return saved==="lab" || (!saved && !lastLevel("campaign") && lastLevel("lab")) ? "lab" : "campaign";
  } catch { return "campaign"; }
}

export function rememberLevel(track: Track, id: string) {
  try { localStorage.setItem(key(track), id); localStorage.setItem(activeTrack, track); } catch { /* Storage is optional. */ }
}

export function lastLevel(track: Track) {
  try { return localStorage.getItem(key(track)); } catch { return null; }
}

export function forgetLevels() {
  try {
    localStorage.removeItem(activeTrack);
    localStorage.removeItem(key("campaign"));
    localStorage.removeItem(key("lab"));
  } catch { /* Storage is optional. */ }
}

// Campaign levels unlock in order within their own course. In the lab all
// missions are open, so a player can resume any unfinished experiment.
export function resumeLevel<T extends { id: string }>(
  levels: readonly T[],
  records: Record<string, { solved: boolean }>,
  group: (item: T) => string,
  track: Track,
) {
  const id = lastLevel(track);
  const last = levels.find(item => item.id === id);
  const open = (item: T) => !records[item.id]?.solved;
  if (last) {
    if (track === "lab" && open(last)) return last;
    const next = levels.find(item => group(item) === group(last) && open(item));
    if (next) return next;
  }
  return levels.find(open);
}
