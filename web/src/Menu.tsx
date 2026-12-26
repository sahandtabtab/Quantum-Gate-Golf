import { palettes } from "./ink";
import { useLayoutEffect, useRef, useState } from "react";
import { resumeLevel } from "./resume";
import { PUZZLES } from "./quantum";
import { puzzleModeFor, RANK_XP, completedCountForMode, modeTitle, nextPuzzleForMode, puzzlesForMode, unlockedIndexForMode, xpForPuzzle, type ProgressState, type PuzzleMode } from "./campaign";
import { dayLabel, type DailyRecord } from "./daily";
import { Tex, prose } from "./Tex";
import { Icon } from "./Icon";
import { Tools, type Preferences } from "./Tools";

import PairLab, { pairProgress } from "./PairLab";
import { PAIR_PUZZLES } from "./pairs";
import Detective from "./Detective";
import Showcase from "./Showcase";
import { MenuScene } from "./Scene";
import Lab, { labProgress } from "./Lab";
import { EXPERIMENTS, type ExperimentMode } from "./dynamics";

const COURSES = [
  { mode: "state-transfer", name:"State transfer", copy: "Guide a single qubit to its target." },
  { mode: "unitary-design", name:"Unitary design", copy: "Match a rotation on three probes." },
  { mode: "robust-gate-design", name:"Robust gate design", copy: "Correct systematic pulse errors." },
] as const;

const LAB = [
  { mode: "pairs", name: "Two-qubit lab", copy: "Entangle two qubits and measure a pair." },
  { mode: "ensemble", name: "Ensemble", copy: "Steer 401 spins with one sequence." },
  { mode: "echo", name: "Spin echo", copy: "Bring drifting spins back into phase." },
  { mode: "open", name: "Open systems", copy: "Control a qubit as it loses coherence." },
  { mode: "interference", name: "Interference", copy: "Turn relative phase into light." },
  { mode: "control", name: "Pulse control", copy: "Shape the driving field over time." },
] as const;

export function twoDigits(n: number) {
  return String(n).padStart(2, "0");
}

type MenuProps = Preferences & {
  progress: ProgressState;
  rank: number;
  xpIntoRank: number;
  availableXp: number;
  today: number;
  daily: DailyRecord | null;
  startPuzzle: (id: string) => void;
  startSandbox: (gates?:string[]) => void;
  startDaily: () => void;
  startRush: () => void;
  showCompletion: () => void;
  resetProgress: () => void;
  click: () => void;
  win: () => void;
  miss: () => void;
};

