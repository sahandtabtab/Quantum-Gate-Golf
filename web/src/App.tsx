import { DiagramInk, palettes } from "./ink";
import { initialView } from "./coordinates";
import { Tex, prose, Unitary } from "./Tex";
import type { PickMode } from "./Picking";
import { forgetLevels, rememberLevel } from "./resume";
import { useCircuitDraft } from "./useCircuitDraft";
import { hintContinuation } from "./hints";
import { readChallenge } from "./challenge";
import { getAudioContext, effectOutput, playClear, RESULT_GAIN, useSoundtrack, useSignal } from "./signal";
import { Activity, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import Scene, { circuitSeconds } from "./Scene";
import {
  PROBE_INPUTS,
  PUZZLES,
  SANDBOX_PUZZLE,
  blochVector,
  customRotationGateName,
  directionLabel,
  evaluatePuzzle,
  fidelityExpansionForSequence,
  fidelityTrace,
  formatAngles,
  gateDescriptionForName,
  gateRotation,
  isPuzzleSolved,
  puzzleCases,
  stateFromBloch,
  sequenceStates,
  unitarySpecForPuzzle,
} from "./quantum";
import type { Puzzle, PuzzleCase, PuzzleResult, Vec3 } from "./quantum";

import {
  HINT_COST, RANK_XP, isPuzzleUnlocked, loadProgress, numberOrZero, puzzleModeFor, modeTitle, xpForPuzzle,
  puzzlesForMode, recordWin, saveProgress, type ProgressState,
} from "./campaign";
import { dailyPuzzle, dailyWin, dayLabel, loadDaily, localDay, saveDaily } from "./daily";
import Menu, { twoDigits } from "./Menu";
import { loadOptions, storeOptions, Tools, FullDetail, type Options } from "./Tools";
import { Icon } from "./Icon";
import { ResultCue } from "./ResultCue";
import Rush, { resetRush } from "./Rush";
import { PulseError } from "./PulseError";
import { Circuit, CircuitLibrary, useCircuitDrag } from "./Circuit";
import { useDraftPreview } from "./useDraftPreview";
import { usePhoneBoard } from "./usePhoneBoard";
import PulseSandbox from "./PulseSandbox";
import type { Pulse } from "./pulse";
import { PairSandbox, pairProgress, resetPairs } from "./PairLab";
import { LAB_LEVELS, LEVEL_COUNT, milestoneFor, type LabBook } from "./milestones";
import { resetDetective } from "./Detective";
import { labProgress, resetLab } from "./Lab";
import { Analysis, ProbePicker, Review, lessonFor, reviewResult } from "./Analysis";
import { ComparePaths } from "./ComparePaths";
import { describeTurn, gateFamily, gateSymbolText, plainMathText, renderGateSymbol, renderMathLabel } from "./notation";

const GATE_ORDER = ["X", "Y", "Z", "H", "S", "T", "SDG", "TDG"];
const ROBUST_GATE_ORDER = ["X45", "Y45", "X90", "Y90", "XM90", "YM90", "X180", "Y180", "XM180", "YM180", "XM360"];
const FIXED_ROBUST_EPSILON = 0.1;
const DEFAULT_SANDBOX_ROTATION_AXIS_X = "1";
const DEFAULT_SANDBOX_ROTATION_AXIS_Y = "0";
const DEFAULT_SANDBOX_ROTATION_AXIS_Z = "0";
const DEFAULT_SANDBOX_ROTATION_ANGLE = "90";
const AUDIO_VOLUME_MULTIPLIER = 2;

const DEFAULT_SANDBOX_THETA = "0";
const DEFAULT_SANDBOX_PHI = "0";
type SandboxProbeMode = "single" | "trio";
const CERTIFICATE_CONFETTI = Array.from({ length: 96 }, (_, index) => ({
  color: ["#11d5ff", "#ff4f72", "#ffd391", "#79f0bf"][index % 4],
  delay: `${(index % 24) * 90}ms`,
  drift: `${((index % 11) - 5) * 18}px`,
  duration: `${2600 + (index % 7) * 240}ms`,
  left: `${(index * 37) % 100}%`,
  rotation: `${index * 31}deg`,
}));

type GameView = "shared" | "rush" | "daily" | "levels" | "play" | "sandbox" | "pairSandbox" | "pulseSandbox" | "complete";

type ActiveRun = {
  token: number;
  puzzle: Puzzle;
  sequence: string[];
  result: PuzzleResult;
  milestone?: string;
};

function formatFidelityExpansion(expansion: { constant: number; linear: number; quadratic: number; absoluteLinear?: number }): ReactNode {
  if (expansion.absoluteLinear !== undefined) {
    return <Tex>{`F(ε) = 0.0000 + ${expansion.absoluteLinear.toFixed(3)}|ε| + O(ε²)`}</Tex>;
  }
  const threshold = 0.0005;
  const terms = [`${expansion.constant.toFixed(4)}`];
  let remainderOrder = 3;
  const addTerm = (coefficient: number, label: string) => {
    const sign = coefficient >= 0 ? "+" : "-";
    terms.push(`${sign} ${Math.abs(coefficient).toFixed(3)}${label}`);
  };

  if (Math.abs(expansion.linear) >= threshold) {
    addTerm(expansion.linear, "\u03b5");
    remainderOrder = 2;
  } else if (Math.abs(expansion.quadratic) >= threshold) {
    addTerm(expansion.quadratic, "\u03b5\u00b2");
  }

  return <Tex>{`F(ε) = ${terms.join(" ")} + O(ε${remainderOrder===2?'²':'³'})`}</Tex>;
}

function successThresholdForPuzzle(puzzle: Puzzle): number {
  return puzzle.successThreshold ?? 0.999;
}

export default function App() {
  const [options, setOptions] = useState(loadOptions);
  useSoundtrack(options);
  useEffect(() => storeOptions(options), [options]);
  useLayoutEffect(() => {
    document.documentElement.dataset.board = options.board;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",
      getComputedStyle(document.documentElement).getPropertyValue("--bg").trim());
  }, [options.board]);
  return <DiagramInk.Provider value={palettes[options.board]}>
    <FullDetail.Provider value={options.detail}>
      <div className={options.detail ? "detailed" : "minimal"}>
        <Game options={options} setOptions={setOptions} />
      </div>
    </FullDetail.Provider>
  </DiagramInk.Provider>;
}

