import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import Scene from "./Scene";
import {
  PUZZLES,
  SANDBOX_PUZZLE,
  blochVector,
  customRotationGateName,
  evaluatePuzzle,
  fidelityExpansionForSequence,
  formatAngles,
  gateDescriptionForName,
  isPuzzleSolved,
  puzzleCases,
  stateFromBloch,
  sequenceStates,
  unitarySpecForPuzzle,
} from "./quantum";
import type { Puzzle, PuzzleCase, PuzzleResult, Vec3 } from "./quantum";

import {
  HINT_COST, RANK_XP, isPuzzleUnlocked, loadProgress, numberOrZero, puzzleModeFor, modeTitle, xpForPuzzle,
  puzzlesForMode, recordWin, runCompletesWholeGame, saveProgress, type ProgressState,
} from "./campaign";
import { dailyPuzzle, dailyWin, dayLabel, loadDaily, localDay, saveDaily } from "./daily";
import Menu, { twoDigits } from "./Menu";
import { loadOptions, storeOptions, Tools } from "./Tools";
import { Icon } from "./Icon";
import Rush, { resetRush } from "./Rush";
import { Sensitivity } from "./Experiments";
import { Circuit } from "./Circuit";
import { Analysis, Review, lessonFor } from "./Analysis";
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
const CELEBRATION_BITS = Array.from({ length: 18 }, (_, index) => ({
  delay: `${(index % 6) * 70}ms`,
  rotation: `${index * 37}deg`,
  x: `${Math.cos((index / 18) * Math.PI * 2) * (70 + (index % 3) * 26)}px`,
  y: `${Math.sin((index / 18) * Math.PI * 2) * (50 + (index % 4) * 18)}px`,
}));
const CERTIFICATE_CONFETTI = Array.from({ length: 96 }, (_, index) => ({
  color: ["#11d5ff", "#ff4f72", "#ffd391", "#79f0bf"][index % 4],
  delay: `${(index % 24) * 90}ms`,
  drift: `${((index % 11) - 5) * 18}px`,
  duration: `${2600 + (index % 7) * 240}ms`,
  left: `${(index * 37) % 100}%`,
  rotation: `${index * 31}deg`,
}));

type GameView = "rush" | "daily" | "levels" | "play" | "sandbox" | "complete";

type ActiveRun = {
  token: number;
  puzzle: Puzzle;
  sequence: string[];
  result: PuzzleResult;
  completesWholeGame: boolean;
};

function formatFidelityExpansion(expansion: { constant: number; linear: number; quadratic: number }): ReactNode {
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

  return <>{`F(${"\u03b5"}) = ${terms.join(" ")} + O(${"\u03b5"}`}<sup>{remainderOrder}</sup>{")"}</>;
}

function successThresholdForPuzzle(puzzle: Puzzle): number {
  return puzzle.successThreshold ?? 0.999;
}