export default function Menu(props: MenuProps) {
  const { progress, rank, availableXp, xpIntoRank, today, daily, startPuzzle, startSandbox, startDaily, showCompletion, resetProgress, options, change } = props;
  const ink = palettes[options.board];
  const [selected, select] = useState<PuzzleMode | null>(null);
  const [watch, show] = useState(false);
  const [featured, feature] = useState<string>();
  const [preview, setPreview] = useState(0);
  const [experiments, setExperiments] = useState(false);
  const [mode, launch] = useState<ExperimentMode | "pairs" | "detective" | null>(null);
  const shared = {
    options, change, click: props.click, win: props.win, miss: props.miss,
    exit: () => { launch(null); window.scrollTo(0, 0); },
  };

  if (watch) return <Showcase pair={()=>{
      show(false);
      select(null);
      setExperiments(true);
      setPreview(8);
      openLab("pairs", PAIR_PUZZLES[0].id);
    }} options={options} change={change} exit={()=>show(false)} sandbox={startSandbox}
    experiment={item=>{
      show(false);
      select(null);
      setExperiments(true);
      setPreview(COURSES.length-1+LAB.findIndex(x=>x.mode===item.mode));
      openLab(item.mode, item.id);
    }} />;
  if (mode === "detective") return <Detective {...shared} />;
  if (mode === "pairs") return <PairLab initialId={featured} {...shared} />;
  if (mode) return <Lab initialId={featured} initialMode={mode} {...shared} />;

  const next = resumeLevel(PUZZLES, progress, puzzleModeFor, "campaign");
  const records = {...labProgress(), ...pairProgress()};
  const labs = [...PAIR_PUZZLES, ...EXPERIMENTS];
  const complete = PUZZLES.filter((level) => progress[level.id]?.solved).length;
  const labCount = labs.filter((item) => records[item.id]?.solved).length;
  const labMode = (item: typeof labs[number]) => "mode" in item ? item.mode : "pairs" as const;
  const nextLab = resumeLevel(labs, records, labMode, "lab") ?? labs[0];
  const activity = experiments ? nextLab.title : next?.title;
  const wonToday = daily?.day === today;
  const streak = daily && daily.day >= today - 1 ? daily.streak : 0;

  function choose(item: PuzzleMode | null) {
    props.click();
    select(item);
    if (item) setPreview(COURSES.findIndex(c => c.mode === item));
    window.scrollTo(0,0);
  }
  function openLab(mode: ExperimentMode | "pairs" | "detective", id?: string) {
    feature(id);
    props.click();
    launch(mode);
    window.scrollTo(0,0);
  }
  function tab(lab: boolean) {
    props.click();
    setExperiments(lab);
    const labIndex = LAB.findIndex(item => item.mode === labMode(nextLab));
    setPreview(lab ? labIndex === 0 ? 8 : labIndex + COURSES.length - 1 : 0);
  }

  return (
    <main className={"lobby"+(selected ? " levelsView" : "")}>
      <header className="lobbyBar">
        {selected ? <button className="quiet" onClick={() => choose(null)}><Icon name="back" />Back to modes</button> :
          <div className="rank" aria-label="Player progress" title={`${RANK_XP - xpIntoRank} XP to next rank`}>
            <img width="44" height="44" alt="" src={import.meta.env.VITE_GAME_ICON ?? import.meta.env.BASE_URL + "icon.svg"} />
            <div>
              <div className="row spread"><b>Rank {rank}</b><span>{availableXp} XP</span></div>
              <div className="meter" role="progressbar" aria-label="Rank progress" aria-valuenow={xpIntoRank} aria-valuemax={RANK_XP}>
                <i style={{ width: xpIntoRank / RANK_XP * 100 + "%" }} />
              </div>
            </div>
          </div>}
        <Tools options={options} change={change} reset={resetProgress} />
      </header>
      <div className="menuBody">
        <section className="resonator" aria-label="Bloch sphere and pure state equation">
          <MenuScene preview={preview} />
          <div className="stateEquation">
            <Tex source={String.raw`\textcolor{${ink.probes[0]}}{|\psi\rangle} = \cos\frac{\textcolor{${ink.target}}{\theta}}{2}|0\rangle + e^{i\textcolor{${ink.phase}}{\phi}}\sin\frac{\textcolor{${ink.target}}{\theta}}{2}|1\rangle`}>|ψ⟩ = cos(θ/2)|0⟩ + exp(iφ) sin(θ/2)|1⟩</Tex>
          </div>
          <div className="modelLabel">Drag to orbit</div>
        </section>
        {selected ? <Course mode={selected} progress={progress} start={startPuzzle} /> :
          <section className="menuIndex" aria-label="Game modes">
            <div className="intro">
              <h1 aria-label="QUBIT GOLF">Qubit <span>Golf</span></h1>
              <p>{experiments ? "Explore entanglement, spin echo and interference." : "Reach the target in as few quantum gates as possible."}</p>
            </div>
            <div className="row heroActions">
              <button className="primaryButton" title={activity} aria-description={activity}
                onClick={() => experiments ? openLab(labMode(nextLab), nextLab.id) : next ? startPuzzle(next.id) : showCompletion()}>
                <Icon name={experiments || next ? "play" : "trophy"} size={17} />{experiments ? labCount === labs.length ? "Revisit lab" : labCount ? "Resume lab" : "Enter lab" : next ? complete ? "Continue" : "Play now" : "Certificate"}
              </button>
              <button className="quiet" aria-label="Start sandbox" onClick={()=>startSandbox()}><Icon name="flask" size={18} /> Sandbox</button>
            </div>
            <div className="courseHeader">
              <button aria-pressed={!experiments} onClick={() => tab(false)}>Campaign</button>
              <button aria-pressed={experiments} onClick={() => tab(true)}>Quantum lab</button>
              <small>{experiments ? labCount+" / "+labs.length : complete+" / "+PUZZLES.length} cleared</small>
            </div>
            <div key={String(experiments)} className="modeList">
              {(experiments ? LAB : COURSES).map(({ mode, name, copy }, i) => {
                const index = experiments ? (mode === "pairs" ? 8 : i + COURSES.length - 1) : i;
                const items = mode === "pairs" ? PAIR_PUZZLES : EXPERIMENTS.filter(item => item.mode===mode);
                const campaign = COURSES[i]?.mode;
                const count = experiments ? items.filter(item=>records[item.id]?.solved).length : completedCountForMode(campaign,progress);
                const total = experiments ? items.length : puzzlesForMode(campaign).length;
                return (
                  <button key={mode} className={"modeEntry"+(preview===index?" lit":"")}
                    title={copy} aria-label={experiments ? "Open "+name : "Open "+modeTitle(campaign)+" levels"}
                    onPointerEnter={() => setPreview(index)} onFocus={() => setPreview(index)}
                    onClick={() => experiments ? openLab(LAB[i].mode) : choose(campaign)}>
                    <span className="modeNumber">{twoDigits(i+1)}</span>
                    <span className="modeWords"><strong>{name}</strong><small>{copy}</small></span>
                    <span className="courseCount">{count} / {total}</span>
                    <Icon name="arrow" size={20} />
                  </button>
                );
              })}
            </div>
          </section>}
      </div>
      <footer className="lobbyFooter">
        <div>
          <button aria-label="Daily shot" onClick={startDaily} title={`${dayLabel(today)} · ${streak} day streak`}>
            <Icon name={wonToday ? "check" : "calendar"} size={18}/>Daily shot{streak>0 && <b>{streak}d</b>}
          </button>
          <button onClick={props.startRush} aria-label="Gate Rush"><Icon name="bolt" size={16}/>Gate Rush</button>
          <button onClick={()=>openLab("detective")} aria-label="State Detective"><Icon name="aim" size={18}/>State Detective</button>
        </div>
        <button className="watchShowcase" onClick={()=>{props.click();show(true);window.scrollTo(0,0);}}><Icon name="play" size={16}/>Watch showcase</button>
      </footer>
    </main>
  );
}