function Game({ options, setOptions }: { options: Options; setOptions: (value: Options) => void }) {
  const [challenge, setChallenge] = useState(() => readChallenge(location.hash));
  const [view, setView] = useState<GameView>(challenge ? "shared" : "levels");
  const shared = view === "shared" ? challenge : null;
  const [daily, setDaily] = useState(loadDaily);
  const [today, setToday] = useState(() => localDay());
  const dailyLevel = useMemo(() => dailyPuzzle(today), [today]);
  const isDaily = view === "daily";
  const [puzzleId, setPuzzleId] = useState(PUZZLES[0]?.id ?? "plus_x");
  const wire = useCircuitDraft();
  const sequence = wire.gates;
  const [played, setPlayed] = useState<string[]>([]);
  const [replayNonce, setReplayNonce] = useState(0);
  const [reviewStep, setReviewStep] = useState<number | null>(null);
  const [progressStep, setProgressStep] = useState(0);
  const [comparison, compare] = useState<string[]>();
  const [focusedProbe, setFocusedProbe] = useState<number>();
  const [presenting, present] = useState(false);
  const simpleHud = !options.extended && !presenting;
  const toggleHud = () => setOptions({ ...options, extended: !options.extended });
  const [resetView, setResetView] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const paused = isRunning && reviewStep !== null;
  const playedStep = reviewStep ?? (isRunning ? progressStep : played.length);
  const preview = useDraftPreview(sequence, played, playedStep);
  const displaySequence = preview.live?.gates ?? played;
  const step = preview.live?.step ?? playedStep;
  const previewMoving = !!preview.live && (displaySequence !== sequence || step !== sequence.length);
  const activeGate = Math.max(0, Math.ceil(step) - 1);
  const [resultRevealed, setResultRevealed] = useState(false);
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const [labs, setLabs] = useState(labProgress);
  const [pairs, setPairs] = useState(pairProgress);
  const [milestone, setMilestone] = useState("");
  const [finale, setFinale] = useState(LAB_LEVELS.at(-1)!.id);
  const [initialLab, setInitialLab] = useState<string>();
  useEffect(() => {
    if (!milestone) return;
    const timer = window.setTimeout(() => setMilestone(""), 4200);
    return () => clearTimeout(timer);
  }, [milestone]);
  // Opening a lab from the certificate is a one-time navigation request.
  useEffect(() => { if (initialLab) setInitialLab(undefined); }, [initialLab]);
  const notice = milestone && <div role="status" className="milestone" key={milestone}>
    <Icon name="trophy" size={22} /><div><small>Milestone earned</small><strong>{milestone}</strong></div>
  </div>;
  function award(id: string, earned?: string) {
    if (earned === "complete") {
      setMilestone("");
      setFinale(id);
      setView("complete");
    } else if (earned) setMilestone(earned);
  }
  function book(records: LabBook["records"], save: (next: LabBook["records"]) => void): LabBook {
    return { records, record(updated, id) {
      save(updated);
      if (updated[id].solved) award(id, milestoneFor(id, {...progress, ...labs, ...pairs}));
    } };
  }
  const [earned, setEarned] = useState(0);
  const [hintNotice, setHintNotice] = useState("");
  const [picking, pick] = useState<PickMode | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const board = usePhoneBoard(view, presenting);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const [feedbackHeight, setFeedbackHeight] = useState(0);
  const axisRef = useRef<HTMLElement>(null);
  const [sandboxThetaDegrees, setSandboxThetaDegrees] = useState(DEFAULT_SANDBOX_THETA);
  const [sandboxProbeMode, setSandboxProbeMode] = useState<SandboxProbeMode>("single");
  const [sandboxPhiDegrees, setSandboxPhiDegrees] = useState(DEFAULT_SANDBOX_PHI);
  const [sandboxRotationAxisX, setSandboxRotationAxisX] = useState(DEFAULT_SANDBOX_ROTATION_AXIS_X);
  const [sandboxRotationAxisY, setSandboxRotationAxisY] = useState(DEFAULT_SANDBOX_ROTATION_AXIS_Y);
  const [sandboxRotationAxisZ, setSandboxRotationAxisZ] = useState(DEFAULT_SANDBOX_ROTATION_AXIS_Z);
  const [sandboxRotationAngleDegrees, setSandboxRotationAngleDegrees] = useState(DEFAULT_SANDBOX_ROTATION_ANGLE);
  const revealedRunKeyRef = useRef("");
  const activeRunRef = useRef<ActiveRun | null>(null);
  const runTokenRef = useRef(0);


  const [imported, transfer] = useState<Pulse>();
  const pairActive = view === "pairSandbox";
  const pulseActive = view === "pulseSandbox";
  const isSandbox = view === "sandbox" || pairActive || pulseActive;
  const sandboxInitialState = useMemo(
    () => stateFromBloch(
      degreesToRadians(clampNumber(parseDegreeInput(sandboxThetaDegrees, 0), 0, 180)),
      degreesToRadians(parseDegreeInput(sandboxPhiDegrees, 0)),
    ),
    [sandboxPhiDegrees, sandboxThetaDegrees],
  );
  const sandboxRotationAxis = useMemo<Vec3>(
    () => [
      parseDegreeInput(sandboxRotationAxisX, 1),
      parseDegreeInput(sandboxRotationAxisY, 0),
      parseDegreeInput(sandboxRotationAxisZ, 0),
    ],
    [sandboxRotationAxisX, sandboxRotationAxisY, sandboxRotationAxisZ],
  );
  const sandboxRotationAxisNorm = Math.hypot(...sandboxRotationAxis);
  const sandboxRotationAngle = parseDegreeInput(sandboxRotationAngleDegrees, 90);
  const sandboxCustomRotationGate = sandboxRotationAxisNorm > 1e-8
    ? customRotationGateName(sandboxRotationAxis, sandboxRotationAngle)
    : null;
  const sandboxCustomRotationLabel = sandboxCustomRotationGate ? gateSymbolText(sandboxCustomRotationGate) : "R_n";
  const sandboxCases = useMemo<PuzzleCase[]>(() => {
    if (sandboxProbeMode === "trio") {
      return sandboxUnitaryProbeCases();
    }

    return [
      {
        label: "Custom state",
        startLabel: "|ψ₀⟩",
        targetLabel: "|ψ⟩",
        startState: sandboxInitialState,
        targetState: sandboxInitialState,
      },
    ];
  }, [sandboxInitialState, sandboxProbeMode]);
  const sandboxPuzzle = useMemo<Puzzle>(() => ({
    ...SANDBOX_PUZZLE,
    targetState: sandboxCases[0]?.startState ?? sandboxInitialState,
    cases: sandboxCases,
  }), [sandboxCases, sandboxInitialState]);
  const puzzle = shared ? shared : isSandbox ? sandboxPuzzle : isDaily ? dailyLevel : PUZZLES.find((item) => item.id === puzzleId) ?? PUZZLES[0];
  const puzzleKind = puzzle.kind ?? "target";
  const isRobust = Boolean(puzzle.robust);
  const activeOverrotationEpsilon = isRobust ? FIXED_ROBUST_EPSILON : 0;
  const puzzleSuccessThreshold = successThresholdForPuzzle(puzzle);
  const activePuzzleCases = useMemo(() => puzzleCases(puzzle), [puzzle]);
  const primaryCase = activePuzzleCases[0];
  const activePuzzleMode = puzzleModeFor(puzzle);
  const activeModePuzzles = isSandbox || isDaily || shared ? [] : puzzlesForMode(activePuzzleMode);
  const puzzleIndex = Math.max(0, activeModePuzzles.findIndex((item) => item.id === puzzle.id));
  const allowedGateSet = useMemo(() => new Set(puzzle.allowedGates ?? (isRobust ? ROBUST_GATE_ORDER : GATE_ORDER)), [isRobust, puzzle]);
  const gateLimitReached = sequence.length >= puzzle.gateLimit;
  const activeGateOrder = isRobust ? ROBUST_GATE_ORDER : GATE_ORDER;
  const visibleGateOrder = activeGateOrder.filter((gateName) => allowedGateSet.has(gateName));
  const states = useMemo(
    () => sequenceStates(displaySequence, primaryCase.startState, activeOverrotationEpsilon),
    [activeOverrotationEpsilon, displaySequence, primaryCase],
  );
  const keyVectors = useMemo(() => states.map(blochVector), [states]);
  const ghostVectors = useMemo(() => comparison && activePuzzleCases.map(probe =>
    sequenceStates(comparison, probe.startState, activeOverrotationEpsilon).map(blochVector)),
  [comparison, activePuzzleCases, activeOverrotationEpsilon]);
  const showProbeVectors = puzzleKind === "gate-design" || (isSandbox && sandboxProbeMode === "trio");
  const probeKeyVectors = useMemo(
    () => showProbeVectors
      ? activePuzzleCases.map((puzzleCase) => sequenceStates(displaySequence, puzzleCase.startState, activeOverrotationEpsilon).map(blochVector))
      : undefined,
    [activeOverrotationEpsilon, activePuzzleCases, displaySequence, showProbeVectors],
  );
  const result = useMemo(() => evaluatePuzzle(puzzle, displaySequence, activeOverrotationEpsilon), [activeOverrotationEpsilon, puzzle, displaySequence]);
  const scoredShot = view === "play" || isDaily || !!shared;
  const trace = useMemo(() => scoredShot && played.length
    ? fidelityTrace(puzzle, played, activeOverrotationEpsilon) : undefined,
  [scoredShot, puzzle, played, activeOverrotationEpsilon]);
  const earlierPeak = trace && Math.round(trace.peak.fidelity * 10000) > Math.round(trace.points.at(-1)!.fidelity * 10000)
    ? trace.peak : undefined;
  const robustFidelityExpansion = useMemo(() => isRobust && sequence.length > 0 ? fidelityExpansionForSequence(puzzle, sequence) : null, [isRobust, puzzle, sequence]);
  const unitarySpec = useMemo(() => unitarySpecForPuzzle(puzzle), [puzzle]);
  const solved = !isSandbox && resultRevealed && isPuzzleSolved(puzzle, result.fidelity, displaySequence.length);
  const outcome = resultRevealed && !isSandbox ? (solved ? "win" : "miss") : undefined;
  // At the cap, an explicit selection (or the just-missed shot) can be
  // corrected in place. Never replace a draft on the basis of a stale replay.
  const playingDraft = sequence.length === played.length && sequence.every((gate, i) => gate === played[i]);
  const missedDraft = resultRevealed && !solved && !isSandbox && playingDraft;
  const replaceAt = gateLimitReached ? wire.selection ?? (missedDraft ? sequence.length - 1 : null) : null;
  const canPlace = !gateLimitReached || replaceAt !== null;
  const circuitStartLabel = showProbeVectors ? "probes" : primaryCase.startLabel;
  const circuitEndLabel = puzzleKind === "gate-design" ? "targets" : sandboxProbeMode === "trio" && isSandbox ? "outputs" : "|ψ⟩";
  const statusText = isRunning && !resultRevealed ? (paused ? "Paused" : "Running")
    : isSandbox ? "Sandbox" : solved ? "Solved" : resultRevealed ? "Try again" : "Build circuit";
  const totalXp = useMemo(
    () => PUZZLES.reduce((sum, item) => sum + (progress[item.id]?.xpAwarded ?? 0), 0),
    [progress],
  );
  const spentXp = useMemo(
    () => PUZZLES.reduce((sum, item) => sum + (progress[item.id]?.xpSpent ?? 0), 0),
    [progress],
  );
  const availableXp = Math.max(0, totalXp - spentXp);
  const canBuyHint = view === "play" && !isRunning && !gateLimitReached && !hintNotice && availableXp >= HINT_COST;
  const rank = Math.floor(totalXp / RANK_XP) + 1;
  const xpIntoRank = totalXp % RANK_XP;
  const nextLevel = activeModePuzzles[puzzleIndex + 1];

  // A shot already in play keeps its date even if the clock crosses midnight.
  useEffect(() => {
    window.scrollTo(0, 0);
    if (view !== "levels") return;
    const refresh = () => setToday(localDay());
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [view, puzzleId]);

  useEffect(() => saveDaily(daily), [daily]);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    if (!isSandbox) {
      return;
    }

    setPlayed([]);
    if (sequence.length) preview.preview();
    setReviewStep(null);
    setIsRunning(false);
    setResultRevealed(false);
    activeRunRef.current = null;
    revealedRunKeyRef.current = "";
    setReplayNonce((current) => current + 1);
  }, [isSandbox, sandboxInitialState, sandboxProbeMode]);

  const playTone = (frequency: number, duration: number, volume: number, delay = 0, type: OscillatorType = "sine") => {
    if (!options.sound) return;
    try {
      const audioContext = getAudioContext();
      if (!audioContext) {
        return;
      }

      const startTime = audioContext.currentTime + delay;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      const peakVolume = Math.min(volume * AUDIO_VOLUME_MULTIPLIER, 0.08);
      gain.gain.exponentialRampToValueAtTime(peakVolume, startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      oscillator.connect(gain);
      gain.connect(effectOutput(audioContext));
      oscillator.start(startTime);
      oscillator.stop(startTime + duration + 0.02);
    } catch {
      // Audio cues are decorative; gameplay should never depend on them.
    }
  };

  // Swell during a rotation and move the sound toward the pulse axis.
  const currentTurn = displaySequence[activeGate];
  const pan = currentTurn ? gateRotation(currentTurn).axis[0] : 0;
  const sweep = Math.sin(Math.PI * (progressStep % 1));
  useSignal(options.sound && isRunning && !paused, sweep, pan * sweep);
  const playClick = () => {
    playTone(195, 0.076, 0.016);
    playTone(870, 0.047, 0.004);
  };
  const playWin = () => {
    if (options.sound && options.effects > 0) playClear();
  };
  const playLoss = () => {
    playTone(246.94, 0.12, 0.018 * RESULT_GAIN, 0, "triangle");
    playTone(196, 0.16, 0.016 * RESULT_GAIN, 0.11, "triangle");
  };

  const clearRun = (keepHistory = false) => {
    pick(null);
    setHintNotice("");
    if (keepHistory) wire.edit(() => []);
    else wire.clear();
    compare(undefined);
    setFocusedProbe(undefined);
    present(false);
    setPlayed([]);
    preview.stop();
    setReviewStep(null);
    setIsRunning(false);
    setResultRevealed(false);
    revealedRunKeyRef.current = "";
    activeRunRef.current = null;
    setReplayNonce((current) => current + 1);
  };

  // Challenge links work on a static host. Only explicit play in the campaign
  // can award XP. A shared run never enters the progress ledger.
  useEffect(() => {
    const loadLink = () => {
      const incoming = readChallenge(location.hash);
      if (!incoming && view !== "shared") return;
      clearRun();
      setChallenge(incoming);
      setView(incoming ? "shared" : "levels");
      setResetView(value => value + 1);
      window.scrollTo(0,0);
    };
    window.addEventListener("hashchange",loadLink);
    return () => window.removeEventListener("hashchange",loadLink);
  },[view]);

  const startPuzzle = (nextPuzzleId: string) => {
    playClick();
    if (!isPuzzleUnlocked(nextPuzzleId, progress)) {
      return;
    }

    setResetView((value) => value + 1);
    rememberLevel("campaign", nextPuzzleId);
    setPuzzleId(nextPuzzleId);
    setView("play");
    clearRun();
  };

  const startSandbox = (draft?:string[]) => {
    playClick();
    setPuzzleId(SANDBOX_PUZZLE.id);
    transfer(undefined);
    setView("sandbox");
    clearRun();
    if (draft) {
      setSandboxProbeMode("trio");
      wire.edit(() => [...draft]);
    }
  };

  const startDaily = () => {
    playClick();
    setToday(localDay());
    setView("daily");
    clearRun();
  };

  const resetProgress = () => {
    playClick();
    const confirmed = window.confirm("Reset campaign, lab, XP, arcade scores and your daily streak? Your circuit library will stay saved.");
    if (!confirmed) {
      return;
    }

    setProgress({});
    setLabs({});
    setPairs({});
    setMilestone("");
    setDaily(null);
    resetRush();
    resetLab();
    resetPairs();
    resetDetective();
    forgetLevels();
    setPuzzleId(PUZZLES[0]?.id ?? "plus_x");
    setView("levels");
    clearRun();
  };

  const buyGateHint = () => {
    if (!canBuyHint) return;
    const continuation = hintContinuation(puzzle, sequence, activeOverrotationEpsilon);
    if (!continuation?.length) {
      setHintNotice(continuation ? "Try RUN. No XP spent." : "Edit a gate first. No XP spent.");
      return;
    }

    playClick();
    updateDraftSequence(current => [...current, continuation[0]]);
    setProgress((current) => {
      const existing = current[puzzle.id];
      return {
        ...current,
        [puzzle.id]: {
          solved: Boolean(existing?.solved),
          bestScore: numberOrZero(existing?.bestScore),
          bestGates: numberOrZero(existing?.bestGates),
          xpAwarded: numberOrZero(existing?.xpAwarded),
          xpSpent: numberOrZero(existing?.xpSpent) + HINT_COST,
        },
      };
    });
  };

  const markCircuitEdited = () => {
    if (isRunning && resultRevealed) award(puzzle.id, activeRunRef.current?.milestone);
    setHintNotice("");
    setIsRunning(false);
    if (isRunning) setReviewStep(playedStep);
    setResultRevealed(false);
    activeRunRef.current = null;
    preview.preview();
  };

  const updateDraftSequence = (updater: (current: string[]) => string[]) => {
    pick(null);
    wire.edit(updater);
    markCircuitEdited();
  };

  const addGate = (gateName: string) => {
    if (!allowedGateSet.has(gateName) || !canPlace) return;
    placeGate(gateName);
  };

  const placeGate = (gate: string) => {
    if (replaceAt !== null && sequence[replaceAt] === gate) return;
    playClick();
    if (replaceAt === null) updateDraftSequence(current => [...current, gate]);
    else {
      pick(null);
      wire.edit(current => current.map((g, i) => i === replaceAt ? gate : g), replaceAt);
      markCircuitEdited();
    }
  };

  const addSandboxCustomRotation = () => {
    if (isSandbox && canPlace && sandboxCustomRotationGate) placeGate(sandboxCustomRotationGate);
  };

  const historyStep = (redo: boolean) => {
    if (!(redo ? wire.canRedo : wire.canUndo)) return;
    playClick();
    pick(null);
    if (redo) wire.redo();
    else wire.undo();
    markCircuitEdited();
  };

  const reset = () => {
    playClick();
    clearRun(true);
  };

  const revealRunResult = () => {
    const activeRun = activeRunRef.current;
    if (!activeRun) {
      return;
    }

    const runKey = String(activeRun.token);
    if (revealedRunKeyRef.current === runKey) {
      return;
    }

    revealedRunKeyRef.current = runKey;
    setResultRevealed(true);
    if (activeRun.puzzle.kind === "sandbox") {
      return;
    }

    if (!isPuzzleSolved(activeRun.puzzle, activeRun.result.fidelity, activeRun.sequence.length)) {
      playLoss();
      return;
    }

    playWin();
    if (shared) return;
    if (isDaily) {
      setDaily((previous) => dailyWin(previous, today, activeRun.result.score, activeRun.sequence.length));
      return;
    }
    setEarned(progress[activeRun.puzzle.id]?.xpAwarded ? 0 : xpForPuzzle(activeRun.puzzle, activeRun.sequence.length));
    setProgress((current) => ({
      ...current,
      [activeRun.puzzle.id]: recordWin(current[activeRun.puzzle.id], activeRun.puzzle, activeRun.sequence.length, activeRun.result.score),
    }));
  };

  const launch = (gates: string[]) => {
    if (!gates.length || isRunning) return;
    playClick();
    setHintNotice("");
    preview.stop();
    pick(null);
    // Keep the space occupied by the previous lesson while its replacement
    // is playing. The next result can still take as many lines as it needs.
    setFeedbackHeight(feedbackRef.current?.getBoundingClientRect().height ?? 0);
    const runSequence = [...gates];
    const result = evaluatePuzzle(puzzle, runSequence, activeOverrotationEpsilon);
    activeRunRef.current = {
      token: ++runTokenRef.current,
      puzzle,
      sequence: runSequence,
      result,
      milestone: view === "play" && isPuzzleSolved(puzzle, result.fidelity, runSequence.length)
        ? milestoneFor(puzzle.id, {...progress, ...labs, ...pairs}) : undefined,
    };
    setEarned(0);
    setPlayed(runSequence);
    setProgressStep(0);
    setReviewStep(null);
    setIsRunning(true);
    setResultRevealed(false);
    revealedRunKeyRef.current = "";
    setReplayNonce((current) => current + 1);
  };

  const runCircuit = () => launch(sequence);
  const replay = () => launch(played);

  const togglePause = () => {
    if (!isRunning || revealedRunKeyRef.current) return;
    if (paused) setProgressStep(step);
    setReviewStep(paused ? null : step);
  };

  const seek = (position: number) => {
    if (isRunning && revealedRunKeyRef.current) return;
    preview.stop();
    setReviewStep(position);
  };

  useEffect(() => {
    if (pairActive || pulseActive || view === "levels" || view === "rush" || view === "complete") return;
    const keyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || document.querySelector("dialog[open]")) return;
      const input = event.target instanceof HTMLInputElement;
      if (event.target instanceof HTMLInputElement && event.target.type !== "range") return;
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (!presenting && !input && (key === "z" || key === "y")) {
          event.preventDefault();
          historyStep(key === "y" || event.shiftKey);
        }
        return;
      }
      if (event.key === "Escape") { pick(null); present(false); return; }
      if (event.key.toLowerCase() === "f") { pick(null); present(!presenting); return; }
      if (isRunning && event.key.toLowerCase() === "p") {
        event.preventDefault();
        togglePause();
        return;
      }
      if (input) return;
      if (!presenting && event.key.toLowerCase() === "i") { toggleHud(); return; }
      if (played.length && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        seek(event.key === "ArrowLeft" ? Math.max(0, Math.ceil(playedStep) - 1)
          : Math.min(played.length, Math.floor(playedStep) + 1));
        return;
      }
      const gate = visibleGateOrder[Number(event.key) - 1];
      if (!presenting && gate && canPlace) addGate(gate);
      else if (event.key.toLowerCase() === "r") runCircuit();
      else if (!presenting && event.key === "Backspace" && wire.canUndo) historyStep(false);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", keyDown);
    return () => window.removeEventListener("keydown", keyDown);
  });

  const handleAnimationComplete = () => {
    const activeRun = activeRunRef.current;
    if (!activeRun) {
      return;
    }

    setIsRunning(false);

    activeRunRef.current = null;
    award(activeRun.puzzle.id, activeRun.milestone);
  };

  const showReadout = resultRevealed || isRunning || reviewStep !== null || !!preview.live;
  const readoutValue = (value: string) => showReadout ? (value.includes("°")?<Tex>{value}</Tex>:value) : "—";

  const setSandboxPreset = (thetaDegrees: string, phiDegrees: string) => {
    if (isRunning) {
      return;
    }

    playClick();
    pick(null);
    setSandboxThetaDegrees(thetaDegrees);
    setSandboxPhiDegrees(phiDegrees);
  };

  const choosePoint = ([x,y,z]: Vec3) => {
    if (!isSandbox || isRunning) return;
    const precision = (v:number) => String(Number(v.toFixed(6)));
    if (picking === "state") {
      const tilt = Math.atan2(Math.hypot(x,y),z)*180/Math.PI;
      const azimuth = (Math.atan2(y,x)*180/Math.PI+360)%360;
      setSandboxPreset(precision(tilt),precision(azimuth));
    }
    if (picking === "axis") {
      setSandboxRotationAxisX(precision(x));
      setSandboxRotationAxisY(precision(y));
      setSandboxRotationAxisZ(precision(z));
      pick(null);
      playClick();
      axisRef.current?.scrollIntoView({block:"nearest"});
    }
  };
  function pickControl(mode: PickMode) {
    const label=mode==="axis" ? "Pick rotation axis on sphere" : "Pick initial state on sphere";
    return (
      <button type="button" className="pickPoint" title={label} aria-label={label}
        aria-pressed={picking===mode} disabled={isRunning} onClick={()=>{
          pick(picking===mode?null:mode);
          stageRef.current?.scrollIntoView({block:"nearest"});
        }}>
        <Icon name="aim" size={16} />
      </button>
    );
  }

  const sandboxMode = pulseActive ? "pulse" : pairActive ? "pair" : sandboxProbeMode;
  function changeSandbox(mode: SandboxProbeMode | "pair" | "pulse") {
    if (isRunning || mode === sandboxMode) return;
    playClick();
    pick(null);
    if (mode !== "pair" && mode !== "pulse") setSandboxProbeMode(mode);
    setView(mode === "pair" ? "pairSandbox" : mode === "pulse" ? "pulseSandbox" : "sandbox");
    window.scrollTo(0,0);
  }

  const draftFocus = isRunning && playingDraft ? activeGate : null;
  const drag = useCircuitDrag(sequence,
    presenting || pairActive || pulseActive, puzzle.gateLimit,
    draftFocus ?? wire.selection ?? sequence.length - 1, (next, selected) => {
      playClick();
      pick(null);
      wire.edit(() => next, selected < 0 ? null : selected);
      markCircuitEdited();
    });

  if (view === "rush") {
    return <Rush exit={() => { playClick(); setView("levels"); }} click={playClick} win={playWin} miss={playLoss} options={options} change={setOptions} />;
  }

  if (view === "complete") {
    return (
      <CompletionScreen
        availableXp={availableXp}
        rank={rank}
        replayFinal={() => {
          if (PUZZLES.some(level => level.id === finale)) return startPuzzle(finale);
          playClick();
          setInitialLab(finale);
          setView("levels");
        }}
        resetProgress={resetProgress}
        showLevels={() => { playClick(); setView("levels"); }}
        totalXp={totalXp}
      />
    );
  }

  // A lab transfer suspends the source session, including its keyboard,
  // renderer and clock. Returning revives the same mission and replay.
  const lobby = (view === "levels" || (isSandbox && imported)) && (
    <Activity key="lobby" mode={view === "levels" ? "visible" : "hidden"}>
      <Menu
        initialLab={initialLab}
        labBook={book(labs, setLabs)}
        pairBook={book(pairs, setPairs)}
        explore={pulse=>{
          playClick();
          transfer(pulse);
          setPuzzleId(SANDBOX_PUZZLE.id);
          clearRun();
          setView("pulseSandbox");
          window.scrollTo(0,0);
        }}
        progress={progress}
        options={options}
        change={setOptions}
        click={playClick}
        win={playWin}
        miss={playLoss}
        daily={daily}
        today={today}
        startRush={() => { playClick(); setView("rush"); }}
        startDaily={startDaily}
        availableXp={availableXp}
        rank={rank}
        xpIntoRank={xpIntoRank}
        startPuzzle={startPuzzle}
        resetProgress={resetProgress}
        showCompletion={() => { playClick(); setView("complete"); }}
        startSandbox={startSandbox}
      />
    </Activity>
  );
  if (view === "levels") return <>{lobby}{notice}</>;

  const menu = () => {
    playClick();
    setIsRunning(false);
    activeRunRef.current = null;
    transfer(undefined);
    if(shared) history.replaceState(null,"",location.href.split("#")[0]);
    setView("levels");
  };
  const showReview = Boolean(played.length);
  const inspect = !preview.live && reviewStep !== null && reviewStep < played.length;
  const viewing = step < displaySequence.length ? reviewResult(puzzle, displaySequence, step, activeOverrotationEpsilon) : result;
  const lastFidelity = preview.live && showReview && scoredShot
    ? reviewResult(puzzle, played, playedStep, activeOverrotationEpsilon).fidelity : viewing.fidelity;
  const isDesign = puzzleKind === "gate-design";
  const comparisonProbe = focusedProbe === undefined ? undefined : activePuzzleCases[focusedProbe];
  const target = isDesign ? (focusedProbe === undefined ? null : result.cases[focusedProbe].targetBloch)
    : isSandbox ? null : result.targetBloch;
  const wonDaily = isDaily && daily?.day === today;
  const levelName = shared ? "Player challenge" : isDaily ? dayLabel(today) : isSandbox ? "Free play" : `Level ${twoDigits(puzzleIndex + 1)} / ${twoDigits(activeModePuzzles.length)}`;
  const theme = isSandbox ? "sandbox" : isDaily ? "daily" : activePuzzleMode;
  const best = isDaily ? wonDaily ? daily : null : progress[puzzle.id];
  const caption = shared ? "Shared shot" : isSandbox ? "Sandbox" : isDaily ? "Daily shot" : modeTitle(activePuzzleMode);

  const pin = () => compare(comparison ? undefined : played);
  const focusTitle = presenting ? "Exit presentation" : "Presentation mode";
  const library = (
    <CircuitLibrary
      key={puzzle.id} puzzle={puzzle} draft={sequence} running={isRunning} allowed={allowedGateSet}
      start={isSandbox ? { theta: sandboxThetaDegrees, phi: sandboxPhiDegrees, mode: sandboxProbeMode } : undefined}
      compare={compare}
      restore={({ gates, start }) => {
        if (isSandbox && start) {
          setSandboxThetaDegrees(start.theta);
          setSandboxPhiDegrees(start.phi);
          setSandboxProbeMode(start.mode);
        }
        updateDraftSequence(() => gates);
      }}
    />
  );

  const sandboxModes = isSandbox && (
    <nav className="sandboxModes" aria-label="Sandbox modes">
      <button aria-pressed={sandboxMode === "single"} onClick={() => changeSandbox("single")} disabled={isRunning}>Single state</button>
      <button aria-pressed={sandboxMode === "trio"} onClick={() => changeSandbox("trio")} disabled={isRunning}>Unitary probes</button>
      <button aria-pressed={pairActive} onClick={() => changeSandbox("pair")} disabled={isRunning}>Pair sandbox</button>
      <button aria-pressed={pulseActive} onClick={() => changeSandbox("pulse")} disabled={isRunning}>Pulse sandbox</button>
    </nav>
  );

  const editor = (
    <div ref={board} className={`game ${theme}${presenting ? " presenting" : simpleHud ? " simpleHud" : ""}`}>
      <header className="gameHeader">
        <div className="row">
          <button className="tool" onClick={menu} aria-label="Main menu" title="Main menu"><Icon name="back" /></button>
          <span className="brand">Qubit <b>Golf</b></span>
          <span className="courseLabel">{caption}</span>
          <span className="shortLabel">{isSandbox || isDaily || shared ? caption : isRobust ? "Robust" : isDesign ? "Unitary" : "Transfer"}</span>
        </div>
        {sandboxModes}
        <div className="row">
          <button className="tool hudToggle" aria-keyshortcuts="i" aria-pressed={options.extended} aria-label="Extended HUD"
            title={options.extended ? "Switch to simple HUD (I)" : "Show readouts and analysis (I)"} onClick={toggleHud}>
            <Icon name="panel" /><span>Extended HUD</span>
          </button>
          {library}
          <Tools options={options} change={setOptions} compact />
        </div>
      </header>
      <main className="playArea">
        <section className="statusPanel" aria-label="Puzzle status">
          <div className="objective">
            <span className="levelNo">{levelName}</span>
            <h1>{renderMathLabel(puzzle.title)}</h1>
            {unitarySpec ? (
              <p className="unitarySpec"><strong>Target unitary:</strong><span><Unitary spec={unitarySpec} /></span></p>
            ) : isRobust ? (
              <p><Tex>{puzzle.id === "robust_bit_flip" ? "|0⟩ → |1⟩" : "|0⟩ → |+x⟩"}</Tex></p>
            ) : !isSandbox && (
              <p>{shared ? <>Start at <Tex>{formatAngles(blochVector(primaryCase.startState))}</Tex></> : <>Rotate <Tex>|0⟩</Tex> onto the target.</>}{isDaily && " New puzzle at midnight."}</p>
            )}
            {isRobust && <p aria-label="Robust overrotation error" className="robustError">
              <span>Fractional overrotation: <Tex>{`ε = ${activeOverrotationEpsilon}`}</Tex></span>
            </p>}
            {!isSandbox && <div className="goal">
              <span>{isRobust ? `Use exactly ${puzzle.gateLimit} gates` : `Gate limit: ${puzzle.gateLimit}`}</span>
              <span><Tex>{`≥ ${(puzzleSuccessThreshold * 100).toFixed(1)}%`}</Tex> fidelity</span>
            </div>}
          </div>
          <div ref={feedbackRef} className="shotFeedback" data-outcome={outcome}
            style={{ minHeight: isRunning && !resultRevealed ? feedbackHeight : undefined }}>
            <div className="missionState" aria-live="polite">
              <span className={`statusPill ${solved ? "solved" : outcome ? "failed" : isRunning ? "running" : ""}${paused ? " paused" : ""}`}>
                {outcome && <Icon name={solved ? "check" : "close"} size={22} />}{statusText}
              </span>
              {solved && !!earned && <strong className="award">+{earned} XP</strong>}
              {solved && isDaily && <strong className="award">{daily?.streak} day streak</strong>}
              {solved && (
                <button className="primaryButton next" onClick={() => nextLevel ? startPuzzle(nextLevel.id) : menu()}>
                  {shared ? "Main menu" : nextLevel ? "Next level" : "Courses"} <Icon name="arrow" size={17} />
                </button>
              )}
            </div>
            {outcome && <p role="status" className="coach">
              {prose(lessonFor(puzzle, result, displaySequence, solved, earlierPeak, activeOverrotationEpsilon))}
            </p>}
          </div>
        </section>
          {isSandbox ? <div className="sandboxTools">
            <section className="panelSection sandboxStatePanel" aria-label="Sandbox initial state">
                <div className="sectionHeader">
                  <h3>Initial state</h3>
                  <span className="sandboxStateKet row">{sandboxProbeMode === "trio" ? "probes" : <><Tex>|ψ₀⟩</Tex> {pickControl("state")}</>}</span>
                </div>
                {sandboxProbeMode === "single" ? (
                <>
                <div className="angleInputGrid">
                  <label>
                    <span><Tex>θ</Tex> (deg)</span>
                    <input
                      type="number"
                      min="0"
                      max="180"
                      step="1"
                      value={sandboxThetaDegrees}
                      onChange={(event) => setSandboxThetaDegrees(event.target.value)}
                      disabled={isRunning}
                    />
                  </label>
                  <label>
                    <span><Tex>φ</Tex> (deg)</span>
                    <input
                      type="number"
                      step="1"
                      value={sandboxPhiDegrees}
                      onChange={(event) => setSandboxPhiDegrees(event.target.value)}
                      disabled={isRunning}
                    />
                  </label>
                </div>
                <p className="sandboxStateReadout"><Tex>{formatAngles(blochVector(sandboxInitialState))}</Tex></p>
                <div className="presetRow" aria-label="Initial state presets">
                  <button type="button" className="statePresetButton" onClick={() => setSandboxPreset("0", "0")} disabled={isRunning}><Tex>|0⟩</Tex></button>
                  <button type="button" className="statePresetButton" onClick={() => setSandboxPreset("90", "0")} disabled={isRunning}><Tex>|+x⟩</Tex></button>
                  <button type="button" className="statePresetButton" onClick={() => setSandboxPreset("90", "90")} disabled={isRunning}><Tex>|+y⟩</Tex></button>
                </div>
                </>
                ) : (
                  <div className="sandboxProbeList" aria-label="Sandbox unitary probes">
                    <span><Tex>|0⟩</Tex></span>
                    <span><Tex>|+x⟩</Tex></span>
                    <span><Tex>|+y⟩</Tex></span>
                  </div>
                )}
              </section>

            <section ref={axisRef} className="panelSection sandboxRotationPanel" aria-label="Sandbox custom rotation">
                <div className="sectionHeader">
                  <h3>Custom rotation</h3>
                  <span className="sandboxStateKet row">{renderMathLabel(sandboxCustomRotationLabel)} {pickControl("axis")}</span>
                </div>
                <div className="angleInputGrid axisInputGrid" aria-label="Rotation axis">
                  <label>
                    <span><Tex>n_x</Tex></span>
                    <input type="number" step="0.1" value={sandboxRotationAxisX} onChange={(event) => setSandboxRotationAxisX(event.target.value)} disabled={isRunning} />
                  </label>
                  <label>
                    <span><Tex>n_y</Tex></span>
                    <input type="number" step="0.1" value={sandboxRotationAxisY} onChange={(event) => setSandboxRotationAxisY(event.target.value)} disabled={isRunning} />
                  </label>
                  <label>
                    <span><Tex>n_z</Tex></span>
                    <input type="number" step="0.1" value={sandboxRotationAxisZ} onChange={(event) => setSandboxRotationAxisZ(event.target.value)} disabled={isRunning} />
                  </label>
                </div>
                <div className="angleInputGrid rotationInputGrid">
                  <label>
                    <span>angle (deg)</span>
                    <input type="number" step="1" value={sandboxRotationAngleDegrees} onChange={(event) => setSandboxRotationAngleDegrees(event.target.value)} disabled={isRunning} />
                  </label>
                  <button type="button" className="primaryButton compactButton sandboxRotationButton"
                    {...(sandboxCustomRotationGate && drag.tool(sandboxCustomRotationGate))}
                    title="Drag onto the wire or click to add" onClick={addSandboxCustomRotation} disabled={!sandboxCustomRotationGate}>
                    {replaceAt === null || !options.extended ? "Add rotation" : "Replace gate " + (replaceAt + 1)}
                  </button>
                </div>
                <p className="sandboxStateReadout">{sandboxCustomRotationGate ? "Axis is normalized automatically." : "Choose a nonzero rotation axis."}</p>
              </section>
          </div> : shared ? (
            <section className="hintBox">
              <div><small>Gate budget</small><strong>{puzzle.gateLimit}</strong></div>
              <div><small>Saved progress</small><strong>Unranked</strong></div>
            </section>
          ) : (
            <section className="hintBox">
              <div><small>Personal best</small><strong>{best?.bestScore || "—"} {best?.bestGates ? `· ${best.bestGates} gate${best.bestGates === 1 ? "" : "s"}` : ""}</strong></div>
              {isDaily ? (
                <div><small>Day streak</small><strong>{daily && daily.day >= today - 1 ? daily.streak : 0}</strong></div>
              ) : (
                <div className="wallet">
                  <small>Rank {rank} · {availableXp} XP</small>
                  <button className="textButton" onClick={buyGateHint} disabled={!canBuyHint}>
                    <Icon name="bulb" size={16} />Gate hint · {HINT_COST} XP
                  </button>
                  <span role="status">{hintNotice}</span>
                </div>
              )}
            </section>
          )}
        <section className="sceneStage" aria-label="Bloch sphere">
          <div className="stage" ref={stageRef}>
            <Scene
              movie={showReview && !preview.live ? {name:"circuit",seconds:circuitSeconds(played.length,options.speed)} : undefined}
              picking={isSandbox ? picking : null}
              onPick={choosePoint}
              keyVectors={keyVectors}
              gateSequence={displaySequence}
              gateErrorEpsilon={activeOverrotationEpsilon}
              targetVector={target}
              probeKeyVectors={probeKeyVectors}
              focusedProbe={focusedProbe}
              ghostSequence={comparison}
              ghostVectors={ghostVectors}
              presentation={presenting}
              onProgress={setProgressStep}
              solved={solved}
              speed={options.speed}
              draftPreview={!!preview.live}
              reviewStep={preview.live?.step ?? reviewStep}
              resetView={resetView}
              onGate={() => {}}
              replayNonce={replayNonce}
              onAnimationNearEnd={revealRunResult}
              onAnimationComplete={handleAnimationComplete}
            />
            {outcome && <ResultCue outcome={outcome} />}
            {preview.live && (showReview || !!sequence.length) && <span className="livePreview">
              Preview{!isSandbox && " · " + (viewing.fidelity * 100).toFixed(2) + "%"}
            </span>}
            {isSandbox && picking && (
              <button className="pickPrompt" aria-label="Cancel picking" onClick={()=>pick(null)}>
                {picking==="axis"?"Tap the sphere to set the axis":"Tap the sphere to set the start"} <Icon name="close" size={15}/>
              </button>
            )}
          </div>
          <div className="stageFooter">
            {isDesign ? (
              <ProbePicker cases={viewing.cases} focused={focusedProbe} select={setFocusedProbe} show={showReadout} />
            ) : (
              <div className="legend">
                {showProbeVectors ? activePuzzleCases.map((probe) => (
                  <span key={probe.label}><i className="dot" /><Tex>{probe.startLabel}</Tex></span>
                )) : (
                  <><span><i className="dot" />Qubit</span>{!isSandbox && <span><i className="dot goalDot" />Target</span>}</>
                )}
              </div>
            )}
            <div className="row viewTools">
              {!presenting && !showReview && !comparison && <span className="orbitHint">Drag to orbit</span>}
              {(showReview || comparison) && <button className="textButton pin" aria-pressed={!!comparison}
                title={comparison ? "Remove comparison · " + comparison.map(gateSymbolText).join(" → ") : "Keep this path on the sphere for the next run"} onClick={pin}>
                <Icon name={comparison ? "close" : "orbit"} size={17} />{comparison ? "Pinned" : "Pin path"}
              </button>}
              <button className="tool centerView" aria-label="Center view" title="Center view" onClick={() => setResetView((n) => n + 1)}><Icon name="aim" /></button>
              <button className="tool focusView" aria-label={focusTitle} title={focusTitle + " (F)"} onClick={() => { pick(null); present(!presenting); }}>
                <Icon name={presenting?"collapse":"expand"} size={19}/>
              </button>
            </div>
          </div>
          {comparison && showReview && (
            <ComparePaths played={played} pinned={comparison} step={playedStep} epsilon={activeOverrotationEpsilon}
              input={showProbeVectors ? comparisonProbe?.startState : primaryCase.startState}
              moving={isRunning && !paused} />
          )}
          {showReview && <Review gates={played} step={playedStep} running={isRunning} previous={!!preview.live}
            paused={paused} togglePause={resultRevealed ? undefined : togglePause}
            metric={isSandbox ? undefined : { label: isDesign ? "Gate fidelity" : "Fidelity", value: lastFidelity }}
            points={isRunning ? undefined : trace?.points} peak={earlierPeak}
            setStep={seek} epsilon={activeOverrotationEpsilon} />}
          {!showReview && <div className="draftStrip">
            {preview.live && sequence.length ? <>
              <span>Live preview</span>
              {isSandbox ? <span>{sequence.length} / {puzzle.gateLimit} gates</span>
                : <span>{isDesign ? "Gate fidelity" : "Fidelity"} <b>{(viewing.fidelity * 100).toFixed(2)}%</b></span>}
            </> : <span>Drag a gate onto the wire to preview its effect.</span>}
          </div>}
          {presenting && (showReview || sequence.length > 0) && (
            <button className="quiet focusRun" disabled={isRunning} onClick={showReview ? replay : runCircuit}>
              <Icon name={showReview ? "replay" : "play"} />{showReview ? "Replay" : "Run circuit"}
            </button>
          )}
        </section>
        <aside className="telemetry">
            <div className="metrics" role="group" aria-label="Current result">
              {isSandbox ? (
                <>
                  <div><small>Gates</small><b>{readoutValue(String(Math.ceil(step)))}</b></div>
                  <div><small>Mode</small><b>{showProbeVectors ? "Unitary" : "Single"}</b></div>
                </>
              ) : (
                <>
                  <div><small>{inspect ? "Step fidelity" : isDesign ? "Gate fidelity" : "Fidelity"}</small><b>{readoutValue((viewing.fidelity * 100).toFixed(2) + "%")}</b></div>
                  <div><small>{isDesign ? "Gates" : "Error"}</small><b>{readoutValue(isDesign ? Math.ceil(step) + "/" + puzzle.gateLimit : viewing.angularErrorDegrees.toFixed(1) + "°")}</b></div>
                  <div><small>{inspect && !isRunning ? "Final score" : "Score"}</small><b>{!preview.live && (resultRevealed || (!isRunning && reviewStep !== null)) ? String(result.score) : "—"}</b></div>
                </>
              )}
            </div>
          <Analysis
            puzzle={puzzle}
            result={viewing}
            probes={showProbeVectors}
            focusedProbe={focusedProbe}
            moving={previewMoving || (isRunning && !paused)}
            unitary={unitarySpec}
            step={step}
            show={showReadout}
            expansion={isRobust && (robustFidelityExpansion ? formatFidelityExpansion(robustFidelityExpansion) : "Add gates to estimate.")}
          />
          {isRobust && showReview && !isRunning && (
            <PulseError puzzle={puzzle} gates={played} pinned={comparison}
              epsilon={activeOverrotationEpsilon} focusedProbe={focusedProbe} />
          )}
        </aside>
        <Circuit
          extended={options.extended} draft={sequence} played={played} limit={puzzle.gateLimit} start={circuitStartLabel}
          end={circuitEndLabel} running={isRunning} click={playClick}
          active={draftFocus}
          selection={wire.selection} select={wire.select} canUndo={wire.canUndo}
          drag={drag} edit={updateDraftSequence} undo={() => historyStep(false)} redo={wire.canRedo ? () => historyStep(true) : undefined}
          reset={reset} run={runCircuit} replay={replay}
          palette={
            <section className="palette" {...drag.palette}>
              <div className="row spread">
                <h2><Icon name="cube" />{isRobust ? "Pulses" : "Gates"}</h2>
                <small aria-live="polite">{replaceAt !== null && options.extended ? "Replace gate " + (replaceAt + 1)
                  : gateLimitReached ? "Gate limit reached" : isDaily ? "Daily set" : prose(puzzle.gateSetLabel ?? "")}</small>
              </div>
              <div className={`gateGrid${visibleGateOrder.length > 4 ? " many" : ""}`}
                style={{ "--count": visibleGateOrder.length, "--wrap": Math.ceil(visibleGateOrder.length / 2) } as CSSProperties}>
                {visibleGateOrder.map((gateName, index) => {
                  const description = gateDescriptionForName(gateName);
                  return (
                    <button
                      key={gateName}
                      {...drag.tool(gateName)}
                      aria-label={plainMathText(gateSymbolText(gateName)) + " " + description}
                      title={description + " · " + describeTurn(gateName) + " (" + (index + 1) + ")"}
                      className={"gateButton " + gateFamily(gateName)}
                      onClick={() => addGate(gateName)}
                      aria-description={replaceAt !== null ? "Replace gate " + (replaceAt + 1) : undefined}
                      aria-disabled={!canPlace}
                    >
                      <span>{renderGateSymbol(gateName)}</span>
                      <GateDiagram gate={gateName} />
                      <small>{isRobust ? <Tex>{describeTurn(gateName).split(" ")[0]}</Tex> : visibleGateOrder.length > 4
                        ? <Tex>{describeTurn(gateName).replace("around +", "").replace("around x + z", "x+z")}</Tex> : prose(description)}</small>
                    </button>
                  );
                })}
              </div>
            </section>
          }
        />
      </main>
    </div>
  );

  if (!isSandbox) return <>{editor}{notice}</>;
  // Keep sandbox drafts and playheads while disconnecting the inactive
  // renderer, keyboard shortcuts and audio until the player switches back.
  return <>
    {lobby}
    <Activity mode={pairActive || pulseActive ? "hidden" : "visible"}>{editor}</Activity>
    <Activity mode={pairActive ? "visible" : "hidden"}>
      <PairSandbox options={options} change={setOptions} click={playClick} exit={menu}>
        {sandboxModes}
      </PairSandbox>
    </Activity>
    <Activity mode={pulseActive ? "visible" : "hidden"}>
      <PulseSandbox options={options} change={setOptions} exit={menu} imported={imported}>
        {sandboxModes}
      </PulseSandbox>
    </Activity>
  </>;
}

