import { useEffect, useMemo, useRef, useState } from "react";
import { question } from "./rushLogic";
import "./rush.css";
import BlochScene from "./BlochScene";
import { Icon } from "./Icon";
import { Tools, type Preferences } from "./Tools";
import { describeTurn, gateFamily, renderGateSymbol } from "./notation";
import { INITIAL_STATE, STANDARD_GATES, applyGate, blochVector, type QubitState } from "./quantum";

const KEY = "qubit-golf-rush-best";
const ROUND_MS = 60000;
const PENALTY_MS = 5000;
type Phase = "ready" | "choose" | "turn" | "hit" | "miss" | "demo" | "over";
type RushProps = Preferences & { exit: () => void; click: () => void; win: () => void; miss: () => void };

export function resetRush() {
  try { localStorage.removeItem(KEY); } catch { /* Session only. */ }
}

function bestScore() {
  try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; }
}

function coordinates(state: QubitState) {
  return blochVector(state).map((v) => Number(v.toFixed(2))).join(", ");
}

export default function Rush({ exit, click, win, miss, options, change }: RushProps) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [shot, setShot] = useState(() => question(INITIAL_STATE));
  const [choice, setChoice] = useState("");
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [hits, setHits] = useState(0);
  const [inGuide, setInGuide] = useState(false);
  const [combo, setCombo] = useState(0);
  const [best, setBest] = useState(bestScore);
  const [remaining, setRemaining] = useState(ROUND_MS);
  const [nonce, setNonce] = useState(0);
  const [reset, setReset] = useState(0);
  const deadline = useRef(0);
  const active = phase !== "ready" && phase !== "over";
  const correct = choice === shot.answer;
  const sequence = useMemo(() => choice ? [choice] : [], [choice]);
  const vectors = useMemo(() => {
    const start = blochVector(shot.start);
    return choice ? [start, blochVector(applyGate(shot.start, STANDARD_GATES[choice]))] : [start];
  }, [shot, choice]);

  function next(first = false) {
    const ms = first ? ROUND_MS : remaining;
    if (ms <= 0) {
      setPhase("over");
      return;
    }
    if (first) {
      click();
      setScore(0);
      setCombo(0);
      setHits(0);
      setAttempts(0);
      setRemaining(ROUND_MS);
    }
    setChoice("");
    if (phase !== "ready") setShot(first ? question(INITIAL_STATE) : question(shot.end, shot.answer));
    setPhase("choose");
    deadline.current = performance.now() + ms;
  }

  useEffect(() => {
    if (phase !== "choose" || inGuide) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, deadline.current - performance.now());
      setRemaining(left);
      if (!left) setPhase("over");
    }, 50);
    return () => window.clearInterval(timer);
  }, [phase, inGuide]);

  useEffect(() => {
    if (phase !== "hit") return;
    const timer = window.setTimeout(() => next(), 450);
    return () => window.clearTimeout(timer);
  }, [phase, shot]);

  function pick(gate: string) {
    if (phase !== "choose") return;
    const left = deadline.current - performance.now();
    if (left <= 0) {
      setRemaining(0);
      setPhase("over");
      return;
    }
    click();
    setRemaining(left);
    setAttempts((n) => n + 1);
    setChoice(gate);
    setPhase("turn");
    setNonce((value) => value + 1);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const gate = shot.choices[Number(event.key) - 1];
      if (gate && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !document.querySelector("dialog[open]")) pick(gate);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, shot]);

  function finishTurn() {
    if (phase === "demo") {
      setPhase("miss");
      return;
    }
    if (phase !== "turn") return;
    if (!correct) {
      miss();
      setCombo(0);
      setRemaining((ms) => Math.max(0, ms - PENALTY_MS));
      setPhase("miss");
      return;
    }
    win();
    const points = score + 100 + 25 * Math.min(4, combo);
    setCombo(combo + 1);
    setScore(points);
    setHits(hits + 1);
    if (points > best) {
      setBest(points);
      try { localStorage.setItem(KEY, String(points)); } catch { /* Session only. */ }
    }
    setPhase("hit");
  }

  const watching = phase === "demo" || phase === "turn";
  return (
    <main className="game rush unitary-design">
      <header className="gameHeader">
        <div className="row">
          <button className="tool" aria-label="Main menu" onClick={exit}><Icon name="back" /></button>
          <span className="brand">QUBIT <b>GOLF</b></span>
          <span className="rushName"><Icon name="bolt" />Gate Rush</span>
        </div>
        <Tools options={options} change={change} compact onDialog={(open) => {
          if (!open && inGuide && phase === "choose") deadline.current = performance.now() + remaining;
          setInGuide(open);
        }} />
      </header>
      <section className="rushField sceneStage">
        <div className="horizon landscape" aria-hidden="true" />
        <div className="rushBoard">
          <div><small>Score</small><strong>{score}</strong></div>
          <div className={remaining < 10000 ? "danger" : ""}><small>{(phase === "choose" && !inGuide) || !active ? "Time" : "Paused"}</small><strong>{Math.ceil(remaining / 1000)}s</strong></div>
          <div><small>Streak</small><strong>{combo}</strong></div>
          <div><small>Best</small><strong>{best}</strong></div>
          <span className="meter"><i style={{ width: 100 * remaining / ROUND_MS + "%" }} /></span>
        </div>
        <div className="rushBody">
          <div className="stage">
            <BlochScene
              keyVectors={vectors} gateSequence={sequence} targetVector={shot.target} gateErrorEpsilon={0}
              speed={phase === "demo" ? options.speed : 2.25 * options.speed} replayNonce={nonce} solved={phase === "hit"}
              resetView={reset} reviewStep={null} onGate={() => {}} onAnimationNearEnd={() => {}} onAnimationComplete={finishTurn}
            />
            <button className="tool centerView" aria-label="Center view" onClick={() => setReset(reset + 1)}><Icon name="aim" /></button>
          </div>
          <div className="rushPanel">
            {!active ? (
              <>
                <p className="eyebrow">{phase === "ready" ? "60 second challenge" : hits + " targets hit"}</p>
                <h1>{phase === "ready" ? "Gate Rush" : score + " points"}</h1>
                <p>Pick one gate to send the <b>cyan arrow</b> to the <em>coral target</em>. Each choice runs immediately.</p>
                <p>Hits earn 100 points. Keep a streak to earn up to 200 per hit. A miss costs 5 seconds. Only your decision time counts.</p>
                <button className="primaryButton" onClick={() => next(true)}><Icon name="bolt" />{phase === "ready" ? "Start rush" : "Play again"}</button>
              </>
            ) : (
              <>
                <p className="eyebrow">Shot {attempts + (phase === "choose" ? 1 : 0)}</p>
                <h1 aria-live="polite">{phase === "miss" ? "Miss · −5s" : phase === "hit" ? "+" + (100 + 25 * Math.min(4, combo - 1)) + " points!" : watching ? "Watch the turn" : "Which gate?"}</h1>
                <div className="rushCoords">
                  <span><b>Start</b> ({coordinates(shot.start)})</span>
                  <span><em>Target</em> ({coordinates(shot.end)})</span>
                </div>
                <div className="gateGrid" aria-label="Choose and run a gate">
                  {shot.choices.map((gate, index) => (
                    <button key={gate} className={"gateButton " + gateFamily(gate)}
                      aria-label={"Run " + gate} aria-pressed={choice === gate} disabled={phase !== "choose"} onClick={() => pick(gate)}>
                      <span>{renderGateSymbol(gate)}</span><small>{index + 1}</small>
                    </button>
                  ))}
                </div>
                {phase === "miss" ? (
                  <>
                    <p><b>{renderGateSymbol(shot.answer)}</b> rotates {describeTurn(shot.answer)} to reach this target.</p>
                    <div className="row">
                      <button className="quiet" onClick={() => { setChoice(shot.answer); setNonce(nonce + 1); setPhase("demo"); }}>See why</button>
                      <button className="primaryButton" onClick={() => next()}>{remaining ? "Next shot" : "Results"}<Icon name="arrow" /></button>
                    </div>
                  </>
                ) : <p>{choice ? describeTurn(choice) : "Pick 1–4. Positions are (x, y, z)."}</p>}
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
