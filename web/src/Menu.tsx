import { useState } from "react";
import { PUZZLES } from "./quantum";
import { RANK_XP, completedCountForMode, modeTitle, nextPuzzleForMode, puzzlesForMode, unlockedIndexForMode, xpForPuzzle, type ProgressState, type PuzzleMode } from "./campaign";
import { dayLabel, type DailyRecord } from "./daily";
import { Icon, RankBadge, Wordmark } from "./Icon";
import { Tools, type Preferences } from "./Tools";

const COURSES = [
  { mode: "state-transfer", icon: "target", copy: "Guide a single qubit to its target." },
  { mode: "unitary-design", icon: "cube", copy: "Match a rotation on three probes." },
  { mode: "robust-gate-design", icon: "shield", copy: "Outsmart imperfect pulses." },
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
  startSandbox: () => void;
  startDaily: () => void;
  startRush: () => void;
  showCompletion: () => void;
  resetProgress: () => void;
  click: () => void;
};

export default function Menu(props: MenuProps) {
  const { progress, rank, availableXp, xpIntoRank, today, daily, startPuzzle, startSandbox, startDaily, showCompletion, resetProgress, options, change } = props;
  const [selected, select] = useState<PuzzleMode | null>(null);
  const next = PUZZLES.find((level) => !progress[level.id]?.solved);
  const complete = PUZZLES.filter((level) => progress[level.id]?.solved).length;
  const wonToday = daily?.day === today;
  const streak = daily && daily.day >= today - 1 ? daily.streak : 0;

  function choose(mode: PuzzleMode | null) {
    props.click();
    select(mode);
    window.scrollTo(0, 0);
  }

  return (
    <main className={selected ? "lobby levelsView" : "lobby"}>
      <header className="lobbyBar pageWidth">
        {selected ? (
          <button className="quiet" onClick={() => choose(null)}><Icon name="back" /> Back to modes</button>
        ) : (
          <div className="rank" aria-label="Player progress" title={`${RANK_XP - xpIntoRank} XP to next rank`}>
            <RankBadge />
            <div>
              <div className="row spread"><b>Rank {rank}</b><span>{availableXp} XP</span></div>
              <div className="meter" role="progressbar" aria-label="Rank progress" aria-valuenow={xpIntoRank} aria-valuemax={RANK_XP}>
                <i style={{ width: xpIntoRank / RANK_XP * 100 + "%" }} />
              </div>
            </div>
          </div>
        )}
        <div className="row">
          {!selected && <button className="dailyLink rushLink" onClick={props.startRush} aria-label="Gate Rush"><Icon name="bolt" /><span>Gate</span>Rush</button>}
          {!selected && <button className="dailyLink" aria-label="Daily shot" onClick={startDaily} title={`${dayLabel(today)} · ${streak} day streak`}>
            <Icon name={wonToday ? "check" : "calendar"} />Daily<span>shot</span>
            {streak > 0 && <b>{streak}d</b>}
          </button>}
          <Tools options={options} change={change} reset={resetProgress} />
        </div>
      </header>
      {selected ? (
        <Course mode={selected} progress={progress} start={startPuzzle} />
      ) : (
        <>
          <section className="titleScene">
            <div className="menuHeroSide"><MenuGraphic /></div>
            <div className="heroText pageWidth">
              <div className="mobileMenuGraphic"><MenuGraphic /></div>
              <h1 aria-label="QUBIT GOLF"><Wordmark /></h1>
              <p>Build a quantum circuit. Hit the target.</p>
              <div className="row heroActions">
                <button className="primaryButton" onClick={() => next ? startPuzzle(next.id) : showCompletion()}>
                  <Icon name={next ? "play" : "trophy"} />{next ? complete ? "Continue" : "Play now" : "Certificate"}
                </button>
                <button className="quiet" aria-label="Start sandbox" onClick={startSandbox}><Icon name="flask" /> Sandbox</button>
              </div>
            </div>
          </section>
          <section className="courseSection pageWidth" aria-label="Game modes">
            <div className="row courseHeader">
              <Icon name="flag" size={23} /><h2>Choose a course</h2>
              <span className="hairline" />
              <small><b>{complete}</b> / {PUZZLES.length} cleared</small>
            </div>
            <div className="courseGrid">
              {COURSES.map(({ mode, icon, copy }, i) => {
                const total = puzzlesForMode(mode).length;
                const count = completedCountForMode(mode, progress);
                return (
                  <button key={mode} className={`courseCard ${mode}`} aria-label={`Open ${modeTitle(mode)} levels`} onClick={() => choose(mode)}>
                    <span className="landscape"><span className="courseNumber"><Icon name={icon} size={17} />Course {twoDigits(i + 1)}</span></span>
                    <span className="courseInfo">
                      <span className="row spread"><strong>{modeTitle(mode)}</strong><Icon name="arrow" size={22} /></span>
                      <span className="modeCopy">{copy}</span>
                      <span className="row courseProgress">
                        <span className="meter"><i style={{ width: count / total * 100 + "%" }} /></span>
                        <span><b>{count}</b> / {total}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </main>
  );
}

function MenuGraphic() {
  return (
    <div className="quantumMenuGraphic" aria-hidden="true">
      <div className="menuBlochSphere">
        <i className="sphereGlow" /><i className="meteor" /><i className="meteor" />
        {Array.from({ length: 28 }, (_, i) => (
          <i key={i} className="firefly" style={{ left: (37 + i * 29 % 62) + "%", top: (51 + i * 17 % 38) + "%", animationDelay: -i * 0.61 + "s" }} />
        ))}
      </div>
    </div>
  );
}

type CourseProps = { mode: PuzzleMode; progress: ProgressState; start: (id: string) => void };

function Course({ mode, progress, start }: CourseProps) {
  const levels = puzzlesForMode(mode);
  const title = modeTitle(mode);
  const unlocked = unlockedIndexForMode(mode, progress);
  const cleared = completedCountForMode(mode, progress);
  const next = nextPuzzleForMode(mode, progress);
  const index = COURSES.findIndex((course) => course.mode === mode);
  return (
    <section className={`course pageWidth ${mode}`} aria-label={title + " levels"}>
      <header className="courseBanner landscape">
        <p className="eyebrow">Course {twoDigits(index + 1)} &nbsp; / &nbsp; {cleared} of {levels.length} cleared</p>
        <h1>{title}</h1>
        <p>{COURSES[index].copy}</p>
        <button className="primaryButton" onClick={() => start(next.id)}><Icon name="play" />{cleared === levels.length ? "Play again" : (cleared ? "Continue" : "Start course")}</button>
      </header>
      <div className="levelGrid">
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
                <strong>{level.title}</strong>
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