// Project a unit circle perpendicular to the gate's axis. The highlighted
// segment is the signed rotation of a point on that circle.
const GateDiagram = memo(function GateDiagram({ gate }: { gate: string }) {
  const { axis: [x, y, z], angle } = gateRotation(gate);
  const length = Math.hypot(x, z);
  const u: Vec3 = length ? [z / length, 0, -x / length] : [1, 0, 0];
  const v: Vec3 = [y * u[2], z * u[0] - x * u[2], -y * u[0]];
  const project = (a: number, b: number, c: number) => {
    const p = initialView.project([a,b,c], 15);
    return (24+p.x).toFixed(2)+","+(24+p.y).toFixed(2);
  };
  const at = (t: number) => {
    const [a, b, c] = u.map((n, i) => n * Math.cos(t) + v[i] * Math.sin(t));
    return project(a, b, c);
  };
  const path = (sweep: number) => "M" + Array.from({ length: 33 }, (_, i) => at(i * sweep / 32)).join("L");
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className="gateDiagram" stroke="currentColor">
      <path d={path(2 * Math.PI)} opacity=".35" />
      <path d={`M${project(-1.25 * x, -1.25 * y, -1.25 * z)}L${project(1.25 * x, 1.25 * y, 1.25 * z)}`} opacity=".7" />
      <path d={path(angle)} strokeWidth="2" />
      <path d={`M${at(angle)}h.01`} strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
});