export default function App() {
  const [view, setView] = useState<GameView>("levels");
  const [options, setOptions] = useState(loadOptions);
  const [daily, setDaily] = useState(loadDaily);
  const [today, setToday] = useState(() => localDay());
  const dailyLevel = useMemo(() => dailyPuzzle(today), [today]);
  const isDaily = view === "daily";
  const [puzzleId, setPuzzleId] = useState(PUZZLES[0]?.id ?? "plus_x");
  const [sequence, setSequence] = useState<string[]>([]);
  const [displaySequence, setDisplaySequence] = useState<string[]>([]);
  const [replayNonce, setReplayNonce] = useState(0);
  const [reviewStep, setReviewStep] = useState<number | null>(null);
  const [activeGate, setActiveGate] = useState(0);
  const [resetView, setResetView] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [resultRevealed, setResultRevealed] = useState(false);
  const [celebrationNonce, setCelebrationNonce] = useState(0);
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const [earned, setEarned] = useState(0);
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
  const audioContextRef = useRef<AudioContext | null>(null);

  const isSandbox = view === "sandbox";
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
  const puzzle = isSandbox ? sandboxPuzzle : isDaily ? dailyLevel : PUZZLES.find((item) => item.id === puzzleId) ?? PUZZLES[0];
  const puzzleKind = puzzle.kind ?? "target";
  const isRobust = Boolean(puzzle.robust);
  const activeOverrotationEpsilon = isRobust ? FIXED_ROBUST_EPSILON : 0;
  const puzzleSuccessThreshold = successThresholdForPuzzle(puzzle);
  const activePuzzleCases = useMemo(() => puzzleCases(puzzle), [puzzle]);
  const primaryCase = activePuzzleCases[0];
  const activePuzzleMode = puzzleModeFor(puzzle);
  const activeModePuzzles = isSandbox || isDaily ? [] : puzzlesForMode(activePuzzleMode);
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
  const showProbeVectors = puzzleKind === "gate-design" || (isSandbox && sandboxProbeMode === "trio");
  const probeKeyVectors = useMemo(
    () => showProbeVectors
      ? activePuzzleCases.map((puzzleCase) => sequenceStates(displaySequence, puzzleCase.startState, activeOverrotationEpsilon).map(blochVector))
      : undefined,
    [activeOverrotationEpsilon, activePuzzleCases, displaySequence, showProbeVectors],
  );
  const result = useMemo(() => evaluatePuzzle(puzzle, displaySequence, activeOverrotationEpsilon), [activeOverrotationEpsilon, puzzle, displaySequence]);
  const robustFidelityExpansion = useMemo(() => isRobust && sequence.length > 0 ? fidelityExpansionForSequence(puzzle, sequence) : null, [isRobust, puzzle, sequence]);
  const unitarySpec = useMemo(() => unitarySpecForPuzzle(puzzle), [puzzle]);
  const solved = !isSandbox && resultRevealed && isPuzzleSolved(puzzle, result.fidelity, displaySequence.length);
  const circuitStartLabel = showProbeVectors ? "probes" : primaryCase.startLabel;
  const circuitEndLabel = puzzleKind === "gate-design" ? "targets" : sandboxProbeMode === "trio" && isSandbox ? "outputs" : "|ψ⟩";
  const statusText = isSandbox
    ? isRunning && !resultRevealed
      ? "Running"
      : "Sandbox"
    : solved
      ? "Solved"
      : isRunning && !resultRevealed
        ? "Running"
        : resultRevealed
          ? "Try again"
          : "Build circuit";
  const totalXp = useMemo(
    () => PUZZLES.reduce((sum, item) => sum + (progress[item.id]?.xpAwarded ?? 0), 0),
    [progress],
  );
  const spentXp = useMemo(
    () => PUZZLES.reduce((sum, item) => sum + (progress[item.id]?.xpSpent ?? 0), 0),
    [progress],
  );
  const availableXp = Math.max(0, totalXp - spentXp);
  const rank = Math.floor(totalXp / RANK_XP) + 1;
  const xpIntoRank = totalXp % RANK_XP;
  const nextLevel = activeModePuzzles[puzzleIndex + 1];
  const finalPuzzleId = PUZZLES[PUZZLES.length - 1]?.id;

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

  useEffect(() => storeOptions(options), [options]);
  useEffect(() => saveDaily(daily), [daily]);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    if (!isSandbox) {
      return;
    }

    setDisplaySequence([]);
    setReviewStep(null);
    setActiveGate(0);
    setIsRunning(false);
    setResultRevealed(false);
    activeRunRef.current = null;
    revealedRunKeyRef.current = "";
    setReplayNonce((current) => current + 1);
  }, [isSandbox, sandboxInitialState, sandboxProbeMode]);

  const getAudioContext = () => {
    if (typeof window === "undefined") {
      return null;
    }

    const AudioContextClass =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) {
      return null;
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextClass();
    }

    if (audioContextRef.current.state === "suspended") {
      void audioContextRef.current.resume();
    }

    return audioContextRef.current;
  };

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
      gain.connect(audioContext.destination);
      oscillator.start(startTime);
      oscillator.stop(startTime + duration + 0.02);
    } catch {
      // Audio cues are decorative; gameplay should never depend on them.
    }
  };

  const playClick = () => playTone(420, 0.045, 0.018);
  const playWin = () => {
    playTone(523.25, 0.1, 0.025, 0);
    playTone(659.25, 0.12, 0.022, 0.08);
    playTone(783.99, 0.18, 0.02, 0.17);
  };
  const playFinale = () => {
    playTone(523.25, 0.12, 0.026, 0);
    playTone(659.25, 0.13, 0.026, 0.08);
    playTone(783.99, 0.16, 0.024, 0.17);
    playTone(1046.5, 0.18, 0.022, 0.32);
    playTone(1318.51, 0.2, 0.02, 0.48);
    playTone(1567.98, 0.28, 0.018, 0.66);
  };
  const playLoss = () => {
    playTone(246.94, 0.12, 0.018, 0, "triangle");
    playTone(196, 0.16, 0.016, 0.11, "triangle");
  };

  const clearRun = () => {
    setSequence([]);
    setDisplaySequence([]);
    setReviewStep(null);
    setActiveGate(0);
    setIsRunning(false);
    setResultRevealed(false);
    revealedRunKeyRef.current = "";
    activeRunRef.current = null;
    setReplayNonce((current) => current + 1);
  };

  const startPuzzle = (nextPuzzleId: string) => {
    playClick();
    if (!isPuzzleUnlocked(nextPuzzleId, progress)) {
      return;
    }

    setResetView((value) => value + 1);
    setPuzzleId(nextPuzzleId);
    setView("play");
    clearRun();
  };

  const startSandbox = () => {
    playClick();
    setPuzzleId(SANDBOX_PUZZLE.id);
    setView("sandbox");
    clearRun();
  };

  const startDaily = () => {
    playClick();
    setToday(localDay());
    setView("daily");
    clearRun();
  };

  const resetProgress = () => {
    playClick();
    const confirmed = window.confirm("Reset all scores, XP and your daily streak?");
    if (!confirmed) {
      return;
    }

    setProgress({});
    setDaily(null);
    resetRush();
    setPuzzleId(PUZZLES[0]?.id ?? "plus_x");
    setView("levels");
    clearRun();
  };

  const addHintGateToCircuit = (gateName: string) => {
    if (sequence.length >= puzzle.gateLimit) {
      return false;
    }

    if (!allowedGateSet.has(gateName)) {
      return false;
    }

    updateDraftSequence((current) => [...current, gateName]);
    return true;
  };

  const buyGateHint = () => {
    if (isSandbox || isRunning || puzzle.solution.length === 0) {
      return;
    }

    if (availableXp < HINT_COST) {
      return;
    }

    const hintGate = pickHintGate(puzzle, sequence);
    if (!addHintGateToCircuit(hintGate)) {
      return;
    }

    playClick();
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
    setResultRevealed(false);
    activeRunRef.current = null;
  };

  const updateDraftSequence = (updater: (current: string[]) => string[]) => {
    if (isRunning) {
      return;
    }

    setSequence((current) => updater(current));
    markCircuitEdited();
  };

  const addGate = (gateName: string) => {
    if (!allowedGateSet.has(gateName)) {
      return;
    }

    if (sequence.length >= puzzle.gateLimit) {
      return;
    }

    playClick();
    updateDraftSequence((current) => [...current, gateName]);
  };

  const addSandboxCustomRotation = () => {
    if (!isSandbox) {
      return;
    }

    if (sequence.length >= puzzle.gateLimit) {
      return;
    }

    if (!sandboxCustomRotationGate) {
      return;
    }

    playClick();
    updateDraftSequence((current) => [...current, sandboxCustomRotationGate]);
  };

  const undo = () => {
    playClick();
    updateDraftSequence((current) => current.slice(0, -1));
  };

  const reset = () => {
    playClick();
    clearRun();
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

    if (activeRun.completesWholeGame) {
      playFinale();
    } else {
      playWin();
    }
    setCelebrationNonce((current) => current + 1);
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

  const launch = (gates: string[], replaying: boolean) => {
    if (!gates.length || isRunning) return;
    playClick();
    if (window.matchMedia("(max-width: 900px)").matches) window.scrollTo(0, 0);
    const runSequence = [...gates];
    const result = evaluatePuzzle(puzzle, runSequence, activeOverrotationEpsilon);
    activeRunRef.current = {
      token: ++runTokenRef.current,
      puzzle,
      sequence: runSequence,
      result,
      completesWholeGame: !replaying && view === "play" && isPuzzleSolved(puzzle, result.fidelity, runSequence.length)
        && runCompletesWholeGame(progress, puzzle.id),
    };
    setEarned(0);
    setDisplaySequence(runSequence);
    setReviewStep(null);
    setActiveGate(0);
    setIsRunning(true);
    setResultRevealed(false);
    revealedRunKeyRef.current = "";
    setReplayNonce((current) => current + 1);
  };

  const runCircuit = () => launch(sequence, false);
  const replay = () => launch(displaySequence, true);

  useEffect(() => {
    if (view === "levels" || view === "rush" || view === "complete" || isRunning) return;
    const keyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        document.querySelector("dialog[open]") || event.target instanceof HTMLInputElement) return;
      const gate = visibleGateOrder[Number(event.key) - 1];
      if (gate && !gateLimitReached) addGate(gate);
      else if (event.key.toLowerCase() === "r") runCircuit();
      else if (event.key === "Backspace" && sequence.length) undo();
      else if (event.key === "ArrowLeft" && displaySequence.length) setReviewStep(Math.max(0, (reviewStep ?? displaySequence.length) - 1));
      else if (event.key === "ArrowRight" && reviewStep !== null) setReviewStep(Math.min(displaySequence.length, reviewStep + 1));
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

    if (activeRun.completesWholeGame) {
      activeRunRef.current = null;
      setView("complete");
    }
  };

  const readoutValue = (value: string) => (resultRevealed || reviewStep !== null ? value : "—");

  const setSandboxPreset = (thetaDegrees: string, phiDegrees: string) => {
    if (isRunning) {
      return;
    }

    playClick();
    setSandboxThetaDegrees(thetaDegrees);
    setSandboxPhiDegrees(phiDegrees);
  };

  const setSandboxProbeView = (mode: SandboxProbeMode) => {
    if (isRunning || sandboxProbeMode === mode) {
      return;
    }

    playClick();
    setSandboxProbeMode(mode);
  };

  if (view === "rush") {
    return <Rush exit={() => { playClick(); setView("levels"); }} click={playClick} win={playWin} miss={playLoss} options={options} change={setOptions} />;
  }

  if (view === "complete") {
    return (
      <CompletionScreen
        availableXp={availableXp}
        rank={rank}
        replayFinal={() => finalPuzzleId ? startPuzzle(finalPuzzleId) : undefined}
        resetProgress={resetProgress}
        showLevels={() => { playClick(); setView("levels"); }}
        totalXp={totalXp}
      />
    );
  }

  if (view === "levels") {
    return (
      <Menu
        progress={progress}
        options={options}
        change={setOptions}
        click={playClick}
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
    );
  }

  const menu = () => { playClick(); setView("levels"); };
  const step = reviewStep ?? displaySequence.length;
  const showReview = Boolean(displaySequence.length) && (resultRevealed || isRunning || reviewStep !== null);
  const inspect = reviewStep !== null && reviewStep < displaySequence.length;
  const viewing = inspect ? evaluatePuzzle(puzzle, displaySequence.slice(0, step), activeOverrotationEpsilon) :
    isRunning && !resultRevealed ? evaluatePuzzle(puzzle, [], activeOverrotationEpsilon) : result;
  const isDesign = puzzleKind === "gate-design";
  const wonDaily = isDaily && daily?.day === today;
  const levelName = isDaily ? dayLabel(today) : isSandbox ? "Free play" : `Level ${twoDigits(puzzleIndex + 1)} / ${twoDigits(activeModePuzzles.length)}`;
  const theme = isSandbox ? "sandbox" : isDaily ? "daily" : activePuzzleMode;
  const best = isDaily ? wonDaily ? daily : null : progress[puzzle.id];
  const caption = isSandbox ? "Sandbox" : isDaily ? "Daily shot" : modeTitle(activePuzzleMode);

  return (
    <div className={`game ${theme}`}>
      <header className="gameHeader">
        <div className="row">
          <button className="tool" onClick={menu} aria-label="Main menu" title="Main menu"><Icon name="back" /></button>
          <span className="brand">QUBIT <b>GOLF</b></span>
          <span className="courseLabel">{caption}</span>
          <span className="levelNo">{levelName}</span>
        </div>
        <Tools options={options} change={setOptions} compact />
      </header>
      <div className="playArea">
        <main className="sceneStage">
          <div className="horizon landscape" aria-hidden="true" />
          <section className="statusPanel" aria-label="Puzzle status">
            <div>
              <div className="goal">
                <Icon name={isSandbox ? "flask" : "flag"} size={17} />
                {isSandbox ? "Experiment" : "Objective"}
                <span>{isRobust ? `Use exactly ${puzzle.gateLimit} gates` : `Gate limit: ${puzzle.gateLimit}`}</span>
                {!isSandbox && <span>≥ {(puzzleSuccessThreshold * 100).toFixed(1)}%</span>}
              </div>
              <h1>{renderMathLabel(puzzle.title)}</h1>
              {unitarySpec ? (
                <p className="unitarySpec"><strong>Target unitary:</strong><span>{unitarySpec}</span></p>
              ) : isRobust ? (
                <p>|0⟩ → {puzzle.id === "robust_bit_flip" ? "|1⟩" : "|+x⟩"}</p>
              ) : isDaily ? (
                <p>Reach the coral target. New puzzle at midnight.</p>
              ) : (
                <p>{isSandbox ? "Try a circuit or create a custom rotation." : "Rotate |0⟩ onto the coral target."}</p>
              )}
              {isRobust && <p aria-label="Robust overrotation error" className="robustError">
                <span>Fractional overrotation: ε = {activeOverrotationEpsilon}</span>
              </p>}
            </div>
            <div className="missionState" aria-live="polite">
              <span className={`statusPill ${solved ? "solved" : isRunning ? "running" : resultRevealed && !isSandbox ? "failed" : ""}`}>
                {solved && <Icon name="check" size={16} />}{statusText}
              </span>
              {solved && !!earned && <strong className="award">+{earned} XP</strong>}
              {solved && isDaily && <strong className="award">{daily?.streak} day streak</strong>}
              {solved && (
                <button className="primaryButton next" onClick={() => nextLevel ? startPuzzle(nextLevel.id) : menu()}>
                  {nextLevel ? "Next level" : "Courses"} <Icon name="arrow" size={17} />
                </button>
              )}
            </div>
          </section>
          <div className="stage">
            <Scene
              keyVectors={keyVectors}
              gateSequence={displaySequence}
              gateErrorEpsilon={activeOverrotationEpsilon}
              targetVector={isSandbox || puzzleKind === "gate-design" ? null : result.targetBloch}
              probeKeyVectors={probeKeyVectors}
              solved={solved}
              speed={options.speed}
              reviewStep={reviewStep}
              resetView={resetView}
              onGate={(index) => {
                setActiveGate(index);
                const turn = displaySequence[index];
                playTone(330 + GATE_ORDER.concat(ROBUST_GATE_ORDER).indexOf(turn) * 22, .18, .012);
              }}
              replayNonce={replayNonce}
              onAnimationNearEnd={revealRunResult}
              onAnimationComplete={handleAnimationComplete}
            />

            {solved && celebrationNonce > 0 ? (
              <div className="celebrationBurst" key={celebrationNonce} aria-hidden="true">
                {CELEBRATION_BITS.map((bit, index) => (
                  <span
                    className="celebrationBit"
                    key={index}
                    style={
                      {
                        "--delay": bit.delay,
                        "--rotation": bit.rotation,
                        "--x": bit.x,
                        "--y": bit.y,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            ) : null}
            <div className="legend">
              {showProbeVectors ? activePuzzleCases.map((probe) => (
                <span key={probe.label}><i className="dot" />{probe.startLabel}</span>
              )) : (
                <><span><i className="dot" />Qubit</span>{!isSandbox && <span><i className="dot goalDot" />Target</span>}</>
              )}
            </div>
            <button className="tool centerView" aria-label="Center view" title="Center view" onClick={() => setResetView((n) => n + 1)}><Icon name="aim" /></button>
          </div>
          <section className="telemetry">
            <div className="metrics" role="group" aria-label="Current result">
              {isSandbox ? (
                <>
                  <div><small>Gates</small><b>{readoutValue(String(step))}</b></div>
                  <div><small>Mode</small><b>{showProbeVectors ? "Unitary" : "Single"}</b></div>
                </>
              ) : (
                <>
                  <div><small>{inspect ? "Step fidelity" : isDesign ? "Gate fidelity" : "Fidelity"}</small><b>{readoutValue((viewing.fidelity * 100).toFixed(2) + "%")}</b></div>
                  <div><small>{isDesign ? "Gates" : "Error"}</small><b>{readoutValue(isDesign ? step + "/" + puzzle.gateLimit : viewing.angularErrorDegrees.toFixed(1) + "°")}</b></div>
                  <div><small>{inspect ? "Final score" : "Score"}</small><b>{readoutValue(String(result.score))}</b></div>
                </>
              )}
            </div>
            {showReview ? (
              <Review gates={displaySequence} step={isRunning ? activeGate + 1 : step} running={isRunning} setStep={setReviewStep} epsilon={activeOverrotationEpsilon} />
            ) : (
              <div className="orbitHint"><Icon name="orbit" /> Drag to orbit</div>
            )}
          </section>
        </main>
        <aside className="deck">
          <Circuit
            draft={sequence} played={displaySequence} limit={puzzle.gateLimit} start={circuitStartLabel}
            end={circuitEndLabel} running={isRunning} click={playClick}
            active={isRunning ? activeGate : null}
            edit={updateDraftSequence} undo={undo} reset={reset} run={runCircuit} replay={replay}
          />
          <section className="palette">
            <div className="row spread">
              <h2><Icon name="cube" />{isRobust ? "Pulses" : "Gates"}</h2>
              <small>{gateLimitReached ? "Gate limit reached" : isDaily ? "Daily set" : puzzle.gateSetLabel}</small>
            </div>
            <div className="gateGrid" style={{ "--columns": [3, 5, 6].includes(visibleGateOrder.length) ? 3 : 4 } as CSSProperties}>
              {visibleGateOrder.map((gateName, index) => {
                const description = gateDescriptionForName(gateName);
                return (
                  <button
                    key={gateName}
                    aria-label={plainMathText(gateSymbolText(gateName)) + " " + description}
                    title={description + " · " + describeTurn(gateName) + " (" + (index + 1) + ")"}
                    className={"gateButton " + gateFamily(gateName)}
                    onClick={() => addGate(gateName)}
                    disabled={isRunning || gateLimitReached}
                  >
                    <span>{renderGateSymbol(gateName)}</span>
                    <small>{isRobust ? describeTurn(gateName).split(" ")[0] : description}</small>
                  </button>
                );
              })}
            </div>
          </section>
          {resultRevealed && !isSandbox && <div role="status" className="coach"><Icon name="bulb" />{lessonFor(puzzle, result, displaySequence, solved)}</div>}
          <Analysis
            puzzle={puzzle}
            result={viewing}
            probes={showProbeVectors}
            unitary={unitarySpec}
            step={isRunning && !resultRevealed ? 0 : step}
            show={resultRevealed || reviewStep !== null}
            expansion={isRobust && (robustFidelityExpansion ? formatFidelityExpansion(robustFidelityExpansion) : "Add gates to estimate.")}
          />
          {isRobust && resultRevealed && <Sensitivity puzzle={puzzle} gates={displaySequence} epsilon={activeOverrotationEpsilon} />}
          {isSandbox ? <div className="sandboxTools">
            <section className="panelSection sandboxStatePanel" aria-label="Sandbox initial state">
                <div className="sectionHeader">
                  <h3>Initial state</h3>
                  <span className="sandboxStateKet">{sandboxProbeMode === "trio" ? "probes" : "|ψ₀⟩"}</span>
                </div>
                <div className="sandboxProbeToggle" role="group" aria-label="Sandbox probe view">
                  <button type="button" className={sandboxProbeMode === "single" ? "active" : ""} onClick={() => setSandboxProbeView("single")} disabled={isRunning}>Single state</button>
                  <button type="button" className={sandboxProbeMode === "trio" ? "active" : ""} onClick={() => setSandboxProbeView("trio")} disabled={isRunning}>Unitary probes</button>
                </div>
                {sandboxProbeMode === "single" ? (
                <>
                <div className="angleInputGrid">
                  <label>
                    <span>θ (deg)</span>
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
                    <span>φ (deg)</span>
                    <input
                      type="number"
                      step="1"
                      value={sandboxPhiDegrees}
                      onChange={(event) => setSandboxPhiDegrees(event.target.value)}
                      disabled={isRunning}
                    />
                  </label>
                </div>
                <p className="sandboxStateReadout">{formatAngles(blochVector(sandboxInitialState))}</p>
                <div className="presetRow" aria-label="Initial state presets">
                  <button type="button" className="statePresetButton" onClick={() => setSandboxPreset("0", "0")} disabled={isRunning}>|0⟩</button>
                  <button type="button" className="statePresetButton" onClick={() => setSandboxPreset("90", "0")} disabled={isRunning}>|+x⟩</button>
                  <button type="button" className="statePresetButton" onClick={() => setSandboxPreset("90", "90")} disabled={isRunning}>|+y⟩</button>
                </div>
                </>
                ) : (
                  <div className="sandboxProbeList" aria-label="Sandbox unitary probes">
                    <span>|0⟩</span>
                    <span>|+x⟩</span>
                    <span>|+y⟩</span>
                  </div>
                )}
              </section>

            <section className="panelSection sandboxRotationPanel" aria-label="Sandbox custom rotation">
                <div className="sectionHeader">
                  <h3>Custom rotation</h3>
                  <span className="sandboxStateKet">{renderMathLabel(sandboxCustomRotationLabel)}</span>
                </div>
                <div className="angleInputGrid axisInputGrid" aria-label="Rotation axis">
                  <label>
                    <span>n<sub>x</sub></span>
                    <input type="number" step="0.1" value={sandboxRotationAxisX} onChange={(event) => setSandboxRotationAxisX(event.target.value)} disabled={isRunning} />
                  </label>
                  <label>
                    <span>n<sub>y</sub></span>
                    <input type="number" step="0.1" value={sandboxRotationAxisY} onChange={(event) => setSandboxRotationAxisY(event.target.value)} disabled={isRunning} />
                  </label>
                  <label>
                    <span>n<sub>z</sub></span>
                    <input type="number" step="0.1" value={sandboxRotationAxisZ} onChange={(event) => setSandboxRotationAxisZ(event.target.value)} disabled={isRunning} />
                  </label>
                </div>
                <div className="angleInputGrid rotationInputGrid">
                  <label>
                    <span>angle (deg)</span>
                    <input type="number" step="1" value={sandboxRotationAngleDegrees} onChange={(event) => setSandboxRotationAngleDegrees(event.target.value)} disabled={isRunning} />
                  </label>
                  <button type="button" className="primaryButton compactButton sandboxRotationButton" onClick={addSandboxCustomRotation} disabled={isRunning || gateLimitReached || !sandboxCustomRotationGate}>
                    Add rotation
                  </button>
                </div>
                <p className="sandboxStateReadout">{sandboxCustomRotationGate ? "Axis is normalized automatically." : "Choose a nonzero rotation axis."}</p>
              </section>
          </div> : (
            <section className="hintBox">
              <div><small>Personal best</small><strong>{best?.bestScore || "—"} {best?.bestGates ? `· ${best.bestGates} gate${best.bestGates === 1 ? "" : "s"}` : ""}</strong></div>
              {isDaily ? (
                <div><small>Day streak</small><strong>{daily && daily.day >= today - 1 ? daily.streak : 0}</strong></div>
              ) : (
                <div className="wallet">
                  <small>Rank {rank} · {availableXp} XP</small>
                  <button className="textButton" onClick={buyGateHint} disabled={availableXp < HINT_COST || gateLimitReached || isRunning}>
                    <Icon name="bulb" size={16} />Gate hint · {HINT_COST} XP
                  </button>
                </div>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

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
          Every Bloch target cleared. Every gate challenge conquered. This certificate is extremely unofficial and fully deserved.
        </p>
        <div className="completionStats" aria-label="Completion stats">
          <span>{PUZZLES.length} levels cleared</span>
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
  const zeroState = stateFromBloch(0, 0);
  const plusXState = stateFromBloch(Math.PI / 2, 0);
  const plusYState = stateFromBloch(Math.PI / 2, Math.PI / 2);

  return [
    { label: "|0⟩ probe", startLabel: "|0⟩", targetLabel: "output", startState: zeroState, targetState: zeroState },
    { label: "|+x⟩ probe", startLabel: "|+x⟩", targetLabel: "output", startState: plusXState, targetState: plusXState },
    { label: "|+y⟩ probe", startLabel: "|+y⟩", targetLabel: "output", startState: plusYState, targetState: plusYState },
  ];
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

function pickHintGate(puzzle: Puzzle, sequence: string[]): string {
  const solution = puzzle.solution;
  if (solution.length === 0) {
    return "H";
  }

  let prefixLength = 0;
  while (prefixLength < sequence.length && sequence[prefixLength] === solution[prefixLength]) {
    prefixLength += 1;
  }

  return solution[Math.min(prefixLength, solution.length - 1)] ?? solution[0];
}