type CourseProps = { mode: PuzzleMode; progress: ProgressState; start: (id: string) => void };

function Course({ mode, progress, start }: CourseProps) {
  const levels = puzzlesForMode(mode);
  const title = modeTitle(mode);
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const entry = list.current?.querySelector<HTMLButtonElement>("button:not(.clear):enabled");
    if (entry && list.current) list.current.scrollTop = entry.offsetTop;
  }, [mode]);
  const unlocked = unlockedIndexForMode(mode, progress);
  const cleared = completedCountForMode(mode, progress);
  const next = nextPuzzleForMode(mode, progress);
  const index = COURSES.findIndex((course) => course.mode === mode);
  return (
    <section className={`course ${mode}`} aria-label={title + " levels"}>
      <header className="courseBanner">
        <p className="eyebrow">Course {twoDigits(index + 1)} &nbsp; / &nbsp; {cleared} of {levels.length} cleared</p>
        <h1>{COURSES[index].name}</h1>
        <p>{COURSES[index].copy}</p>
        <button className="primaryButton" onClick={() => start(next.id)}><Icon name="play" />{cleared === levels.length ? "Play again" : (cleared ? "Continue" : "Start course")}</button>
      </header>
      <div className="levelGrid" ref={list}>
        {levels.map((level, i) => {
          const record = progress[level.id];
          const locked = i > unlocked;
          const action = record?.solved ? "Replay" : "Start";
          return (
            <button key={level.id} disabled={locked} className={`levelTile ${record?.solved ? "clear" : ""}`}
              aria-label={locked ? `${title} level ${i + 1} locked` : `${action} ${title} Level ${i + 1}: ${level.title}`}
              onClick={() => start(level.id)}>
              <span className="tileNo">{twoDigits(i + 1)}</span>
              <span>
                <strong>{prose(level.title)}</strong>
                <small>{level.gateLimit} gate{level.gateLimit > 1 ? "s" : ""} · {record?.solved ? `Best ${record.bestScore}` : `${xpForPuzzle(level, level.gateLimit)} XP`}</small>
              </span>
              <Icon name={locked ? "lock" : record?.solved ? "check" : "play"} size={18} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