function CompletionScreen({
  availableXp,
  rank,
  replayFinal,
  resetProgress,
  showLevels,
  totalXp,
}: {
  availableXp: number;
  rank: number;
  replayFinal: () => void | undefined;
  resetProgress: () => void;
  showLevels: () => void;
  totalXp: number;
}) {
  return (
    <main className="completionScreen" aria-label="Completion certificate">
      <div className="completionConfetti" aria-hidden="true">
        {CERTIFICATE_CONFETTI.map((bit, index) => (
          <span
            className="completionConfettiPiece"
            key={index}
            style={
              {
                "--color": bit.color,
                "--delay": bit.delay,
                "--drift": bit.drift,
                "--duration": bit.duration,
                "--left": bit.left,
                "--rotation": bit.rotation,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <section className="completionContent">
        <p className="completionEyebrow">Qubit Golf complete</p>
        <h1>Certified Quantum Engineer!</h1>
        <p className="completionCopy">
          You completed every course and lab, from preparing a single qubit to designing robust pulses. This certificate is extremely unofficial and fully deserved.
        </p>
        <div className="completionStats" aria-label="Completion stats">
          <span>{LEVEL_COUNT} challenges cleared</span>
          <span>{PUZZLES.length} course levels · {LAB_LEVELS.length} lab missions</span>
          <span>Rank {rank}</span>
          <span>{availableXp} XP available</span>
          <span>{totalXp} XP earned</span>
        </div>
        <div className="completionActions">
          <button type="button" className="primaryButton" onClick={showLevels}>
            Level menu
          </button>
          <button type="button" className="quiet" onClick={replayFinal}>
            Replay finale
          </button>
          <button type="button" className="textButton resetProgressButton" onClick={resetProgress}>
            Reset progress
          </button>
        </div>
      </section>
    </main>
  );
}
function sandboxUnitaryProbeCases(): PuzzleCase[] {
  return PROBE_INPUTS.map(state => {
    const startLabel = directionLabel(state);
    return { label: startLabel + " probe", startLabel, targetLabel: "output", startState: state, targetState: state };
  });
}

function parseDegreeInput(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function degreesToRadians(value: number): number {
  return (value * Math.PI) / 180;
}

function clampNumber(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}
