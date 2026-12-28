import { Tex, prose } from "./Tex";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import Scene from "./Scene";
import { ThemeToggle, type Preferences } from "./Tools";
import type { Vec3 } from "./quantum";
import {
  AXES, CASES, THRESHOLD, evidence, expectedGain, measure, mystery, positive, posterior, scoreCase,
  type Basis, type Measurement, type Mystery,
} from "./inference";
import "./detective.css";

type Props = Preferences & { exit: () => void; click: () => void; win: () => void; miss: () => void };
type Result = ReturnType<typeof scoreCase>;
const RECORD = "qubit-golf-detective-best";
const axes: Basis[] = [0, 1, 2];

export function resetDetective() {
  try { localStorage.removeItem(RECORD); } catch { /* Storage is optional. */ }
}

function readBest() {
  try { return Number(localStorage.getItem(RECORD)) || 0; } catch { return 0; }
}

function percent(p: number) {
  if (p > 0 && p < .001) return "<0.1%";
  if (p < 1 && p > .999) return ">99.9%";
  return Number((p * 100).toFixed(1)) + "%";
}

function Rules({ close }: { close: () => void }) {
  return (
    <div className="sheetContent">
      <div className="row spread">
        <h2 id="detective-title">State Detective</h2>
        <button className="tool" onClick={close} aria-label="Close rules"><Icon name="close" /></button>
      </div>
      <h3>Read the evidence</h3>
      <p>Each case hides one equally likely candidate. Every shot uses a fresh copy of that same hidden state. The cyan Bloch vector shows the selected candidate.</p>
      <p>The table shows each candidate’s chance of a + result. Measure in X, Y or Z. A single + rules out a 0% prediction. A 50% prediction allows either sign.</p>
      <h3>Choose a state</h3>
      <p>For a Bloch vector <Tex>(x, y, z)</Tex>, <Tex>P(X+) = (1 + x)/2</Tex>. The same rule holds for Y and Z. Multiply the probabilities of the observed signs, then normalize across candidates to get their updated chances.</p>
      <p>Confidence is the highest of those chances. Lock your choice at {percent(THRESHOLD)} confidence or after using every copy. On a keyboard use X, Y or Z to sample and 1–8 to select a candidate.</p>
      <h3>Score a case</h3>
      <p>Earn up to 100 points for informative measurements. Each batch earns credit for its expected reduction in uncertainty relative to the best axis for that batch size. After locking, rewind the evidence to see the expected gain in bits. One bit can settle a choice between two equally likely states.</p>
      <p>Earn another 100 for the best-supported choice, even if the hidden source differs. Other choices earn partial credit in proportion to their chances. Ties count. A blind guess with no informative measurements earns zero.</p>
      <p>Each prior case in your streak adds 25 points to a supported choice. A perfect five-case run earns 1,250 points.</p>
    </div>
  );
}

function Candidates({ level, odds, guess, revealed, choose }: {
  level: Mystery; odds: number[]; guess: number; revealed: boolean; choose: (i: number) => void;
}) {
  return (
    <section className="candidateList" aria-label="Possible states">
      <div className="row spread">
        <h2>{revealed ? "Updated chances" : "Candidates"}</h2>
        <small>{revealed ? "Given your shots" : "Chance of +"}</small>
      </div>
      <div className="candidateRow labels" aria-hidden="true">
        <span>State</span>
        {revealed ? <span>Probability</span> : AXES.map(axis => <span key={axis}><Tex>{axis+"+"}</Tex></span>)}
      </div>
      {level.models.map((model, i) => (
        <button key={model.label} className="candidateRow"
          aria-pressed={guess === i} aria-label={"Select " + model.label}
          aria-describedby={"prediction-" + i}
          disabled={revealed} onClick={() => choose(i)}>
          <span className="modelName"><i />{prose(model.label)}</span>
          <span className="candidateStats" id={"prediction-" + i}>
            {revealed ? <>
              <span className="chanceBar"><i style={{ width: odds[i] * 100 + "%" }} /></span>
              <span>{percent(odds[i])}</span>
            </> : axes.map(basis => {
              const p = positive(model, basis);
              return <span key={basis} className={p === 0 ? "zero" : p === 1 ? "certain" : ""}>
                <span className="detectiveReader">{AXES[basis]} plus </span>{percent(p)}
              </span>;
            })}
          </span>
        </button>
      ))}
    </section>
  );
}

function EvidenceReplay({ level, data, step, setStep }: {
  level: Mystery; data: Measurement[]; step: number; setStep: (step: number) => void;
}) {
  const row = data[step - 1];
  let note = "Before measuring, every candidate is equally likely.";
  if (row) {
    const prior = posterior(level.models, data.slice(0, step - 1));
    const gains = axes.map(basis => expectedGain(level.models, prior, basis, row.outcomes.length));
    const best = gains.indexOf(Math.max(...gains));
    note = `Expected gain on ${AXES[row.basis]} · ${gains[row.basis].toFixed(2)} bits. ` +
      (row.quality > .99999 ? "Best axis." : `${AXES[best]} offered ${gains[best].toFixed(2)} bits.`);
  }
  return (
    <div className="evidenceReplay">
      <div className="row spread"><label htmlFor="evidence-step">Rewind evidence</label><small>Batch {step} / {data.length}</small></div>
      <input id="evidence-step" type="range" min={0} max={data.length} step={1} value={step}
        aria-valuetext={row ? `Batch ${step}, ${AXES[row.basis]}` : "Prior probabilities"}
        onChange={e => setStep(e.currentTarget.valueAsNumber)} />
      <p>{note}</p>
    </div>
  );
}

function Detector({ data, remaining, budget, batch, setBatch, sample, disabled, revealed }: {
  data: Measurement[]; remaining: number; budget: number;
  batch: 1 | 3; setBatch: (batch: 1 | 3) => void;
  sample: (axis: Basis) => void; disabled: boolean; revealed: boolean;
}) {
  return (
    <section className="detector" aria-label="Measurement controls">
      <div className="row spread">
        <h2>{revealed ? "Evidence" : "Measure"}</h2>
        <strong>{revealed ? (budget - remaining) + " shots shown" : remaining + " / " + budget + " copies left"}</strong>
      </div>
      {!revealed && <div className="copyStrip" aria-hidden="true">
        {Array.from({ length: budget }, (_, i) => <i key={i} className={i < remaining ? "" : "spent"} />)}
      </div>}
      {!revealed && <div className="row spread">
        <span>Copies per batch</span>
        <div role="group" className="batchSize" aria-label="Copies per batch">
          {([1, 3] as const).map(n => (
            <button key={n} aria-pressed={batch === n} disabled={disabled} onClick={() => setBatch(n)}>{n}</button>
          ))}
        </div>
      </div>}
      <div className="detectorLabels"><span>Basis</span><span>Outcomes</span><span>+</span><span>−</span></div>
      {axes.map(axis => {
        const outcomes = data.filter(row => row.basis === axis).flatMap(row => row.outcomes);
        const plus = outcomes.filter(Boolean).length;
        return (
          <button className="measureAxis" key={axis} aria-label={"Measure " + AXES[axis]}
            onClick={() => sample(axis)} disabled={disabled} aria-describedby={"count-" + axis}>
            <strong><Tex>{AXES[axis]}</Tex></strong>
            <span className="evidenceDots" aria-hidden="true">
              {outcomes.length === 0 && <i className="emptyTrace" />}
              {outcomes.map((hit, j) => <i key={j} className={hit ? "positive" : "negative"} />)}
            </span>
            <b>{plus}</b><b>{outcomes.length - plus}</b>
            <span className="detectiveReader" id={"count-" + axis}>{plus} plus, {outcomes.length - plus} minus</span>
          </button>
        );
      })}
    </section>
  );
}

function conclusion(level: Mystery, result: Result, guess: number, odds: number[]) {
  const favorite = level.models[odds.indexOf(Math.max(...odds))].label;
  const source = level.models[level.source].label;
  if (!result.strategy && !result.deduction) return "These shots could not distinguish the candidates. Try an axis where the predictions differ.";
  if (result.supported) return guess === level.source
    ? `The source was ${source}. Your choice matched both the evidence and the preparation.`
    : `The source was ${source}, but your choice was among the most likely. You keep full deduction credit.`;
  return `The source was ${source}. The evidence favored ${favorite} over your choice, ${level.models[guess].label}.`;
}

export default function Detective({ exit, click, win, miss, options, change }: Props) {
  const [index, setIndex] = useState(0);
  const [level, setLevel] = useState(() => mystery(0));
  const [data, setData] = useState<Measurement[]>([]);
  const [batch, setBatch] = useState<1 | 3>(1);
  const [guess, setGuess] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [reviewBatch, review] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(readBest);
  const [streak, setStreak] = useState(0);
  const [reset, setReset] = useState(0);
  const rules = useRef<HTMLDialogElement>(null);
  const { peak, odds, remaining, canLock } = evidence(level, data);
  const shown = reviewBatch === null ? data : data.slice(0, reviewBatch);
  const displayed = evidence(level, shown);
  const candidate = level.models[guess];
  const source = level.models[level.source];
  const last = data.at(-1);
  const lastPlus = last?.outcomes.at(-1);
  const lastDirection: Vec3 = [0, 0, 0];
  if (last) lastDirection[last.basis] = lastPlus ? 1 : -1;
  const disabled = !!result || !remaining || peak === 1;
  const final = index === CASES - 1;

  function sample(basis: Basis) {
    if (disabled) return;
    const reading = measure(level, data, basis, batch);
    if (!reading) return;
    click();
    setData(previous => [...previous, reading]);
  }

  function choose(i: number) {
    if (result || !level.models[i]) return;
    click();
    setGuess(i);
  }

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (result || event.repeat || event.altKey || event.ctrlKey || event.metaKey || rules.current?.open) return;
      const axis = AXES.findIndex(name => name === event.key.toUpperCase());
      if (axis !== -1) sample(axis as Basis);
      else if (/^[1-8]$/.test(event.key)) choose(Number(event.key) - 1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  function lock() {
    if (result || !canLock) return;
    const summary = scoreCase(level, data, guess, streak);
    const total = score + summary.points;
    if (summary.supported) win();
    else miss();
    setResult(summary);
    setScore(total);
    setStreak(summary.supported ? streak + 1 : 0);
    if (total > best) {
      setBest(total);
      try { localStorage.setItem(RECORD, String(total)); } catch { /* Session only. */ }
    }
  }

  function next() {
    click();
    const round = final ? 0 : index + 1;
    if (final) {
      setScore(0);
      setStreak(0);
    }
    setLevel(mystery(round));
    setIndex(round);
    setData([]);
    setResult(null);
    review(null);
    setGuess(0);
    setReset(value => value + 1);
    window.scrollTo(0, 0);
  }

  const advice = result ? conclusion(level, result, guess, odds)
    : !remaining ? "No copies left. Choose the state that best fits your evidence."
    : peak === 1 ? "Only one candidate still fits. Use the table to identify it."
    : last && last.quality < 1e-9 ? `${AXES[last.basis]} gives the same probabilities for every remaining candidate. Try a different basis.`
    : level.tip;

  return (
    <main className={"game detective" + (result ? " revealed" : "")}>
      <header className="gameHeader">
        <div className="row">
          <button className="tool" aria-label="Main menu" onClick={exit}><Icon name="back" /></button>
          <span className="brand">Qubit <b>Golf</b></span>
          <span className="courseLabel">State Detective</span>
        </div>
        <div className="row">
          <ThemeToggle options={options} change={change} />
          <button className="tool" title="Rules and scoring" onClick={() => rules.current?.showModal()}><Icon name="guide" size={18} /> Rules</button>
          <button className="tool" aria-label={options.sound ? "Mute sound" : "Enable sound"} onClick={() => change({ ...options, sound: !options.sound })}>
            <Icon name={options.sound ? "sound" : "muted"} />
          </button>
        </div>
      </header>
      <dialog ref={rules} className="sheet detectiveRules" aria-labelledby="detective-title"
        onClick={e => { if (e.target === e.currentTarget) rules.current?.close(); }}>
        <Rules close={() => rules.current?.close()} />
      </dialog>
      <div className="caseDesk">
        <div className="caseHeading">
          <span className="levelNo">Case {index + 1} / {CASES}</span>
          <h1>{result && final ? score + " points" : level.title}</h1>
          <p>{result ? final ? "Five cases complete." : "Case closed." : "Identify a hidden state by measuring fresh copies."}</p>
        </div>
        <div className="caseScore" role="group" aria-label="State Detective score">
          <span>Score <b>{score}</b></span>
          <span>Streak <b>{streak}</b></span>
          <span>Best <b>{best}</b></span>
        </div>
        <Candidates level={level} odds={displayed.odds} guess={guess} choose={choose} revealed={!!result} />
        <section className="caseSphere" aria-label="Candidate preview">
          <div className="stage">
            <Scene keyVectors={[candidate.vector]} gateSequence={[]} gateErrorEpsilon={0} solved={!!result?.supported}
              targetVector={result ? source.vector : last ? lastDirection : null}
              replayNonce={10000 * index + 100 * data.length + guess + (result ? 10 : 0)}
              speed={options.speed} reviewStep={null} resetView={reset}
              onGate={() => {}} onAnimationComplete={() => {}} onAnimationNearEnd={() => {}} />
          </div>
          <div className="legend">
            <span><i className="dot" />{result ? "Choice" : "Preview"} {prose(candidate.label)}</span>
            {(result || last) && <span><i className="dot goalDot" />{result ? <>Source {prose(source.label)}</> :
              "Last " + AXES[last!.basis] + (lastPlus ? "+" : "−")}</span>}
            <button aria-label="Center view" className="tool" onClick={() => setReset(n => n + 1)}><Icon name="aim" size={17} /></button>
          </div>
        </section>
        <div className="detectorColumn">
          <Detector data={shown} budget={level.budget} remaining={displayed.remaining} batch={batch} setBatch={setBatch}
            disabled={disabled} revealed={!!result} sample={sample} />
          {result && <EvidenceReplay level={level} data={data} step={reviewBatch ?? data.length} setStep={review} />}
        </div>
        <section className="caseFeedback" aria-live="polite">
          <h2>{result ? result.supported ? "Supported inference" : "Review the evidence" : "Field notes"}</h2>
          <p>{advice}</p>
          {last && !result && <span className="detectiveReader">Latest {AXES[last.basis]} outcomes {last.outcomes.map(sign => sign ? "plus" : "minus").join(", ")}. {remaining} copies left.</span>}
        </section>
        <section className="caseAction">
          {result ? <>
            <div className="row spread">
              <strong>+{result.points} points</strong>
              <small>Streak bonus +{result.bonus}</small>
            </div>
            <p>Measurements +{result.strategy} &nbsp; Deduction +{result.deduction}</p>
            <button className="primaryButton" onClick={next}>{final ? "Play again" : "Next case"} <Icon name={final ? "replay" : "arrow"} size={17} /></button>
          </> : <>
            <div className="row spread"><h2>Top confidence</h2><strong>{percent(peak)}</strong></div>
            <div className="confidence" role="meter" aria-label="Highest posterior probability" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100 * peak}>
              <i style={{ width: 100 * peak + "%" }} />
              <span style={{ left: 100 * THRESHOLD + "%" }} />
            </div>
            <p>{canLock ? "Select the candidate that best fits the data." : `Reach ${percent(THRESHOLD)} or use every copy to lock.`}</p>
            <button className="primaryButton" disabled={!canLock} onClick={lock}><Icon name="lock" size={16} />Lock {prose(candidate.label)}</button>
          </>}
        </section>
      </div>
    </main>
  );
}
